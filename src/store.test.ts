import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import type { Backend } from './backend';
import { apply, type Change } from './changes';
import type { Db } from './types';
import { makeSeed } from './seed';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock('./cloud'); vi.doUnmock('react'); vi.resetModules(); });

type Listener = Parameters<Backend['listen']>[0];
/** Máy chủ giả: đếm số lần tải mốc của những dự án không được xem. */
async function open(role: string) {
  vi.useFakeTimers({ now: new Date('2026-12-28T02:00:00Z') });
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const who = { id: 'u1', name: 'A', username: 'a', role, person: 'kt1' };
  const count = { load: 0, surveys: 0 };
  let seq = 0, on!: Listener, change = (db: Db): Db => db;
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user: { ...who }, upgrade: false }),
    load: async (_: number, base: Db) => { count.load++; return { seq, db: change(base) }; },
    surveys: async () => { count.surveys++; return []; },
    listen: (l: Listener) => { on = l; return () => {}; },
    asleep: async () => false,
  } }));
  await import('./store');
  const settle = async () => { for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(0); };
  await vi.waitFor(() => assert.ok(on));
  await settle();
  return { count, who, settle, push: async (f: (db: Db) => Db) => { change = f; seq++; on.version(seq); await settle(); }, account: async () => { on.account('u1'); await settle(); } };
}

test('nhân viên: mốc của dự án khác chỉ tải lại khi dự án, cài đặt đổi hoặc đã lâu', async () => {
  const s = await open('nhanvien');
  assert.deepEqual(s.count, { load: 1, surveys: 1 });
  await s.push(db => ({ ...db, duties: [] }));
  assert.deepEqual(s.count, { load: 2, surveys: 1 }, 'chấm công thì không');
  await s.push(db => ({ ...db, projects: [] }));
  assert.equal(s.count.surveys, 2, 'dự án đổi');
  await s.push(db => ({ ...db, settings: [] }));
  assert.equal(s.count.surveys, 3, 'cài đặt đổi');
  await s.push(db => ({ ...db, duties: [] }));
  await vi.advanceTimersByTimeAsync(5 * 60_000 + 1000);
  assert.equal(s.count.surveys, 4, 'để yên thì sau năm phút tự tải');
});

test('quyền tài khoản đổi thì tải lại ngay', async () => {
  const s = await open('nhanvien');
  await s.push(db => ({ ...db, duties: [] }));
  const before = s.count.surveys;
  await s.account();
  assert.equal(s.count.surveys, before + 1);
  s.who.role = 'quanly';
  await s.account();
  assert.equal(s.count.surveys, before + 1, 'người thấy mọi dự án thì không cần');
});

test('thay đổi chưa gửi còn nguyên sau khi đăng nhập bằng mật khẩu tạm', async () => {
  const seed = makeSeed('2026-12-28'), before = seed.projects[0], after = { ...before, note: 'Sửa lúc mất mạng' }, key = 'quan-ly-du-an/cho-gui/u1';
  const disk = new Map([[key, JSON.stringify([[{ table: 'projects', id: before.id, before, after }]])]]);
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => disk.set(k, v), removeItem: (k: string) => disk.delete(k) });
  vi.stubGlobal('sessionStorage', {});
  let user: unknown = null;
  const sent: unknown[] = [];
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user, upgrade: false }),
    load: async () => ({ seq: 1, db: seed }),
    surveys: async () => [],
    save: async (saved: unknown) => { sent.push(saved); return { from: 1, seq: 2, saved }; },
    listen: () => () => {},
    asleep: async () => false,
  } }));
  const store = await import('./store'), who = { id: 'u1', name: 'A', username: 'a', role: 'dieuphoi', person: 'kt1' };
  user = { ...who, mustChange: true };
  await store.connect();
  assert.equal(sent.length, 0, 'chưa đổi mật khẩu thì chưa gửi');
  assert.ok(disk.has(key), 'vẫn giữ trên máy');
  user = { ...who, mustChange: false };
  await store.connect();
  await vi.waitFor(() => assert.equal(sent.length, 1));
  assert.ok(JSON.stringify(sent[0]).includes('Sửa lúc mất mạng'));
});

