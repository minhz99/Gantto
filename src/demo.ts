// Nơi lưu giả cho bản xem thử theo tài khoản (npm run build:vai): cùng một bộ dữ liệu, đăng nhập bằng ai thì thấy và sửa
// đúng như người đó trên Supabase. Dữ liệu nằm trong bộ nhớ, tải lại trang là về như đầu.
import type { BackupKey } from './vault';
import { mayChange, type User } from './access';
import { ApiError, type Account, type Backend, type Phone, type Snapshot } from './backend';
import { apply, ConflictError, merge, same, type Change, type Item } from './changes';
import { addDays, boundKey, placedSteps, today } from './logic';
import { openDuties, settingsOf } from './settings';
import type { Dates, Notice } from './notices';
import { stored } from './personal';
import { makeSeed } from './seed';
import type { Doc } from './transfer';
import type { Db, Project, Site } from './types';
import { baseOf, leadsOf } from './units';

const account = (id: string, name: string, role: User['role'], person: string): User => ({ id, name, role, person, username: `${id}@vi-du.vn`, mustChange: false });
export const ACCOUNTS = [
  { label: 'Quản trị (Gantto Admin)', user: account('quan-tri', 'Quản trị hệ thống', 'admin', '') },
  { label: 'Quản lý dự án', user: account('quan-ly', 'Trịnh Thu Trang', 'dieuphoi', 'kd1') },
  { label: 'Nhân viên', user: account('nhan-vien', 'Lê Hữu Phúc', 'nhanvien', 'kt2') },
];

export function demoData(now: string): Db {
  const db = makeSeed(now);
  // Mỗi cách được xem dự án đều có ví dụ: hỗ trợ, được chọn cho xem, và dự án công khai.
  const over: Record<string, Partial<Project>> = { p14: { helpers: ['kt2'] }, p21: { viewers: ['kt2'] }, p18: { shared: true } };
  return { ...db, projects: db.projects.map(p => ({ ...p, ...over[p.id] })) };
}

/** Những gì một người đọc được, cùng quy tắc với các policy "đọc" và my_projects() trong supabase/migrations. */
export function visible(db: Db, u: User): Db {
  if (u.role !== 'nhanvien') return db;
  const mine = new Set(db.assignments.filter(a => a.person === u.person && a.project).map(a => a.project));
  for (const t of db.trips) if (t.project && t.people.some(x => x.person === u.person)) mine.add(t.project);
  for (const p of db.projects) if (p.shared || leadsOf(p).includes(u.person) || p.viewers.includes(u.person) || p.helpers.includes(u.person)) mine.add(p.id);
  return {
    ...db, groups: [],
    projects: db.projects.filter(p => mine.has(p.id)),
    customers: db.customers.filter(c => db.projects.some(p => mine.has(p.id) && [c.name, c.short].includes(p.company))),
    assignments: db.assignments.filter(a => a.person === u.person || mine.has(a.project)),
    duties: openDuties(settingsOf(db)) ? db.duties : db.duties.filter(d => d.person === u.person),
    // Chuyến của dự án không được xem thì chỉ có tên dự án, người đi, ngày, như hàm hidden_trips().
    trips: db.trips.flatMap(t => {
      if (!t.project || mine.has(t.project)) return [t];
      const p = db.projects.find(x => x.id === t.project);
      return p ? [{ ...t, title: p.company, place: '', works: [], gear: [], people: t.people.map(c => ({ ...c, role: '' })) }] : [];
    }),
  };
}

/** Như hàm surveys() trong database. */
export const surveysOf = (db: Db): Site[] => db.projects.map(p => ({
  id: p.id, company: p.company, tech: p.tech, helpers: p.helpers, units: p.units.filter(u => baseOf(settingsOf(db), u.key) !== 'KD'),
  milestones: placedSteps(p, settingsOf(db)).map(({ m: { from = '', plan, done, ...m } }) => ({ key: boundKey(m), from, plan, done })),
})).filter(p => p.milestones.length);

interface Log { seq: number; at: string; who: string; before: Project | null; after: Project }
const involved = (p: Project, person: string) => leadsOf(p).includes(person) || p.helpers.includes(person);
const dates = ({ deadline, milestones, products }: Project): Dates => ({ deadline, milestones, products });

/** Như hàm notices() trong database. */
export function noticesFor(log: Log[], db: Db, u: User): Notice[] {
  return log.flatMap(l => {
    const now = db.projects.find(p => p.id === l.after.id);
    if (l.who === u.id || !now || !involved(now, u.person) || !involved(l.after, u.person)) return [];
    const added = !l.before || !involved(l.before, u.person);
    if (!added && same(dates(l.before!), dates(l.after))) return [];
    return [{ seq: l.seq, at: l.at, who: ACCOUNTS.find(a => a.user.id === l.who)?.user.name ?? '', project: l.after.id, added, before: added ? null : dates(l.before!), after: added ? null : dates(l.after) }];
  }).reverse();
}

