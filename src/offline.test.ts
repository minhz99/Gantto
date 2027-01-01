import { assert, beforeEach, test, vi } from 'vitest';
import { fakeIndexedDB } from '../sim/idb';
import { forget, keeper, recall, remember, type Disk } from './offline';
import { makeSeed } from './seed';

vi.hoisted(() => { (globalThis as { __CLOUD__?: unknown }).__CLOUD__ = { target: 'web', url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'thu', fixed: true }; });
const mem = new Map<string, string>(), OLD = 'quan-ly-du-an/ban-gan-nhat', TOKEN = 'sb-abcdefghijklmnopqrst-auth-token';
beforeEach(() => {
  mem.clear();
  const box = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  Object.assign(globalThis, { localStorage: box(mem), sessionStorage: box(new Map()) });
});
const user = { id: 'u1', username: 'a@b.vn', name: 'A', role: 'nhanvien' as const, person: 'kt1', mustChange: false }, db = makeSeed('2026-12-27');
const last = (seq: number) => ({ user, seq, db, others: [], version: '1.0.0', full: 1 });
/** Mỗi lượt đọc hay ghi mất một nhịp, như trên máy thật. */
function slow() {
  const d = { now: undefined as unknown, puts: 0, broken: false };
  const beat = async () => { await new Promise(r => setTimeout(r, 1)); if (d.broken) throw new Error('bị chặn'); };
  const disk: Disk = { get: async () => { await beat(); return d.now; }, put: async v => { await beat(); d.puts++; d.now = structuredClone(v); }, drop: async () => { await beat(); d.now = undefined; } };
  return { d, disk };
}

test('bản web nhớ lần tải gần nhất để mở lúc mất mạng, đăng xuất là xoá', async () => {
  const { d, disk } = slow(), k = keeper(disk);
  assert.isNull(await k.recall());
  await k.remember(last(42));
  assert.deepEqual(await k.recall(), last(42));
  d.now = { ...last(1), db: { ...db, duties: null } };
  assert.isNull(await k.recall(), 'bản hỏng thì không dùng');
  await k.remember(last(43));
  await k.forget();
  assert.isNull(await k.recall());
  assert.equal(mem.size, 0);
});

test('đăng xuất lúc đang ghi thì không để lại gì, đóng trang trước khi xoá xong cũng không đọc lại được', async () => {
  const { d, disk } = slow(), k = keeper(disk);
  await k.remember(last(1));
  const writing = k.remember(last(2)), gone = k.forget();
  assert.isNull(await keeper(disk).recall(), 'mở lại ngay khi chưa xoá xong');
  await Promise.all([writing, gone]);
  assert.isUndefined(d.now);
  // Người sau đăng nhập ngay trong lúc còn đang xoá.
  void k.remember(last(3)); void k.forget();
  await k.remember(last(4));
  assert.equal((await k.recall())?.seq, 4);
  assert.equal((await keeper(disk).recall())?.seq, 4, 'dấu đã xoá không ở lại');
});

test('hai thẻ: đăng xuất ở một thẻ thì thẻ kia chưa biết cũng không ghi lại dữ liệu', async () => {
  for (const blocked of [false, true]) for (const at of ['trước khi ghi', 'đang ghi'] as const) {
    mem.clear();
    const { d, disk } = slow();
    let who = 'u1';
    const signedIn = (id: string) => id === who, a = keeper(disk, signedIn), b = keeper(disk, signedIn);
    await b.remember(last(1));
    d.broken = blocked;
    const logout = () => { who = ''; return a.forget(); };
    if (at === 'đang ghi') { const writing = b.remember(last(2)); await Promise.all([logout(), writing]); } else { await logout(); await b.remember(last(2)); }
    d.broken = false;
    assert.isNull(await keeper(disk).recall(), `${at}, ${blocked ? 'IndexedDB bị chặn' : ''}`);
    assert.isFalse(mem.has(OLD));
    if (!blocked) assert.isUndefined(d.now);
    // Người khác đăng nhập ở thẻ kia, thẻ này vẫn còn giữ người cũ.
    who = 'u2';
    await a.remember({ ...last(3), user: { ...user, id: 'u2' } });
    await b.remember(last(4));
    assert.equal((await keeper(disk).recall())?.user.id, 'u2', at);
  }
});

test('ghi dồn dập thì chỉ ghi bản cuối', async () => {
  const { d, disk } = slow(), k = keeper(disk);
  await Promise.all([1, 2, 3, 4].map(n => k.remember(last(n))));
  assert.deepEqual([(d.now as { seq: number }).seq, d.puts], [4, 1]);
});

test('bản của phiên bản trước đọc được, lưu được vào chỗ mới mới xoá', async () => {
  const { d, disk } = slow(), k = keeper(disk);
  mem.set(OLD, JSON.stringify(last(7)));
  assert.equal((await k.recall())?.seq, 7);
  d.broken = true;
  await k.remember(last(8));
  assert.equal((await k.recall())?.seq, 8, 'chưa ghi được vào chỗ mới thì vẫn giữ ở chỗ cũ');
  d.broken = false;
  await k.remember(last(9));
  assert.deepEqual([mem.size, (await k.recall())?.seq], [0, 9]);
});

test('trình duyệt chặn IndexedDB thì giữ ở localStorage như trước, đăng xuất vẫn sạch', async () => {
  const { d, disk } = slow(), k = keeper(disk);
  await k.remember(last(1));
  d.broken = true;
  await k.remember(last(2));
  assert.equal((await keeper(disk).recall())?.seq, 2, 'bản dự phòng mới hơn bản còn trong IndexedDB');
  await k.forget();
  d.broken = false;
  assert.isNull(await keeper(disk).recall(), 'chưa xoá được bản cũ thì cũng không đọc lại');
  await k.remember(last(3));
  assert.deepEqual([(await k.recall())?.seq, mem.size], [3, 0]);
});

test('đường ghi thật qua IndexedDB', async () => {
  assert.isUndefined((globalThis as { indexedDB?: unknown }).indexedDB);
  await remember(last(1));
  assert.isFalse(mem.has(OLD), 'chưa đăng nhập thì không giữ gì');
  mem.set(TOKEN, JSON.stringify({ user: { id: 'u1' } }));
  await remember(last(1));
  assert.isTrue(mem.has(OLD), 'không có IndexedDB');
  (globalThis as { indexedDB?: unknown }).indexedDB = fakeIndexedDB();
  await remember(last(2));
  assert.deepEqual([[...mem.keys()], await recall()], [[TOKEN], last(2)]);
  await forget();
  assert.deepEqual([[...mem.keys()], await recall()], [[TOKEN], null]);
});

test('IndexedDB treo mãi: dữ liệu vẫn giữ ở chỗ dự phòng, đăng xuất vẫn xong và không đọc lại được', async () => {
  vi.useFakeTimers();
  try {
    const stuck = () => new Promise<never>(() => {}), k = keeper({ get: stuck, put: stuck, drop: stuck });
    const done = async <T>(p: Promise<T>) => { await vi.advanceTimersByTimeAsync(20_000); return Promise.race([p, Promise.reject(new Error('treo'))]); };
    await done(k.remember(last(1)));
    assert.equal((await done(k.recall()))?.seq, 1);
    await done(k.forget());
    assert.isNull(await done(k.recall()));
  } finally { vi.useRealTimers(); }
});