/** Máy dùng chung: `as` đổi người đang đăng nhập, `hold` giữ lại lần tải hoặc lần lưu kế tiếp cho tới khi gọi hàm trả về. */
async function shared(disk = new Map<string, string>()) {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => disk.set(k, v), removeItem: (k: string) => disk.delete(k) });
  vi.stubGlobal('sessionStorage', {});
  const seed = makeSeed('2026-12-28'), sent: string[] = [], since: number[] = [];
  const account = (id: string) => ({ id, name: id, username: id, role: 'dieuphoi', person: 'kt1', mustChange: false });
  let id: string | null = 'A', stuck = false, on: Listener | undefined, gate: Promise<void> | null = null, fail = false, slow = false;
  const pass = async () => { const g = gate; gate = null; await g; if (g && fail) throw new Error('hỏng'); };
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user: id && account(id), upgrade: false }),
    // Như máy chủ thật: hỏi từ đầu thì trả đủ, còn lại chỉ trả phần mới.
    load: async (from: number, base: Db) => { since.push(from); if (slow) throw new (await import('./backend')).ApiError(500, 'Database trả lời quá lâu.', '57014'); const db = from >= 0 ? base : id === 'B' ? { ...seed, projects: seed.projects.slice(0, 2) } : seed; await pass(); return { seq: 5, db }; },
    save: async (saved: unknown) => { sent.push(JSON.stringify(saved)); await pass(); return { from: slow ? 6 : 5, seq: slow ? 7 : 6, saved }; },
    surveys: async () => [],
    logout: () => (stuck ? new Promise<void>(() => {}) : Promise.resolve()),
    listen: (l: Listener) => { on = l; return () => {}; },
    asleep: async () => false,
  } }));
  vi.doMock('react', async load => ({ ...(await load<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
  const store = await import('./store'), rest = () => new Promise<void>(r => setTimeout(r, 10));
  await vi.waitFor(() => assert.ok(on));
  await rest();
  let now!: Db;
  return {
    store, seed, sent, since, disk, rest,
    version: (n: number) => on!.version(n),
    as: (next: string | null) => { id = next; },
    hold: (broken = false) => { let go!: () => void; fail = broken; gate = new Promise<void>(r => { go = r; }); return go; },
    /** Máy chủ nhận lời đăng xuất mà không trả lời. */
    hang: () => { stuck = true; },
    /** Người khác vừa lưu trước nên phải tải lại, và lần tải đó bị quá giờ. */
    late: () => { slow = true; },
    state: () => store.useStore(),
    seen: () => { store.update(db => { now = db; return db; }); return now; },
  };
}

test('đăng xuất lúc đang tải: người đăng nhập sau không thấy dữ liệu của người trước', async () => {
  const s = await shared(), go = s.hold();
  s.version(9);
  await s.rest();
  await s.store.logout();
  s.as(null);
  go();
  await s.rest();
  assert.equal(s.seen().projects.length, 0, 'bản về muộn bị bỏ');
  s.as('B');
  await s.store.connect();
  assert.equal(s.since.at(-1), -1, 'tải lại từ đầu');
  assert.equal(s.seen().projects.length, 2);
});

test('đăng xuất lúc đang nối: không tự vào lại bằng tài khoản vừa thoát', async () => {
  const s = await shared(), go = s.hold(), joining = s.store.connect();
  await s.rest();
  await s.store.logout();
  go();
  await joining;
  assert.equal(s.seen().projects.length, 0);
});

for (const broken of [false, true]) test(`lần lưu của người trước ${broken ? 'hỏng' : 'xong'} muộn: thay đổi chờ gửi của người sau vẫn còn và được gửi`, async () => {
  const [first, second] = makeSeed('2026-12-28').projects, key = 'quan-ly-du-an/cho-gui/B';
  const s = await shared(new Map([[key, JSON.stringify([[{ table: 'projects', id: second.id, before: second, after: { ...second, note: 'của B' } }]])]]));
  const go = s.hold(broken);
  s.store.update(db => ({ ...db, projects: db.projects.map(p => (p.id === first.id ? { ...p, note: 'của A' } : p)) }));
  await s.rest();
  await s.store.logout();
  s.as('B');
  await s.store.connect();
  go();
  await vi.waitFor(() => assert.equal(s.sent.length, 2));
  assert.ok(s.sent[1].includes('của B') && !s.sent[1].includes('của A'));
  await vi.waitFor(() => assert.ok(!s.disk.has(key), 'gửi xong mới bỏ khỏi máy'));
  assert.deepEqual(s.seen().projects.map(p => p.note).filter(n => n?.startsWith('của')), ['của B']);
});

test('đã lưu xong mà tải bản mới bị lỗi: không báo là chưa lưu, vẫn hoàn tác được', async () => {
  const s = await shared(), [p] = s.seed.projects;
  s.late();
  s.store.update(db => ({ ...db, projects: db.projects.map(x => (x.id === p.id ? { ...x, note: 'mới' } : x)) }));
  await vi.waitFor(() => assert.equal(s.sent.length, 1));
  await s.rest();
  const seen = s.state();
  assert.deepEqual([seen.notice, seen.history.length, seen.online], ['', 1, false]);
});

/** Máy chủ giả ghi thật như save() trong database, có người khác cùng sửa. `hold` giữ câu trả lời của lần tải kế tiếp. */
async function live(seed: Db) {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const { apply, diff, ConflictError } = await import('./changes'), { ApiError } = await import('./backend');
  let db = seed, seq = 1, on: Listener | undefined, gate: Promise<void> | null = null;
  const others = (change: (db: Db) => Db) => { db = change(db); seq++; };
  const before: (() => void)[] = []; // chạy ngay trước lần lưu kế tiếp
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user: { id: 'u', name: 'u', username: 'u', role: 'dieuphoi', person: '', mustChange: false }, upgrade: false }),
    load: async () => { const answer = { seq, db }, g = gate; gate = null; await g; return answer; },
    save: async (changes: Parameters<typeof apply>[1]) => {
      before.shift()?.();
      const from = seq, was = db;
      try { db = apply(db, changes); } catch (e) { throw e instanceof ConflictError ? new ApiError(409, 'Người khác vừa sửa mục này.') : e; }
      return { from, seq: ++seq, saved: diff(was, db) };
    },
    listen: (l: Listener) => { on = l; return () => {}; },
    asleep: async () => false,
  } }));
  vi.doMock('react', async load => ({ ...(await load<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
  const store = await import('./store');
  await vi.waitFor(() => assert.ok(on));
  return { store, others, before, server: () => db, version: () => on!.version(seq), hold: () => { let go!: () => void; gate = new Promise<void>(r => { go = r; }); return go; }, state: () => store.useStore() };
}
const noted = (id: string, over: object) => (db: Db): Db => ({ ...db, projects: db.projects.map(p => (p.id === id ? { ...p, ...over } : p)) });

test('sửa liên tiếp một ô lúc người khác lưu ô khác: bản tải về muộn không làm mất lần sửa nào của mình', async () => {
  const s = await live(makeSeed('2026-12-28'));
  s.others(noted('p1', { address: 'của người khác' }));
  const rest = () => new Promise<void>(r => setTimeout(r, 10)), old = s.hold();
  s.version(); // lần tải này đọc trước khi mình lưu
  await rest();
  const fresh = s.hold();
  for (const note of ['một', 'hai', 'ba', 'bốn']) s.store.update(noted('p1', { note }));
  await vi.waitFor(() => assert.equal(s.server().projects.find(x => x.id === 'p1')!.note, 'một'));
  old(); // và về sau khi mình lưu
  await rest();
  fresh();
  await vi.waitFor(() => assert.equal(s.state().unsaved, 0));
  const p = s.server().projects.find(x => x.id === 'p1')!;
  assert.deepEqual([p.note, p.address, s.state().notice], ['bốn', 'của người khác', '']);
});

test('người khác sửa đúng lúc đang khôi phục: so lại rồi khôi phục nốt, không bỏ cả nhóm', async () => {
  const backup = makeSeed('2026-12-28'), s = await live({ ...backup, projects: backup.projects.slice(5).map(p => ({ ...p, note: 'hỏng' })), assignments: [], trips: [], duties: [] });
  for (let i = 0; i < 3; i++) s.before.push(() => s.others(noted('p9', { note: `người khác ${i}` })));
  s.store.replaceAll(backup);
  await vi.waitFor(() => assert.equal(s.state().unsaved, 0));
  const byId = (list: { id: string }[]) => Object.fromEntries(list.map(x => [x.id, x]));
  for (const t of ['projects', 'assignments', 'trips', 'duties'] as const) assert.deepEqual(byId(s.server()[t]), byId(backup[t]), t);
  assert.equal(s.state().notice, '');
});

test('khôi phục lúc người khác sửa liên tục, lần gửi nào cũng có mục vừa đổi: vẫn khôi phục đủ', async () => {
  const backup = makeSeed('2026-12-28'), s = await live({ ...backup, projects: backup.projects.map(p => ({ ...p, note: 'hỏng' })), assignments: [], trips: [], duties: [] });
  for (let i = 0; i < 40; i++) s.before.push(() => s.others(noted(backup.projects[(i * 7) % backup.projects.length].id, { note: `người khác ${i}` })));
  s.store.replaceAll(backup);
  await vi.waitFor(() => assert.equal(s.state().unsaved, 0), 5000);
  const byId = (list: { id: string }[]) => Object.fromEntries(list.map(x => [x.id, x]));
  for (const t of ['assignments', 'trips', 'duties'] as const) assert.deepEqual(byId(s.server()[t]), byId(backup[t]), t);
  assert.deepEqual(s.server().projects.filter(p => p.note === 'hỏng'), [], 'không bỏ sót dự án nào');
  assert.equal(s.state().notice, '');
});

test('mã mới không trùng dù tạo hàng loạt trong cùng một phần nghìn giây', async () => {
  const { store } = await live(makeSeed('2026-12-28')), now = vi.spyOn(Date, 'now').mockReturnValue(1_798_000_000_000);
  const ids = Array.from({ length: 100_000 }, () => store.newId('d'));
  now.mockRestore();
  assert.equal(new Set(ids).size, ids.length);
});

test('bị máy khác thay chỗ: lời gọi nào báo hết phiên trước cũng phải nói được tên máy đó', async () => {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.doMock('react', () => ({ useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
  const user = { id: 'u1', name: 'A', username: 'a', role: 'admin', person: '' };
  let on!: Listener, taken = '', out = false;
  const { ApiError } = await import('./backend');
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => (out ? { user: null, upgrade: false, other: '' } : { user, upgrade: false }), // lời gọi khác vừa đăng xuất phiên này xong
    load: async (_: number, base: Db) => { if (out) throw new ApiError(401, 'Hết phiên.'); return { seq: 0, db: base }; },
    surveys: async () => [], asleep: async () => false, takenBy: () => taken, listen: (l: Listener) => { on = l; return () => {}; },
  } }));
  const { connect, useStore } = await import('./store');
  await vi.waitFor(() => assert.equal(useStore().phase, 'ready'));
  for (const lose of [() => on.version(5), () => on.account('')]) {
    out = true; taken = 'Máy ở nhà';
    lose();
    await vi.waitFor(() => assert.deepEqual([useStore().phase, useStore().other], ['login', 'Máy ở nhà']));
    out = false; taken = '';
    await connect();
    assert.deepEqual([useStore().phase, useStore().other], ['ready', '']);
  }
  // Hết phiên vì lý do khác thì không nói tên máy nào.
  out = true;
  on.version(5);
  await vi.waitFor(() => assert.equal(useStore().phase, 'login'));
  await new Promise(r => setTimeout(r, 20));
  assert.equal(useStore().other, '');
});

test('vừa đăng nhập xong mà tải dữ liệu hỏng: ra màn hình báo mất kết nối, không đứng im ở chỗ cũ', async () => {
  const s = await shared();
  await s.store.logout();
  s.as('B');
  const go = s.hold(true), opening = s.store.enter();
  assert.equal(s.state().phase, 'loading', 'hiện Đang mở... ngay');
  await s.rest();
  go();
  await opening;
  assert.deepEqual([s.state().phase, s.state().user], ['unreachable', null]);
  await s.store.connect();
  assert.deepEqual([s.state().phase, s.state().user?.id], ['ready', 'B']);
});

test('đăng xuất lúc máy chủ không trả lời: vẫn thoát sau một giây, máy không còn phiên và dữ liệu', async () => {
  const s = await shared(), token = 'sb-thu-auth-token';
  vi.stubGlobal('sessionStorage', { [token]: 'phiên', removeItem(k: string) { delete (this as unknown as Record<string, unknown>)[k]; } });
  s.hang();
  await s.store.logout();
  assert.deepEqual([s.state().phase, s.seen().projects.length], ['login', 0]);
  assert.ok(!(token in sessionStorage));
});

test.each([
  ['hạ xuống nhân viên', { role: 'dieuphoi', person: 'kt1' }, { role: 'nhanvien', person: 'kt1' }, 2, -1],
  ['gắn sang người khác', { role: 'nhanvien', person: 'kt1' }, { role: 'nhanvien', person: 'kt2' }, 3, -1],
  ['chỉ đổi tên hiển thị', { role: 'nhanvien', person: 'kt1' }, { name: 'B' }, 2, 6],
])('%s, máy lưu một việc trước khi biết: chỉ còn thấy đúng phần của mình', async (_, from, to, projects, tail) => {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.doMock('react', async load => ({ ...(await load<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
  const seed = makeSeed('2026-12-28'), who = { id: 'u1', name: 'A', username: 'a', mustChange: false, ...from }, since: number[] = [];
  const sees = (): Db => ({ ...seed, projects: who.role === 'dieuphoi' ? seed.projects : seed.projects.slice(0, who.person === 'kt1' ? 2 : 3) });
  let on: Listener | undefined, seq = 5, moved = -1;
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user: { ...who }, upgrade: false }),
    // Như pull() trong database: tải toàn bộ khi tài khoản đổi quyền sau số máy đang có.
    load: async (n: number, base: Db) => { since.push(n); return { seq, db: n < 0 || n <= moved ? sees() : base }; },
    save: async (saved: unknown) => ({ from: seq, seq: ++seq, saved }),
    surveys: async () => [],
    listen: (l: Listener) => { on = l; return () => {}; },
    asleep: async () => false,
  } }));
  const store = await import('./store'), rest = () => new Promise(r => setTimeout(r, 10));
  await vi.waitFor(() => assert.ok(on));
  await rest();
  Object.assign(who, to);
  if (!('name' in to)) moved = seq;
  store.update(d => ({ ...d, projects: d.projects.map((p, i) => (i ? p : { ...p, note: 'vừa lưu' })) }));
  await rest();
  on!.account('u1');
  await rest();
  assert.equal(store.useStore().db.projects.length, projects);
  assert.deepEqual(since.slice(1), [tail], 'chỉ tải lại từ đầu khi phần được thấy đã khác');
});