let accounts: Account[] = ACCOUNTS.map(a => ({ ...a.user, active: true }));
const copies: { info: Snapshot; db: Db }[] = [];
let db = demoData(today()), seq = 1, me: User | null = ACCOUNTS[1].user;
const log: Log[] = [], seen: Record<string, number> = {};
const record = (who: string, before: Project | null, after: Project, at = new Date()) => log.push({ seq: ++seq, at: at.toISOString(), who, before, after });

// Vài thay đổi có sẵn để chuông thông báo đều có mục.
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);
const get = (id: string) => db.projects.find(p => p.id === id)!;
record('quan-ly', { ...get('p8'), deadline: addDays(get('p8').deadline, -7) }, get('p8'), ago(26));
record('quan-ly', { ...get('p10'), milestones: get('p10').milestones.map(m => (m.key === 'cung' ? { ...m, plan: addDays(m.plan, -4) } : m)) }, get('p10'), ago(5));
record('quan-ly', { ...get('p14'), helpers: [] }, get('p14'), ago(2));

/** Đăng nhập bằng tài khoản khác. Gọi connect() sau đó để tải lại. */
export const signIn = (id: string) => { me = accounts.find(a => a.id === id && a.active) ?? null; };
const who = () => { if (!me) throw new ApiError(401, 'Chưa đăng nhập.'); return me; };
const admin = () => { if (who().role !== 'admin') throw new ApiError(403, 'Chỉ quản trị mới làm được việc này.'); };
const TEMPORARY = 'mat-khau-mau';
let moved = false, paired = 0;
let claude = 1;
let phones: Phone[] = [{ id: 'dt1', device: 'Samsung SM-S921B', at: ago(50).toISOString() }];
let key: BackupKey | null = null, quota: number | null = null;
let files: (Doc & { by: string })[] = [
  { id: 'hs1', project: 'p8', kind: 'cu', name: 'Báo cáo năm trước.zip', size: 148_000_000, ready: true, who: 'Quản trị hệ thống', by: 'quan-tri', mine: false, at: ago(70).toISOString(), path: 'D:\\Hồ sơ' },
  { id: 'hs2', project: 'p14', kind: 'nop', name: 'Hồ sơ hoàn thành.zip', size: 412_000_000, ready: true, who: 'Lê Hữu Phúc', by: 'nhan-vien', mine: false, at: ago(4).toISOString(), path: 'D:\\Hồ sơ' },
];
const addFile = (f: Pick<Doc, 'project' | 'kind' | 'name' | 'size' | 'ready' | 'path'>) => { const id = `hs${Date.now()}`; files = [{ ...f, id, who: who().name, by: who().id, mine: true, at: new Date().toISOString() }, ...files]; return id; };
const off = () => Promise.reject(new ApiError(405, 'Bản xem thử không có phần này.'));

