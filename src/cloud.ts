// Nối với Supabase. Mọi quyền do Postgres quyết định, xem supabase/migrations.
import { createClient, FunctionsHttpError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import type { Role } from './access';
import type { Archives } from './archive';
import { ApiError, CLOUD, type Account, type Backend, type Snapshot } from './backend';
import type { Staff } from './backup';
import { TABLES, type Change, type Item, type Table } from './changes';
import { blankProject } from './logic';
import type { Notices } from './notices';
import { sessionStore } from './personal';
import type { Use } from './storage';
import type { Call, Docs } from './transfer';
import type { Db, Site } from './types';
import type { BackupKey } from './vault';

const POLL_MS = 60_000; // phòng khi kênh báo thay đổi bị đứt mà không hay
const db = createClient(CLOUD?.url || 'http://chua-cau-hinh.invalid', CLOUD?.key || 'chua-cau-hinh', { auth: { detectSessionInUrl: false, storage: sessionStore } });
const OFFLINE = 'Không kết nối được Supabase.';

interface Failure { code?: string; message: string }
function problem(e: Failure, status: number): ApiError {
  const own = /[à-ỹ]/i.test(e.message); // thông báo do hàm của mình viết thì hiện nguyên văn
  if (status === 0) return new ApiError(0, OFFLINE);
  if (status === 401) return new ApiError(401, 'Phiên đăng nhập đã hết hạn.');
  // Hàm, bảng hoặc cột chưa có: chưa chạy đủ các file SQL.
  if (['PGRST202', 'PGRST204', 'PGRST205', '42703', '42P01'].includes(e.code ?? '')) return new ApiError(422, 'Cơ sở dữ liệu cần được nâng cấp. Hãy mở lại ứng dụng.');
  if (status === 409 && (e.code === 'PT409' || e.code === '23505')) return new ApiError(409, 'Người khác vừa sửa mục này. Đã tải bản mới nhất, hãy xem rồi sửa lại.');
  if (e.code === '42501') return new ApiError(403, own ? e.message : 'Bạn không có quyền sửa mục này.');
  if (e.code === '23503') return new ApiError(422, 'Không lưu được vì mục này đang được dùng, hoặc trỏ tới mục đã bị xoá.');
  if (/^2[23]/.test(e.code ?? '')) return new ApiError(422, own ? e.message : 'Dữ liệu không hợp lệ nên không lưu được.');
  return new ApiError(status, 'Supabase gặp lỗi.');
}
async function run<T>(call: PromiseLike<{ data: unknown; error: Failure | null; status: number }>): Promise<T> {
  const { data, error, status } = await call;
  if (error) throw problem(error, status);
  return data as T;
}
async function manage(body: object): Promise<string> {
  const { data, error } = await db.functions.invoke<{ password: string }>('accounts', { body });
  if (data?.password) return data.password;
  if (!(error instanceof FunctionsHttpError)) throw new ApiError(0, 'Không gọi được hàm accounts trên Supabase. Kiểm tra mạng, hoặc hàm chưa được cài.');
  const said = await (error.context as Response).json().catch(() => null) as { error?: string } | null;
  throw new ApiError((error.context as Response).status, said?.error ?? 'Supabase gặp lỗi.');
}

interface AccountRow { id: string; username: string; name: string; role: Role; person: string; active: boolean; must_change: boolean; temp_until?: string | null }
const account = ({ must_change, temp_until, ...u }: AccountRow): Account => ({ ...u, mustChange: must_change, expired: must_change && !!temp_until && Date.parse(temp_until) < Date.now() });

async function self(): Promise<Account | null> {
  const { data, error } = await db.auth.getSession();
  if (error && isAuthRetryableFetchError(error)) throw new ApiError(0, OFFLINE);
  if (!data.session) return null;
  const row = await run<AccountRow | null>(db.from('accounts').select('*').eq('id', data.session.user.id).maybeSingle());
  return row?.active ? account(row) : null;
}

/** Nhập lại mật khẩu trong một phiên riêng, phiên đang dùng giữ nguyên. Dùng xong phải đăng xuất phiên này. */
async function again(password: string) {
  const { data } = await db.auth.getSession();
  const aside = createClient(CLOUD?.url ?? '', CLOUD?.key ?? '', { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'thu-mat-khau' } });
  const { error } = await aside.auth.signInWithPassword({ email: data.session?.user.email ?? '', password });
  if (error) throw isAuthRetryableFetchError(error) ? new ApiError(0, OFFLINE) : new ApiError(422, 'Mật khẩu hiện tại không đúng.');
  return aside;
}