/** Máy của một quản lý đang mở ở số 5. `world` là máy chủ: đổi được quyền, dữ liệu, và làm hỏng lời hỏi tài khoản. */
async function boss() {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.doMock('react', async load => ({ ...(await load<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
  const world = { db: makeSeed('2026-12-28'), role: 'dieuphoi', seq: 5, moved: -1, trimmed: 0, down: false, refuse: false }, since: number[] = [];
  let on: Listener | undefined;
  vi.doMock('./cloud', async () => { const { ApiError } = await import('./backend'); return { cloud: {
    me: async () => { if (world.down) throw new ApiError(0, ''); return { user: { id: 'u1', name: 'A', username: 'a', mustChange: false, role: world.role, person: 'kt1' }, upgrade: false }; },
    // Như pull() trong database: nhân viên vừa đổi quyền, hoặc lịch sử từ số đó đã dọn, thì được trả cả bản.
    load: async (n: number, base: Db) => {
      since.push(n);
      const manages = world.role === 'dieuphoi', whole = n < world.trimmed || (!manages && n <= world.moved);
      return { seq: world.seq, db: whole ? { ...world.db, projects: manages ? world.db.projects : world.db.projects.slice(0, 2) } : base, whole };
    },
    save: async () => { if (world.refuse) throw new ApiError(409, 'Người khác vừa sửa mục này.'); throw new ApiError(0, ''); },
    surveys: async () => [], asleep: async () => false,
    listen: (l: Listener) => { on = l; return () => {}; },
  } }; });
  const store = await import('./store'), rest = () => new Promise(r => setTimeout(r, 10));
  await vi.waitFor(() => assert.ok(on));
  await rest();
  return {
    world, since, store,
    role(r: string) { world.role = r; world.moved = world.seq; },
    note(text: string) { world.db = { ...world.db, projects: world.db.projects.map((p, i) => (i ? p : { ...p, note: text })) }; world.trimmed = ++world.seq; },
    async hear(what: 'số' | 'tài khoản') { if (what === 'số') on!.version(world.seq); else on!.account('u1'); await rest(); },
    seen: () => { const s = store.useStore(); return [s.user?.role, s.db.projects.length, s.db.projects[0].note, s.online]; }, rest,
  };
}
test('quản lý bị hạ quyền rồi được trả lại, máy chỉ nghe được số thứ tự: lúc nào cũng thấy đúng phần của mình', async () => {
  const { world, since, role, hear, seen } = await boss(), all = world.db.projects.length, note = world.db.projects[0].note;
  role('nhanvien');
  world.seq++;
  await hear('số');
  assert.deepEqual(seen(), ['nhanvien', 2, note, true]);
  role('dieuphoi');
  await hear('tài khoản');
  assert.deepEqual(seen(), ['dieuphoi', all, note, true]);
  assert.deepEqual(since, [-1, 5, -1, -1]);
});
test('quản lý vắng lâu, quyền không đổi: nhận luôn cả bản vừa tải. Chưa hỏi được mình là ai thì giữ bản cũ, báo mất mạng, bỏ việc bị từ chối', async () => {
  const { world, since, note, hear, seen, store, rest } = await boss(), all = world.db.projects.length;
  note('nơi khác sửa');
  await hear('số');
  assert.deepEqual([seen(), since], [['dieuphoi', all, 'nơi khác sửa', true], [-1, 5]]);
  note('nơi khác sửa tiếp');
  Object.assign(world, { down: true, refuse: true });
  store.update(d => ({ ...d, projects: d.projects.map((p, i) => (i ? p : { ...p, note: 'mình sửa' })) }));
  await rest();
  assert.deepEqual([seen(), store.useStore().unsaved], [['dieuphoi', all, 'nơi khác sửa', false], 0]);
  world.down = false;
  await hear('số');
  assert.deepEqual(seen(), ['dieuphoi', all, 'nơi khác sửa tiếp', true]);
});

test('đổi quyền từ nhân viên lên quản lý lúc đang mở: tải lại từ đầu, bỏ lượt tải cũ và giữ hàng chờ', async () => {
  const seed = makeSeed('2026-12-28'), partialDb: Db = { ...seed, projects: seed.projects.slice(0, 2) };
  const [first] = partialDb.projects, sent: string[] = [], since: number[] = [];
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.doMock('react', async load => ({ ...(await load<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
  const who = { id: 'u1', name: 'A', username: 'a', role: 'nhanvien', person: 'kt1', mustChange: false };
  let on!: Listener, seq = 5, holdLoad: (() => void) | null = null, holdSave = true, releaseSave!: () => void;
  const saveGate = new Promise<void>(r => { releaseSave = r; });
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user: { ...who }, upgrade: false }),
    load: async (from: number, base: Db) => {
      since.push(from);
      if (from >= 0 && holdLoad === null) {
        await new Promise<void>(r => { holdLoad = r; });
        return { seq: 5, db: partialDb };
      }
      return { seq, db: from < 0 ? (who.role === 'nhanvien' ? partialDb : seed) : base };
    },
    surveys: async () => [],
    save: async (saved: unknown) => {
      if (holdSave) await saveGate;
      sent.push(JSON.stringify(saved));
      return { from: seq, seq: ++seq, saved };
    },
    listen: (l: Listener) => { on = l; return () => {}; },
    asleep: async () => false,
  } }));
  const store = await import('./store');
  await vi.waitFor(() => assert.ok(on));
  assert.equal(store.useStore().db.projects.length, 2);

  // Lượt tải cũ (bản một phần) đang dở khi đổi quyền
  on.version(6);
  await vi.waitFor(() => assert.ok(holdLoad));

  // Có thay đổi đang chờ gửi trong hàng chờ
  store.update(db => ({ ...db, projects: db.projects.map(p => (p.id === first.id ? { ...p, note: 'đang chờ' } : p)) }));
  assert.equal(store.useStore().unsaved, 1);

  // Quản trị đổi quyền lên quản lý
  who.role = 'dieuphoi';
  on.account('u1');
  await vi.waitFor(() => assert.equal(store.useStore().user?.role, 'dieuphoi'));
  assert.equal(since.at(-1), -1, 'phải gọi tải lại từ đầu');
  assert.equal(store.useStore().db.projects.length, seed.projects.length, 'phải thấy đủ mọi dự án');

  // Lượt tải cũ về muộn không được ghi đè bản đầy đủ
  holdLoad!();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(store.useStore().db.projects.length, seed.projects.length, 'bỏ lượt tải cũ về muộn');

  // Hàng chờ còn nguyên và được gửi lên
  holdSave = false;
  releaseSave();
  await vi.waitFor(() => assert.equal(sent.length, 1));
  assert.ok(sent[0].includes('đang chờ'));
  assert.equal(store.useStore().db.projects.find(p => p.id === first.id)?.note, 'đang chờ');
});

test('database vừa phục hồi từ bản sao lưu cũ hơn: máy đang mở theo đúng bản đó và vẫn lưu được', async () => {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.doMock('react', async load => ({ ...(await load<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
  const seed = makeSeed('2026-12-28'), id = seed.projects[0].id, asked: number[] = [];
  let db: Db = seed, seq = 5000, behind = 0, on: Listener | undefined, hold = false, late = () => {};
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user: { id: 'u1', name: 'A', username: 'a', role: 'dieuphoi', person: '', mustChange: false }, upgrade: false }),
    // Như pull(): số lớn hơn số mới nhất thì trả toàn bộ.
    load: async (from: number, base: Db) => { asked.push(from); const r = { seq: seq - behind, db: from < 0 || from > seq ? db : base }; if (hold) { hold = false; await new Promise<void>(done => { late = done; }); } return r; },
    save: async (saved: Change[]) => { db = apply(db, saved); seq++; return { from: seq - 1 - behind, seq, saved }; },
    surveys: async () => [],
    listen: (l: Listener) => { on = l; return () => {}; },
    asleep: async () => false,
  } }));
  const store = await import('./store'), rest = () => new Promise(r => setTimeout(r, 10)), note = () => store.useStore().db.projects.find(p => p.id === id)!.note;
  const edit = (text: string) => store.update(d => ({ ...d, projects: d.projects.map(p => (p.id === id ? { ...p, note: text } : p)) }));
  await vi.waitFor(() => assert.ok(on));
  await rest();
  behind = 1; // bản tải về đọc từ trước khi lần lưu này được ghi, nên phần vừa lưu còn được ghép thêm
  edit('trước khi phục hồi');
  await rest();
  assert.equal(note(), 'trước khi phục hồi');

  behind = 0;
  db = { ...seed, projects: seed.projects.slice(0, 5) };
  seq = 3000;
  hold = true; // lượt đầu kẹt trên đường về, lượt sau về trước
  on!.version(seq);
  await rest();
  on!.version(seq);
  await rest();
  assert.deepEqual([store.useStore().db.projects.length, note()], [5, seed.projects[0].note]);
  edit('sau khi phục hồi');
  await rest();
  late();
  await rest();
  assert.deepEqual([db.projects[0].note, note(), store.useStore().unsaved], ['sau khi phục hồi', 'sau khi phục hồi', 0], 'lượt đầu về muộn thì bỏ');
  const was = asked.length;
  on!.version(seq);
  await rest();
  assert.equal(asked.length, was, 'đã theo kịp thì thôi hỏi');
});

