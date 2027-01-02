// Nối với Supabase. Mọi quyền do Postgres quyết định, xem supabase/migrations.
import { createClient, FunctionsHttpError, isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';
import type { Role } from './access';
import { ASLEEP, beat, isAsleep, patient } from './awake';
import { ApiError, CLOUD, DESKTOP, WRONG_PASSWORD, type Account, type Backend, type Pairing, type Phone, type Snapshot } from './backend';
import type { Staff } from './backup';
import { received, type Change, type Received } from './changes';
import { OFFLINE, problem, type Failure } from './failure';
import { limited } from './limit';
import { today } from './logic';
import type { Notices } from './notices';
import { sessionStore } from './personal';
import type { Health } from './health';
import type { HistoryState, Pack } from './history';
import { machine } from './machine';
import type { Step } from './install';
import type { Use } from './storage';
import type { Call, Docs } from './transfer';
import type { Site } from './types';
import type { BackupKey } from './vault';

const POLL_MS = 60_000; // phòng khi kênh báo thay đổi bị đứt mà không hay
/** Supabase dừng mỗi câu lệnh sau 8 giây, phần còn lại dành cho mạng chậm. Nâng cấp database có giới hạn riêng dài hơn, file bộ cài thì nặng. */
const ask = limited((...a) => fetch(...a), 120_000, /\/rpc\/upgrade$|\/storage\/v1\//);
const db = createClient(CLOUD?.url || 'http://chua-cau-hinh.invalid', CLOUD?.key || 'chua-cau-hinh', { auth: { detectSessionInUrl: false, storage: sessionStore }, global: { fetch: patient(ask) } });

async function run<T>(call: PromiseLike<{ data: unknown; error: Failure | null; status: number }>): Promise<T> {
  const { data, error, status } = await call;
  if (error) throw problem(error, status);
  return data as T;
}
async function manage(body: object, as = db): Promise<string> {
  const { data, error } = await as.functions.invoke<{ password: string }>('accounts', { body });
  if (data?.password) return data.password;
  if (!(error instanceof FunctionsHttpError)) throw new ApiError(0, 'Không gọi được hàm accounts trên Supabase. Kiểm tra mạng, hoặc hàm chưa được cài.');
  const said = await (error.context as Response).json().catch(() => null) as { error?: string } | null;
  throw new ApiError((error.context as Response).status, said?.error ?? 'Supabase gặp lỗi.');
}

async function pair<T>(body: object, fn = 'accounts'): Promise<T> {
  const { data, error } = await db.functions.invoke<T>(fn, { body });
  if (data) return data;
  if (!(error instanceof FunctionsHttpError)) throw new ApiError(0, 'Mất kết nối. Kiểm tra mạng.');
  const r = error.context as Response, said = await r.json().catch(() => null) as { error?: string } | null;
  throw new ApiError(r.status, said?.error ?? 'Supabase gặp lỗi.');
}

/** Những danh sách phải hỏi lại đều đặn: giữ bản vừa tải cùng dấu của nó, database thấy dấu còn đúng thì không gửi lại. */
const had = new Map<string, { mark: string; list: unknown }>();
async function fresh<T>(what: 'files' | 'notices' | 'surveys'): Promise<T> {
  const was = had.get(what), r = await run<{ mark: string; list?: T }>(db.rpc('fresh', { what, known: was?.mark ?? '' }));
  if (r.list === undefined && was) return was.list as T;
  had.set(what, { mark: r.mark, list: r.list });
  return r.list as T;
}

interface AccountRow { id: string; username: string; name: string; role: Role; person: string; active: boolean; must_change: boolean; heir?: boolean; temp_until?: string | null }
const account = ({ must_change, temp_until, ...u }: AccountRow): Account => ({ ...u, mustChange: must_change, expired: must_change && !!temp_until && Date.parse(temp_until) < Date.now() });

async function self(): Promise<Account | null> {
  const { data, error } = await db.auth.getSession();
  if (error && isAuthRetryableFetchError(error)) throw new ApiError(0, OFFLINE);
  if (!data.session) return null;
  const row = await run<AccountRow | null>(db.from('accounts').select('*').eq('id', data.session.user.id).maybeSingle());
  return row?.active ? account(row) : null;
}

/** Chỉ nói là sai khi máy chủ thật sự bảo sai. Mất mạng hay thử quá nhiều lần thì nói đúng việc đó, kẻo người dùng gõ lại mãi. */
const refused = (e: AuthError, wrong: string, status = 422) =>
  // Không có mã lỗi nào là thứ trả lời không phải Supabase, như trang chặn của tường lửa.
  isAuthRetryableFetchError(e) || !(e.status || e.code) ? new ApiError(0, OFFLINE) : e.status === 429 ? new ApiError(429, 'Thử quá nhiều lần. Đợi vài phút rồi thử lại.') : new ApiError(status, wrong);

const REDO = 'Bấm Đổi mật khẩu lại với đúng mật khẩu mới để thử lại.';
/** Nhập lại mật khẩu trong một phiên riêng, phiên đang dùng giữ nguyên. Dùng xong phải đăng xuất phiên này. */
async function again(password: string) {
  const { data } = await db.auth.getSession();
  const aside = createClient(CLOUD?.url ?? '', CLOUD?.key ?? '', { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'thu-mat-khau' } });
  const { error } = await aside.auth.signInWithPassword({ email: data.session?.user.email ?? '', password });
  if (error) throw refused(error, WRONG_PASSWORD);
  return aside;
}

/** Tài khoản quản trị chỉ dùng được trên một máy, xem 20261228010000_quan_tri_mot_may.sql. */
interface Seat { state: 'in' | 'busy' | 'gone'; /** Máy đang giữ tài khoản. */ name: string }
const seat = async (op: 'look' | 'claim' | 'take' | 'join', as = db) => run<Seat>(as.rpc('admin_seat', { ...(await machine()), op }));

/** Bản nâng cấp mới nhất mà database đã có. */
export const schemaVersion = () => run<string>(db.rpc('schema_version'));
/** Database tự kiểm chữ ký, tự sao lưu rồi chạy, xem public.upgrade(). */
export const upgradeDatabase = (steps: Step[]) => run<number>(db.rpc('upgrade', { steps }));
/** Database có đủ cho bản ứng dụng này không. Database mới hơn ứng dụng thì vẫn dùng được. */
async function upToDate(): Promise<boolean> {
  try { return (await schemaVersion()) >= __SCHEMA__; } catch (e) {
    if (e instanceof ApiError && e.status === 422) return false;
    throw e;
  }
}

/** Xem Backend.takenBy. */
let taken = '';

export const cloud: Backend = {
  takenBy: () => taken,
  async me() {
    const user = await self();
    // Phiên đã bị đóng từ nơi khác (vừa lấy lại tài khoản, điện thoại vừa bị gỡ) thì token cũ vẫn trông như còn dùng được: đăng nhập lại từ đầu.
    const out = async (other = '') => { taken = other || taken; await db.auth.signOut({ scope: 'local' }); return { user: null, upgrade: false, other }; };
    if (!__WEB__ && user?.role === 'admin' && !user.mustChange) {
      // Gantto chỉ giao phiên lại cho Gantto Admin nên không nhận chỗ.
      const s = await seat(__EDITION__ === 'staff' ? 'look' : 'claim').catch(e => { if (e instanceof ApiError && e.status === 422) return null; throw e; });
      if (!s) return { user, upgrade: true }; // database chưa có hàm này
      if (s.state === 'gone') return out(s.name);
      if (s.state === 'busy') return { user, upgrade: false, other: s.name };
    }
    if (user && !(await upToDate())) return { user, upgrade: true };
    if (user && (__WEB__ || !user.mustChange) && !(await run<Role | null>(db.rpc('my_role')))) return out();
    return { user, upgrade: false };
  },
  async load(since, base) {
    const r = await run<{ seq: number } & Received>(db.rpc('pull', since < 0 ? {} : { since }));
    return { seq: r.seq, db: received(base, r), whole: r.whole };
  },
  surveys: () => fresh<Site[]>('surveys'),
  save: changes => run<{ from: number; seq: number; saved: Change[] }>(db.rpc('save', { changes })),
  asleep: () => isAsleep(CLOUD?.url ?? '', DESKTOP),
  listen(on, me) {
    let over = false, unsure = false;
    const shown = JSON.stringify(me);
    /** So tài khoản trên máy chủ với tài khoản màn hình đang theo. Hỏi không được thì nhịp hỏi kế tiếp hỏi lại. */
    const look = () => void self().then(u => { unsure = false; if (!over && JSON.stringify(u) !== shown) on.account(''); }, () => { unsure = true; if (!over) on.down(); });
    const ask = async () => {
      try {
        on.version(await run<number>(db.rpc('version')));
        if (unsure) look();
        // Ghi đè dòng "đã xem thông báo tới đâu" của chính tài khoản này. Số 0 không làm đổi chỗ đã xem, không vào lịch sử thay đổi.
        void beat(CLOUD?.url ?? '', today(), () => cloud.seen(0)).catch(() => {});
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) on.account(''); else on.down();
      }
    };
    const channel = db.channel('qlda', { config: { private: true } })
      .on('broadcast', { event: 'db' }, () => void ask())
      .on('broadcast', { event: 'accounts' }, look);
    for (const event of ['goi', 'ho-so'] as const) channel.on('broadcast', { event }, () => on.files(event));
    // Lần nào vào được kênh, kể cả vào lại sau khi rớt mạng, cũng hỏi lại: quyền có thể đã đổi lúc chưa nghe được gì.
    void db.realtime.setAuth().then(() => { if (!over) channel.subscribe(at => { if (at === 'SUBSCRIBED') look(); }); }, () => {}); // hỏng thì còn hỏi định kỳ ở dưới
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
      if (isAuthRetryableFetchError(error) && await cloud.asleep()) throw new ApiError(0, ASLEEP);
      throw refused(error, 'Email hoặc mật khẩu không đúng.', error.status ?? 400);
    }
    taken = '';
    const user = await self();
    if (user && !user.expired) return;
    await db.auth.signOut({ scope: 'local' });
    throw new ApiError(403, user ? 'Mật khẩu tạm đã hết hạn. Nhờ người quản trị cấp lại.' : 'Tài khoản chưa được cấp quyền hoặc đã bị khoá.');
  },
  async logout() { had.clear(); taken = ''; await db.auth.signOut({ scope: 'local' }); },
  async password(current, next) {
    // Lần trước đổi xong mà rớt mạng trước khi ghi nhận: mật khẩu mới đã là mật khẩu hiện tại, chỉ còn phải ghi nhận.
    let changed = false;
    const aside = await again(current).catch(async e => {
      if (!(e instanceof ApiError) || e.status !== 422) throw e;
      const now = await again(next).catch(() => { throw e; });
      changed = true;
      return now;
    });
    await aside.auth.signOut({ scope: 'local' });
    if (!changed && next === current) throw new ApiError(422, 'Mật khẩu mới phải khác mật khẩu cũ.'); // hỏi trước khi gỡ điện thoại
    const phones = await cloud.phones().then(x => x.length).catch(() => 0);
    await run(db.rpc('drop_phones')); // còn điện thoại đang nối thì database không cho đổi
    const { error } = changed ? { error: null } : await db.auth.updateUser({ password: next });
    if (error) {
      const e = refused(error, error.code === 'same_password' ? 'Mật khẩu mới phải khác mật khẩu cũ.' : error.code === 'weak_password' ? 'Mật khẩu mới quá yếu.' : 'Không đổi được mật khẩu.');
      throw phones ? new ApiError(e.status, `${e.message} Các điện thoại đã nối đều bị gỡ, cần nối lại.`) : e;
    }
    await run(db.rpc('password_changed')).catch(e => { throw e instanceof ApiError && (e.status === 0 || e.status >= 500) ? new ApiError(e.status, `Đã đổi mật khẩu, nhưng mất kết nối nên chưa xong. ${REDO}`) : e; });
    // Đổi mật khẩu thường là vì sợ lộ: máy khác và kết nối Claude đang đăng nhập bằng mật khẩu cũ cũng phải thoát.
    const { error: kept } = await db.auth.signOut({ scope: 'others' });
    if (kept) throw new ApiError(isAuthRetryableFetchError(kept) ? 0 : 422, `Đã đổi mật khẩu, nhưng chưa đăng xuất được các máy khác. ${REDO}`);
  },
  async takeSeat() { await seat('take'); taken = ''; },
  async check(password) { await (await again(password)).auth.signOut({ scope: 'local' }); },
  async leaveOthers() {
    const { error } = await db.auth.signOut({ scope: 'others' });
    if (error) throw isAuthRetryableFetchError(error) ? new ApiError(0, OFFLINE) : new ApiError(422, 'Không đăng xuất được các máy khác.');
  },
  async handOver(to, password) {
    const aside = await again(password);
    try { await seat('join', aside); return await manage({ heir: true, username: to.username, name: to.name }, aside); } finally { await aside.auth.signOut({ scope: 'local' }); }
  },
  async cancelHandOver() { await run(db.rpc('cancel_hand_over')); },
  users: async () => (await run<AccountRow[]>(db.from('accounts').select('*').order('name'))).map(account),
  createUser: u => manage({ username: u.username, name: u.name, role: u.role, person: u.person }),
  async updateUser(u) { await run(db.from('accounts').update({ name: u.name.trim(), role: u.role, person: u.person, active: u.active }).eq('id', u.id)); },
  resetPassword: id => manage({ reset: id }),
  notices: () => fresh<Notices>('notices'),
  async seen(upto) { await run(db.rpc('seen', { upto })); },
  snapshots: () => run<Snapshot[]>(db.rpc('snapshots')),
  async takeSnapshot(before) { await run(db.rpc('take_snapshot', { before })); },
  readSnapshot: wanted => run<unknown>(db.rpc('read_snapshot', { wanted })),
  backupKey: () => run<BackupKey | null>(db.rpc('backup_key')),
  async setBackupKey(k, password) {
    if (password === undefined) return void await run(db.rpc('set_backup_key', k));
    const aside = await again(password);
    try { await seat('join', aside); await run(aside.rpc('set_backup_key', k)); } finally { await aside.auth.signOut({ scope: 'local' }); }
  },
  backupStaff: () => run<Staff[]>(db.rpc('backup_accounts')),
  storageUse: () => run<Use>(db.rpc('storage_use')),
  health: () => run<Health>(db.rpc('health')),
  async setQuota(bytes) { await run(db.rpc('set_quota', { bytes })); },
  siteAddress: () => run<string>(db.rpc('site_address')),
  async setSiteAddress(url) { await run(db.rpc('set_site_address', { url })); },
  pairStart: code => run<string>(db.rpc('pair_start', { code })),
  pairState: pair => run<Pairing | null>(db.rpc('pair_state', { pair })),
  async pairAnswer(pair, number, allow) { await run(db.rpc('pair_answer', { pair, number, allow })); },
  phones: () => run<Phone[]>(db.rpc('my_phones')),
  async dropPhone(phone) { await run(db.rpc('drop_phone', { phone })); },
  claudeCount: () => run<number>(db.rpc('my_claude')),
  async dropClaude() { await run(db.rpc('drop_claude')); },
  pairScan: async (code, phone, device) => (await pair<{ number: string }>({ pair: code, phone, device })).number,
  async pairEnter(code, phone) {
    const { state, ticket } = await pair<{ state: 'wait' | 'gone' | 'in'; ticket?: string }>({ pair: code, phone });
    if (state !== 'in' || !ticket) return state;
    const { error } = await db.auth.verifyOtp({ token_hash: ticket, type: 'magiclink' });
    if (error) throw new ApiError(422, 'Không mở được phiên cho điện thoại. Tạo mã mới rồi quét lại.');
    // Chưa nhận chỗ thì phiên này không đọc được gì, nên không để lại phiên dở dang.
    for (let i = 0; ; i++) {
      try { await run(db.rpc('phone_ready', { phone })); return 'in'; } catch (e) {
        if (i < 3 && e instanceof ApiError && (e.status === 0 || e.status >= 500)) { await new Promise(r => setTimeout(r, 1500)); continue; }
        await db.auth.signOut({ scope: 'local' });
        throw e;
      }
    }
  },
  pushKey: () => run<string>(db.rpc('push_key')),
  pushMine: () => run(db.rpc('push_mine')),
  async pushJoin(t, { morning, remind }) { await run(db.rpc('push_join', { endpoint: t.endpoint, p256dh: t.p256dh, auth: t.auth, morning, remind })); },
  async pushLeave() { await run(db.rpc('push_leave')); },
  async pushTest() { await pair<{ sent: boolean }>({}, 'push/test'); },
  docs: () => fresh<Docs>('files'),
  offerFile: (project, name, size) => run<string>(db.rpc('offer_file', { project, name, size })),
  async linkFile(device, project, name, size, path) { await run(db.rpc('link_file', { device, project, name, size, path })); },
  async dropFile(file) { await run(db.rpc('drop_file', { file })); },
  async setHub(device, name) { await run(db.rpc('set_hub', { device, name })); },
  callHub: (file, op, offer) => run<string>(db.rpc('call_hub', { file, op, offer })),
  callAnswer: call => run<string | null>(db.rpc('call_answer', { call })),
  hubCalls: device => run<Call[] | null>(db.rpc('hub_calls', { device })),
  async answerCall(device, call, answer) { await run(db.rpc('answer_call', { device, call, answer })); },
  async fileDone(device, file, path) { await run(db.rpc('file_done', { device, file, path })); },
  historyState: () => run<HistoryState>(db.rpc('history_state')),
  historyNext: device => run<Pack | null>(db.rpc('history_next', { device })),
  async historyTrim(device, last, sha, size, path) { await run(db.rpc('history_trim', { device, last, sha, size, path })); },
  async openSignup() {
    const r = await fetch(`${CLOUD?.url}/auth/v1/settings`, { headers: { apikey: CLOUD?.key ?? '' } });
    return r.ok && (await r.json() as { disable_signup?: boolean }).disable_signup === false;
  },
};