/** Bản nâng cấp mới nhất mà database đã có. */
export const schemaVersion = () => run<string>(db.rpc('schema_version'));
/** Database có đủ cho bản ứng dụng này không. Database mới hơn ứng dụng thì vẫn dùng được. */
async function upToDate(): Promise<boolean> {
  try { return (await schemaVersion()) >= __SCHEMA__; } catch (e) {
    if (e instanceof ApiError && e.status === 422) return false;
    throw e;
  }
}

export const cloud: Backend = {
  async me() {
    const user = await self();
    if (user && !(await upToDate())) return { user, upgrade: true };
    if (user?.role === 'admin' && !user.mustChange && !(await run<Role | null>(db.rpc('my_role')))) {
      // Phiên đã bị đóng từ nơi khác (vừa lấy lại tài khoản) thì token cũ vẫn trông như còn dùng được: đăng nhập lại từ đầu.
      await db.auth.signOut({ scope: 'local' });
      return { user: null, upgrade: false };
    }
    return { user, upgrade: false };
  },
  async load(since, base) {
    if (CLOUD?.target === 'web') {
      const b = await run<{ seq: number } & Pick<Db, 'people' | 'projects' | 'assignments' | 'trips' | 'settings'>>(db.rpc('board'));
      return { seq: b.seq, db: { version: 2, people: b.people, projects: b.projects.map(p => ({ ...blankProject(), ...p })), assignments: b.assignments, duties: [], trips: b.trips, groups: [], settings: b.settings } };
    }
    const r = await run<{ seq: number; whole: boolean; rows: Record<Table, Item[]>; touched: [Table, string][] }>(db.rpc('pull', since < 0 ? {} : { since }));
    if (r.whole) return { seq: r.seq, db: { version: 2, ...r.rows } as unknown as Db };
    const out = { ...base } as unknown as Record<Table, Item[]>;
    for (const t of TABLES) {
      const touched = new Set(r.touched.filter(x => x[0] === t).map(x => x[1]));
      if (!touched.size) continue;
      const fresh = new Map(r.rows[t].map(x => [x.id, x]));
      const kept = out[t].flatMap(x => { // giữ nguyên thứ tự đang hiện
        if (!touched.has(x.id)) return [x];
        const now = fresh.get(x.id);
        fresh.delete(x.id);
        return now ? [now] : [];
      });
      out[t] = [...kept, ...fresh.values()];
    }
    return { seq: r.seq, db: out as unknown as Db };
  },
  surveys: () => run<Site[]>(db.rpc('surveys')),
  save: changes => run<{ from: number; seq: number; saved: Change[] }>(db.rpc('save', { changes })),
  listen(on) {
    const ask = async () => {
      try { on.version(await run<number>(db.rpc('version'))); } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) on.account(''); else on.down();
      }
    };
    const channel = db.channel('qlda', { config: { private: true } })
      .on('broadcast', { event: 'db' }, () => void ask())
      .on('broadcast', { event: 'accounts' }, () => void self().then(u => { if (JSON.stringify(u) !== mine) on.account(''); }, () => on.down()));
    for (const event of ['goi', 'ho-so'] as const) channel.on('broadcast', { event }, () => on.files(event));
    let mine = '', over = false;
    void self().then(u => { mine = JSON.stringify(u); }, () => {});
    void db.realtime.setAuth().then(() => { if (!over) channel.subscribe(); }, () => {}); // hỏng thì còn hỏi định kỳ ở dưới
    const timer = setInterval(() => void ask(), POLL_MS);
    const wake = () => { if (!document.hidden) void ask(); };
    document.addEventListener('visibilitychange', wake);
    addEventListener('online', wake);
    addEventListener('offline', on.down);
    return () => {
      over = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      removeEventListener('online', wake);
      removeEventListener('offline', on.down);
      void db.removeChannel(channel);
    };
  },
  async login(email, password) {
    const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      if (isAuthRetryableFetchError(error)) throw new ApiError(0, OFFLINE);
      throw new ApiError(error.status ?? 400, error.status === 429 ? 'Thử quá nhiều lần. Đợi vài phút rồi thử lại.' : 'Email hoặc mật khẩu không đúng.');
    }
    const user = await self();
    if (user && !user.expired) return;
    await db.auth.signOut({ scope: 'local' });
    throw new ApiError(403, user ? 'Mật khẩu tạm đã hết hạn. Nhờ người quản trị cấp lại.' : 'Tài khoản chưa được cấp quyền hoặc đã bị khoá.');
  },
  async logout() { await db.auth.signOut({ scope: 'local' }); },
  async password(current, next) {
    await (await again(current)).auth.signOut({ scope: 'local' });
    const { error } = await db.auth.updateUser({ password: next });
    if (error) throw new ApiError(422, error.code === 'same_password' ? 'Mật khẩu mới phải khác mật khẩu cũ.' : error.code === 'weak_password' ? 'Mật khẩu mới quá yếu.' : 'Không đổi được mật khẩu.');
    await run(db.rpc('password_changed'));
  },
  async check(password) { await (await again(password)).auth.signOut({ scope: 'local' }); },
  async leaveOthers() {
    const { error } = await db.auth.signOut({ scope: 'others' });
    if (error) throw isAuthRetryableFetchError(error) ? new ApiError(0, OFFLINE) : new ApiError(422, 'Không đăng xuất được các máy khác.');
  },
  async handOver(to, password) {
    const aside = await again(password);
    try { await run(aside.rpc('hand_over', { heir: to })); } finally { await aside.auth.signOut({ scope: 'local' }); }
  },
  users: async () => (await run<AccountRow[]>(db.from('accounts').select('*').order('name'))).map(account),
  createUser: u => manage({ username: u.username, name: u.name, role: u.role, person: u.person }),
  async updateUser(u) { await run(db.from('accounts').update({ name: u.name.trim(), role: u.role, person: u.person, active: u.active }).eq('id', u.id)); },
  resetPassword: id => manage({ reset: id }),
  notices: () => run<Notices>(db.rpc('notices')),
  async seen(upto) { await run(db.rpc('seen', { upto })); },
  snapshots: () => run<Snapshot[]>(db.rpc('snapshots')),
  async takeSnapshot(before) { await run(db.rpc('take_snapshot', { before })); },
  readSnapshot: wanted => run<unknown>(db.rpc('read_snapshot', { wanted })),
  backupKey: () => run<BackupKey | null>(db.rpc('backup_key')),
  async setBackupKey(k, password) {
    if (password === undefined) return void await run(db.rpc('set_backup_key', k));
    const aside = await again(password);
    try { await run(aside.rpc('set_backup_key', k)); } finally { await aside.auth.signOut({ scope: 'local' }); }
  },
  backupStaff: () => run<Staff[]>(db.rpc('backup_accounts')),
  storageUse: () => run<Use>(db.rpc('storage_use')),
  async setQuota(bytes) { await run(db.rpc('set_quota', { bytes })); },
  docs: () => run<Docs>(db.rpc('files')),
  offerFile: (project, name, size) => run<string>(db.rpc('offer_file', { project, name, size })),
  async linkFile(device, project, name, size, path) { await run(db.rpc('link_file', { device, project, name, size, path })); },
  async dropFile(file) { await run(db.rpc('drop_file', { file })); },
  async setHub(device, name) { await run(db.rpc('set_hub', { device, name })); },
  callHub: (file, op, offer) => run<string>(db.rpc('call_hub', { file, op, offer })),
  callAnswer: call => run<string | null>(db.rpc('call_answer', { call })),
  hubCalls: device => run<Call[] | null>(db.rpc('hub_calls', { device })),
  async answerCall(device, call, answer) { await run(db.rpc('answer_call', { device, call, answer })); },
  async fileDone(device, file, path) { await run(db.rpc('file_done', { device, file, path })); },
  async restoreFile(device, { id, project, kind, name, size, who, at, path }) { await run(db.rpc('restore_file', { device, file: id, project, kind, name, size, who, at, path })); },
  archives: () => run<Archives>(db.rpc('archives')),
  archiveStart: (device, project) => run<{ id: string; text: string; sha: string }>(db.rpc('archive_start', { device, project })),
  async archiveKept(device, project, path, size, sha) { await run(db.rpc('archive_kept', { device, project, path, size, sha })); },
  archiveTrim: (device, project, sha) => run<number>(db.rpc('archive_trim', { device, project, sha })),
  async archiveOpen(project, body) { await run(db.rpc('archive_open', { project, body })); },
  async restoreArchive(device, { id, project, path, size, sha, rows, at }) { await run(db.rpc('restore_archive', { device, archive: id, project, path, size, sha, rows, at })); },
  async openSignup() {
    const r = await fetch(`${CLOUD?.url}/auth/v1/settings`, { headers: { apikey: CLOUD?.key ?? '' } });
    return r.ok && (await r.json() as { disable_signup?: boolean }).disable_signup === false;
  },
};