/** Mở bản web lúc có mạng, trên máy đã giữ `kept`. Trả về số thứ tự đã hỏi từ đó, số dự án đang hiện và bản được giữ lại sau khi mở. */
async function reopen(kept: unknown, { web = true, server = 9, down = false } = {}) {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('__WEB__', web);
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.doMock('react', async load => ({ ...(await load<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
  const saved: { full: number; seq: number }[] = [], asked: number[] = [], seed = makeSeed('2026-12-28');
  vi.doMock('./offline', () => ({ recall: async () => kept, remember: async (v: { full: number; seq: number }) => { saved.push(v); }, forget: async () => {} }));
  let on: Listener | undefined;
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => { if (down) throw new Error('mất mạng'); return { user: WHO, upgrade: false }; },
    load: async (from: number, base: Db) => { asked.push(from); return { seq: server, db: from < 0 || from > server ? seed : base }; },
    surveys: async () => [],
    listen: (l: Listener) => { on = l; return () => {}; },
    asleep: async () => false,
  } }));
  const store = await import('./store');
  if (down) { await vi.waitFor(() => assert.equal(store.useStore().phase, 'ready')); down = false; await store.connect(); }
  await vi.waitFor(() => assert.ok(on), { timeout: 3000 });
  vi.doUnmock('./offline');
  return { asked, shown: store.useStore().db.projects.length, all: seed.projects.length, last: saved.at(-1) };
}
const WHO = { id: 'u1', name: 'A', username: 'a', role: 'dieuphoi', person: '', mustChange: false };