export const demo: Backend = {
  me: async () => ({ user: me, upgrade: false }),
  load: async () => ({ seq, db: visible(db, who()) }),
  surveys: async () => { who(); return surveysOf(db); },
  async save(changes) {
    const u = who(), from = seq, saved: Change[] = [];
    for (const c of changes) {
      const current = (db[c.table] as unknown as Item[]).find(x => x.id === c.id) ?? null;
      if (!mayChange(u, c, current, settingsOf(db))) throw new ApiError(403, 'Bạn không có quyền sửa mục này.');
      try { saved.push({ ...c, before: current, after: merge(current, c) }); } catch (e) {
        throw e instanceof ConflictError ? new ApiError(409, 'Người khác vừa sửa mục này.') : e;
      }
    }
    db = apply(db, saved);
    seq++;
    for (const c of saved) if (c.table === 'projects' && c.after) record(u.id, c.before as Project | null, c.after as unknown as Project);
    // Xoá dự án thì lịch của dự án cũng do giao diện gửi kèm, nên không phải dọn gì thêm.
    return { from, seq, saved };
  },
  asleep: async () => false,
  listen: () => () => {},
  login: () => Promise.reject(new ApiError(400, 'Chọn tài khoản ở thanh trên cùng.')),
  logout: async () => { me = null; },
  notices: async () => ({ seen: seen[who().id] ?? 0, list: noticesFor(log, db, who()) }),
  seen: async upto => { seen[who().id] = upto; },
  password: off,
  check: async () => {},
  leaveOthers: async () => {},
  takeSeat: async () => {},
  async handOver(to) {
    admin();
    const username = to.username.trim().toLowerCase(), old = accounts.find(a => a.username === username);
    if (old && (old.role !== 'admin' || old.active)) throw new ApiError(422, 'Email này đang dùng cho một tài khoản khác. Quản trị mới cần email chưa dùng trong Gantto.');
    accounts = [...accounts.filter(a => a !== old), { id: old?.id ?? `tk-${accounts.length + 1}`, username, name: to.name.trim(), role: 'nhanvien', person: '', active: true, mustChange: true, heir: true }];
    return TEMPORARY;
  },
  async cancelHandOver() { admin(); accounts = accounts.map(a => (a.heir ? { ...a, heir: false, active: false, role: 'admin' } : a)); },
  users: async () => { admin(); return accounts; },
  async createUser(u) {
    admin();
    if (accounts.some(a => a.username === u.username.trim().toLowerCase())) throw new ApiError(409, 'Email này đã có tài khoản.');
    accounts = [...accounts, { ...u, id: `tk-${accounts.length + 1}`, username: u.username.trim().toLowerCase(), mustChange: true }];
    return TEMPORARY;
  },
  async updateUser(u) {
    admin();
    const next = accounts.map(a => (a.id === u.id ? u : a));
    if (next.filter(a => a.role === 'admin' && a.active).length !== 1) throw new ApiError(409, 'Công ty phải có đúng một quản trị.');
    accounts = next;
  },
  resetPassword: async () => { admin(); return TEMPORARY; },
  snapshots: async () => { admin(); return copies.map(c => c.info).reverse(); },
  async takeSnapshot(before) {
    admin();
    copies.push({ db, info: { id: copies.length + 1, at: new Date().toISOString(), kind: before ? 'before' : 'manual', projects: db.projects.length, people: db.people.length } });
  },
  readSnapshot: async id => { admin(); return copies.find(c => c.info.id === id)?.db; },
  backupKey: async () => key,
  setBackupKey: async k => { admin(); key = k; },
  backupStaff: async () => accounts.filter(a => a.active).map(({ username, name, role, person }) => ({ username, name, role, person })),
  storageUse: async () => { admin(); return { total: moved ? 88_000_000 : 142_000_000, quota, parts: { history: moved ? 7_000_000 : 61_000_000, snapshots: 43_000_000, projects: 9_000_000, duties: 6_000_000, other: 23_000_000 } }; },
  health: async () => { admin(); return { backup: { ok: ago(12).toISOString(), fail: null, note: '', late: false }, push: null, pull: 1_100_000, size: 142_000_000, waiting: 0 }; },
  siteAddress: async () => (stored('quan-ly-du-an/ban-web') || who().role !== 'admin' ? 'https://gantto.cong-ty-mau.workers.dev/' : ''),
  setSiteAddress: async () => {},
  pairStart: async () => { paired = Date.now(); return 'mau'; },
  // Vài giây sau coi như có điện thoại quét, để xem được bước xác nhận.
  pairState: async () => paired ? ({ device: Date.now() - paired > 5000 ? 'iPhone' : '', number: Date.now() - paired > 5000 ? '482' : '', allowed: false }) : null,
  async pairAnswer(_, __, allow) { paired = 0; if (allow) phones = [{ id: `dt${Date.now()}`, device: 'iPhone', at: new Date().toISOString() }, ...phones]; },
  phones: async () => phones,
  dropPhone: async id => { phones = phones.filter(p => p.id !== id); },
  pushKey: async () => '',
  pushMine: async () => null,
  pushJoin: async () => { throw new ApiError(400, 'Bản xem thử không gửi thông báo.'); },
  pushLeave: async () => {},
  pushTest: async () => { throw new ApiError(400, 'Bản xem thử không gửi thông báo.'); },
  claudeCount: async () => claude,
  dropClaude: async () => { claude = 0; },
  pairScan: off, pairEnter: off,
  setQuota: async bytes => { admin(); quota = bytes; },
  historyState: async () => { admin(); const was = { since: ago(24 * 700).toISOString(), until: ago(24 * 35).toISOString(), at: new Date().toISOString() }; return moved ? { live: 4e6, ready: 0, waiting: 0, moved: 21_400, size: 6_200_000, ...was } : { live: 58e6, ready: 54e6, waiting: 21_400, moved: 0, size: 0, since: null, until: null, at: null }; },
  historyNext: async () => null,
  async historyTrim() { admin(); moved = true; },
  openSignup: async () => false,
  async docs() {
    const u = who(), mine = new Set(visible(db, u).projects.map(p => p.id));
    return { hub: { name: 'Máy của Quản trị hệ thống', on: true, device: '' }, list: files.filter(f => mine.has(f.project)).map(({ by, ...f }) => ({ ...f, mine: by === u.id })) };
  },
  offerFile: async (project, name, size) => addFile({ project, kind: 'nop', name, size, ready: false, path: '' }),
  linkFile: async (_, project, name, size, path) => { admin(); addFile({ project, kind: 'cu', name, size, ready: true, path }); },
  dropFile: async id => { files = files.filter(f => f.id !== id); },
  setHub: async () => admin(),
  callHub: off, callAnswer: off, hubCalls: off, answerCall: off,
  fileDone: async (_, id, path) => { files = files.map(f => (f.id === id ? { ...f, ready: true, path } : f)); },
};