test('bản web mở lúc có mạng: máy đã giữ bản của đúng người này thì chỉ tải phần mới', async () => {
  const seed = makeSeed('2026-12-28'), full = Date.now() - 3_600_000, kept = { user: WHO, seq: 7, db: { ...seed, projects: seed.projects.slice(0, 3) }, others: [], version: __VERSION__, full };
  const same = await reopen(kept);
  assert.deepEqual([same.asked, same.shown, same.last?.seq, same.last?.full], [[7], 3, 9, full], 'giờ tải đủ gần nhất giữ nguyên');
  for (const [why, other] of [
    ['tải đủ đã quá một ngày', { ...kept, full: Date.now() - 25 * 3_600_000 }],
    ['tải đủ lúc đồng hồ máy chạy nhanh', { ...kept, full: Date.now() + 25 * 3_600_000 }],
    ['phiên bản web khác', { ...kept, version: '0' }],
    ['quyền đã đổi', { ...kept, user: { ...WHO, role: 'nhanvien', person: 'kt1' } }],
    ['của người khác', { ...kept, user: { ...WHO, id: 'u2' } }],
    ['không có bản nào', null],
  ] as const) {
    vi.resetModules();
    const r = await reopen(other);
    assert.deepEqual([r.asked, r.shown], [[-1], r.all], why);
    assert.ok(Date.now() - r.last!.full < 60_000, why);
  }
  vi.resetModules();
  assert.deepEqual((await reopen(kept, { down: true })).asked, [7], 'mở lúc mất mạng rồi có mạng lại');
  vi.resetModules();
  const old = await reopen({ ...kept, version: '0' }, { down: true });
  assert.deepEqual([old.asked, old.shown], [[-1], old.all], 'mở lúc mất mạng bằng bản của phiên bản cũ, có mạng lại thì tải đủ');
  vi.resetModules();
  const back = await reopen(kept, { server: 5 });
  assert.deepEqual([back.asked, back.shown, back.last?.seq], [[7], back.all, 5], 'database vừa phục hồi từ bản cũ hơn');
  vi.resetModules();
  assert.deepEqual((await reopen(kept, { web: false })).asked, [-1], 'bản Windows không giữ dữ liệu trên máy');
  vi.resetModules();
  assert.deepEqual((await reopen(new Promise(() => {}))).asked, [-1], 'trình duyệt không trả lời thì không chờ mãi');
});

test('bản web mở từ bản giữ trên máy khi mất mạng rồi có mạng lại với quyền đã đổi: tải lại từ đầu và giữ hàng chờ', async () => {
  const seed = makeSeed('2026-12-28'), partialDb: Db = { ...seed, projects: seed.projects.slice(0, 2) };
  const duty = { id: 'd-off', person: 'kt1', date: '2026-12-28', shift: 'S' as const, kind: 'lam' as const, note: 'offline' };
  const key = 'quan-ly-du-an/cho-gui/u1';
  const disk = new Map([[key, JSON.stringify([[{ table: 'duties', id: duty.id, before: null, after: duty }]])]]);
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('__WEB__', true);
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => disk.set(k, v), removeItem: (k: string) => disk.delete(k) });
  vi.doMock('react', async load => ({ ...(await load<object>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
  vi.doMock('./offline', () => ({
    recall: async () => ({ user: { id: 'u1', name: 'A', username: 'a', role: 'nhanvien', person: 'kt1', mustChange: false }, seq: 5, db: partialDb, others: [], version: __VERSION__, full: Date.now() }),
    remember: async () => {},
    forget: async () => {},
  }));
  let online = false;
  const since: number[] = [], sent: string[] = [];
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => {
      if (!online) throw new Error('mất mạng');
      return { user: { id: 'u1', name: 'A', username: 'a', role: 'dieuphoi', person: 'kt1', mustChange: false }, upgrade: false };
    },
    load: async (from: number, base: Db) => { since.push(from); return { seq: 6, db: from < 0 ? seed : base }; },
    surveys: async () => [],
    save: async (saved: unknown) => { sent.push(JSON.stringify(saved)); return { from: 6, seq: 7, saved }; },
    listen: () => () => {},
    asleep: async () => false,
  } }));
  const store = await import('./store');
  await vi.waitFor(() => assert.equal(store.useStore().phase, 'ready'));
  assert.equal(store.useStore().online, false);
  assert.equal(store.useStore().db.projects.length, 2);
  assert.equal(store.useStore().unsaved, 1);

  online = true;
  await store.connect();
  assert.equal(since.at(-1), -1, 'phải gọi tải lại từ đầu sau khi quyền đổi');
  assert.equal(store.useStore().db.projects.length, seed.projects.length);
  await vi.waitFor(() => assert.equal(sent.length, 1));
  assert.ok(sent[0].includes('d-off'));
  vi.doUnmock('./offline');
});

test('hỏi được mình là ai mà tải dữ liệu cứ hỏng: thử lại thưa dần, tải được rồi mới về nhịp nhanh', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-28T02:00:00Z') });
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  let tries = 0, broken = true;
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user: { id: 'u1', name: 'A', username: 'a', role: 'dieuphoi', person: '' }, upgrade: false }),
    load: async (_: number, base: Db) => { tries++; if (broken) throw new Error('quá tải'); return { seq: 1, db: base }; },
    surveys: async () => [], listen: () => () => {}, asleep: async () => false,
  } }));
  const store = await import('./store');
  await vi.advanceTimersByTimeAsync(600_000);
  assert.ok(tries > 18 && tries < 26, `10 phút thử ${tries} lần`);
  broken = false;
  await vi.advanceTimersByTimeAsync(31_000);
  const done = tries;
  broken = true;
  await store.connect();
  await vi.advanceTimersByTimeAsync(3_100);
  assert.equal(tries, done + 2, 'hỏng lần mới thì thử lại sau 3 giây');
  vi.restoreAllMocks();
});

test('máy báo không có mạng lúc mở phần mềm: báo mất kết nối ngay, không chờ hỏi máy chủ. Có mạng lại thì nối được', async () => {
  const s = await shared();
  vi.stubGlobal('navigator', { onLine: false });
  s.hold(); // máy chủ không trả lời
  await s.store.enter();
  assert.equal(s.state().phase, 'unreachable');
  vi.stubGlobal('navigator', { onLine: true });
  s.hold()();
  await s.store.connect();
  assert.equal(s.state().phase, 'ready');
});

test('hoàn tác "Thêm người" mà nơi khác đã xếp người đó vào chuyến: không xoá, nói rõ vì sao, lần hoàn tác sau vẫn chạy', async () => {
  const s = await shared(), name = (n: string) => s.seen().people.some(p => p.id === n);
  const first = s.seed.people[0];
  s.store.update(db => ({ ...db, people: db.people.map(p => (p.id === first.id ? { ...p, short: 'Cũ' } : p)) }));
  s.store.update(db => ({ ...db, people: [...db.people, { ...first, id: 'moi', name: 'Lê Hữu Phúc' }] }));
  s.store.update(db => ({ ...db, trips: db.trips.map((t, i) => (i ? t : { ...t, people: [...t.people, { person: 'moi', role: '' }] })) }));
  // Chuyến do nơi khác sửa nên không nằm trong phần hoàn tác của máy này.
  s.state().history.pop();
  s.store.undo();
  assert.equal(name('moi'), true);
  assert.equal(s.state().notice, 'Không hoàn tác được: Lê Hữu Phúc đã có trong chuyến đi.');
  s.store.undo();
  assert.equal(s.seen().people.find(p => p.id === first.id)!.short, first.short);
});

test('hoàn tác "Thêm người" mà nơi khác đã giao người đó phụ trách dự án: không xoá, nói rõ vì sao', async () => {
  const s = await shared();
  for (const [id, given] of [['moi1', { tech: 'moi1' }], ['moi2', { sales: 'moi2' }], ['moi3', { units: [{ key: 'KT', n: 1, people: ['moi3'] }] }]] as const) {
    s.store.update(db => ({ ...db, people: [...db.people, { ...db.people[0], id, name: 'Lê Hữu Phúc' }] }));
    s.store.update(db => ({ ...db, projects: db.projects.map((p, i) => (i ? p : { ...p, ...structuredClone(given) as Partial<typeof p> })) }));
    s.state().history.pop(); // dự án do nơi khác sửa
    s.store.undo();
    assert.equal(s.seen().people.some(p => p.id === id), true, id);
    assert.equal(s.state().notice, 'Không hoàn tác được: Lê Hữu Phúc đã có trong dự án.', id);
  }
});

test('hoàn tác "Thêm người" chưa ai dùng thì xoá như trước', async () => {
  const s = await shared();
  s.store.update(db => ({ ...db, people: [...db.people, { ...db.people[0], id: 'moi' }] }));
  s.store.undo();
  assert.equal(s.seen().people.some(p => p.id === 'moi'), false);
});

test('đang dùng mà bị đăng xuất từ nơi khác thì màn hình Đăng nhập biết, tự đăng xuất thì không', async () => {
  const s = await shared();
  s.as(null);
  await s.store.connect();
  assert.deepEqual([s.state().phase, s.state().ended], ['login', true]);
  s.as('A');
  await s.store.enter();
  await s.store.logout();
  assert.deepEqual([s.state().phase, s.state().ended], ['login', false]);
});

test('bị đăng xuất từ nơi khác thì nhớ là ai tới khi có người khác đăng nhập, tự đăng xuất thì quên ngay', async () => {
  const s = await shared(), seen: (string | undefined)[] = [];
  s.as(null);
  await s.store.connect();
  await s.store.connect();
  assert.deepEqual([s.state().phase, s.state().user?.id, s.state().ended], ['login', 'A', true]);
  s.store.update(db => ({ ...db, people: [] }));
  await s.rest();
  assert.equal(s.sent.length, 0, 'chưa đăng nhập lại thì không gửi gì');
  s.as('B');
  const go = s.hold(), entering = s.store.enter();
  await s.rest();
  seen.push(s.state().user?.id);
  go();
  await entering;
  seen.push(s.state().user?.id);
  assert.deepEqual(seen, [undefined, 'B']);
  await s.store.logout();
  assert.equal(s.state().user, null);
});

test('mở phần mềm mà máy chủ không trả lời: báo mất kết nối sau 10 giây, không đứng mãi ở Đang mở', async () => {
  const s = await shared(), cloud = (await import('./cloud')).cloud, me = cloud.me;
  cloud.me = () => new Promise(() => {});
  vi.useFakeTimers();
  void s.store.enter();
  await vi.advanceTimersByTimeAsync(9000);
  assert.equal(s.state().phase, 'loading');
  await vi.advanceTimersByTimeAsync(1500);
  assert.equal(s.state().phase, 'unreachable');
  vi.useRealTimers();
  cloud.me = me;
  await s.store.connect();
  assert.equal(s.state().phase, 'ready');
});
