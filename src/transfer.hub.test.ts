// Phần chạy trên máy lưu hồ sơ và ngăn chờ gửi, với đường truyền và ổ đĩa giả trong bộ nhớ.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assert, test, vi } from 'vitest';
import type { Disk } from './disk';
import type * as Peer from './peer';
import { disk as real } from './testdisk';
import { transfers, type Call, type Doc, type DocsApi } from './transfer';

/** Đường truyền đã đóng, và những lượt tải bị cắt ngang hay gửi xong. */
const { shut, cut, sent } = vi.hoisted(() => ({ shut: [] as string[], cut: [] as string[], sent: [] as string[] }));
vi.mock('./peer', async load => ({
  ...(await load<typeof Peer>()),
  pickUp: async (offer: string, reply: (a: string) => Promise<void>) => { await reply('ok'); return { offer, send() {}, next: async () => '{}', close() { shut.push(offer); } }; },
  sendFile: async (pipe: { offer: string }) => { await new Promise(r => setTimeout(r, 40)); (shut.includes(pipe.offer) ? cut : sent).push(pipe.offer); },
  takeFile: async (_: unknown, disk: Disk, part: string) => { await disk.append(part, new TextEncoder().encode(part)); return 1; },
}));

function memory() {
  const files = new Map<string, Uint8Array>(), slow = () => new Promise<void>(r => setTimeout(r, 1));
  const disk: Disk = {
    sep: '/', mkdir: async () => {}, list: async p => [...files.keys()].filter(f => f.startsWith(`${p}/`)).map(f => ({ name: f.slice(p.length + 1), dir: false })),
    async open(p) { const d = files.get(p)!; return { size: d.length, read: async (at, n) => { await slow(); return d.slice(at, at + n); }, close: async () => {} }; },
    async stat(p) { await slow(); const d = files.get(p); return d ? { size: d.length, at: new Date() } : null; },
    async append(p, d) { files.set(p, new Uint8Array([...files.get(p) ?? [], ...d])); }, async patch() {},
    async copy(a, b) { files.set(b, files.get(a)!); },
    async rename(a, b) { await slow(); files.set(b, files.get(a)!); files.delete(a); }, // đè lên file cũ, như Windows
    async remove(p) { files.delete(p); },
  };
  return { files, disk };
}
const call = (file: string): Call => ({ id: `c-${file}`, op: 'gui', offer: 'x', file, name: 'Báo cáo.zip', size: 1, path: '', here: false, project: 'p', company: 'A' });
function start(calls: Call[], over: Partial<DocsApi> = {}) {
  const m = memory(), list: Doc[] = [], done: string[] = [], warned: string[] = [];
  const api = {
    docs: async () => ({ hub: { name: 'x', on: false, device: 'd' }, list }), hubCalls: async () => calls.splice(0), answerCall: async () => {},
    fileDone: async (_: string, id: string, path: string) => { done.push(path); list.push({ id, path, ready: true } as Doc); }, offerFile: async () => 'moi', dropFile: async () => {}, ...over,
  } as unknown as DocsApi;
  const t = transfers({ api, disk: m.disk, places: { outbox: 'cho', downloads: 'tai' }, memory: { get: () => null, set() {}, all: () => [] }, hub: () => ({ device: 'd', dir: 'kho' }), warn: x => { warned.push(x); } });
  return { ...m, t, list, done, warned };
}

test('hai người nộp file trùng tên cùng lúc thì giữ cả hai', async () => {
  const s = start([call('1'), call('2')]);
  await vi.waitFor(() => assert.lengthOf(s.done, 2));
  s.t.stop();
  assert.sameMembers(s.done, ['kho/A/Báo cáo.zip', 'kho/A/Báo cáo (2).zip']);
  assert.sameMembers(s.done.map(p => new TextDecoder().decode(s.files.get(p))), ['kho/Đang nhận/1.part', 'kho/Đang nhận/2.part']);
});

test('hai người cùng tải một hồ sơ: không ai cắt ngang ai', async () => {
  const down = (who: string): Call => ({ ...call('1'), id: who, op: 'tai', offer: who, path: 'kho/a.zip', here: true });
  const calls = [down('lan')], s = start(calls);
  s.files.set('kho/a.zip', new Uint8Array(3));
  await vi.waitFor(() => assert.isTrue(s.t.busy()), { interval: 1 });
  await new Promise(r => setTimeout(r, 15));
  calls.push(down('minh'));
  await s.t.look();
  await vi.waitFor(() => assert.lengthOf([...cut, ...sent], 2));
  s.t.stop();
  assert.deepEqual([cut, sent], [[], ['lan', 'minh']]);
});

test('database đã ghi nhận nhưng câu trả lời bị rớt: file vẫn nằm đúng chỗ', async () => {
  const s = start([call('1')], { fileDone: async (_, id, path) => { s.list.push({ id, path, ready: true } as Doc); s.done.push(path); throw new Error('rớt mạng'); } });
  await vi.waitFor(() => assert.lengthOf(s.done, 1));
  await new Promise(r => setTimeout(r, 30));
  s.t.stop();
  assert.deepEqual([...s.files.keys()], ['kho/A/Báo cáo.zip']);
  assert.equal(s.t.get().hubError, '');
});

test('huỷ lúc đang nén: dừng ngay, không nộp, không để lại file thừa', async () => {
  let offered = 0;
  const s = start([], { offerFile: async () => { offered++; return 'moi'; } });
  for (let i = 0; i < 40; i++) s.files.set(`nguon/${i}.jpg`, new Uint8Array(1000));
  const work = s.t.submit('p', 'A', 'nguon', true);
  await vi.waitFor(() => assert.isAbove(s.t.get().live['moi-1']?.done ?? 0, 0), { interval: 1 });
  await s.t.cancel(s.t.get().jobs[0]);
  await work;
  s.t.stop();
  assert.deepEqual([offered, s.t.get().jobs, [...s.files.keys()].filter(f => !f.startsWith('nguon/'))], [0, [], []]);
});

test('huỷ lúc đang chờ database nhận file: không gửi, gỡ khỏi danh sách, không để lại file thừa', async () => {
  for (const down of [false, true]) {
    let give = (_: string) => {};
    const gone: string[] = [], s = start([], { offerFile: () => new Promise<string>(r => { give = r; }), dropFile: async id => { gone.push(id); if (down) throw new Error('rớt mạng'); } });
    s.files.set('goc.pdf', new Uint8Array(3));
    let asked = false;
    const work = s.t.submit('p', 'A', 'goc.pdf', false).finally(() => { asked = true; });
    await vi.waitFor(() => assert.lengthOf([...s.files.keys()], 2));
    await new Promise(r => setTimeout(r, 10));
    assert.isFalse(asked, 'database chưa trả lời');
    await s.t.cancel(s.t.get().jobs[0]);
    give('f1');
    await work;
    s.t.stop();
    assert.deepEqual([gone, s.t.get().jobs, [...s.files.keys()]], [['f1'], [], ['goc.pdf']], down ? 'gỡ không được thì cũng không gửi' : '');
  }
});

test('mất mạng lúc ghi tên file: việc vẫn nằm trong danh sách kèm lý do, thử lại thì không chép lại', async () => {
  let down = true, copies = 0;
  const s = start([], { offerFile: async () => { if (down) throw new Error('Không kết nối được Supabase.'); return 'f1'; } }), copy = s.disk.copy;
  s.disk.copy = async (a, b) => { copies++; await copy(a, b); };
  s.files.set('goc.pdf', new Uint8Array(3));
  await s.t.submit('p', 'A', 'goc.pdf', false);
  const [job] = s.t.get().jobs;
  assert.deepEqual([job.name, s.t.get().live[job.id].state, s.t.get().live[job.id].error], ['goc.pdf', 'loi', 'Không kết nối được Supabase.']);
  assert.deepEqual([s.warned.length, s.warned[0].includes('goc.pdf'), s.t.busy()], [1, true, true]);
  s.t.now(job);
  await vi.waitFor(() => assert.lengthOf(s.warned, 2));
  down = false;
  s.t.now(job);
  await vi.waitFor(() => assert.equal(s.t.get().jobs[0].id, 'f1'));
  s.t.stop();
  assert.deepEqual([s.t.get().jobs.length, copies, s.files.has(job.local)], [1, 1, true]);
});

test('thư mục có file đang bị khoá: nói rõ file nào, thử lại ra gói đúng như nén một lần, huỷ thì sạch', async () => {
  let locked = true;
  const s = start([], { offerFile: async () => 'f1' }), open = s.disk.open;
  s.disk.open = async p => { if (locked && p.endsWith('/b.docx')) throw 'The process cannot access the file because it is being used by another process. (os error 32)'; return open(p); };
  for (const n of ['a.jpg', 'b.docx']) s.files.set(`nguon/${n}`, new Uint8Array(1000));
  const left = () => [...s.files.keys()].filter(f => !f.startsWith('nguon/'));
  await s.t.submit('p', 'A', 'nguon', true);
  await s.t.submit('p', 'A', 'nguon', true);
  const [first, second] = s.t.get().jobs;
  assert.deepEqual([s.t.get().live[first.id].error, left()], ['nguon/b.docx: File đang mở trong phần mềm khác.', []]);
  await s.t.cancel(second);
  assert.deepEqual(s.t.get().jobs.map(j => j.id), [first.id]);
  locked = false;
  s.t.now(first);
  await vi.waitFor(() => assert.equal(s.t.get().jobs[0].id, 'f1'));
  const again = s.files.get(first.local)!.length;
  s.t.stop();
  const fresh = start([], { offerFile: async () => 'f1' });
  for (const n of ['a.jpg', 'b.docx']) fresh.files.set(`nguon/${n}`, new Uint8Array(1000));
  await fresh.t.submit('p', 'A', 'nguon', true);
  fresh.t.stop();
  assert.equal(again, fresh.files.get(fresh.t.get().jobs[0].local)!.length);
});

test('gắn hồ sơ có sẵn mà database không nhận: hiện thành một dòng, thử lại được, không gắn hai lần', async () => {
  let down = true;
  const linked: string[] = [], s = start([], { linkFile: async (_d, _p, name) => { if (down) throw new Error('rớt mạng'); linked.push(name); } });
  s.files.set('goc.pdf', new Uint8Array(3));
  await s.t.attach('p', 'A', 'goc.pdf', false);
  const [job] = s.t.get().jobs;
  assert.deepEqual([job.name, s.t.get().live[job.id].error], ['goc.pdf', 'rớt mạng']);
  down = false;
  s.t.now(job);
  await vi.waitFor(() => assert.lengthOf(s.t.get().jobs, 0));
  s.t.stop();
  assert.deepEqual([linked, s.files.has('goc.pdf')], [['goc.pdf'], true]);
});

test('database đã ghi tên file nhưng câu trả lời bị rớt: thử lại thì dùng đúng dòng đó, không thêm dòng thứ hai', async () => {
  // Dòng cùng tên đã có từ trước là của lần nộp khác, không được nhận nhầm.
  const before = { id: 'cu', project: 'p', kind: 'nop', name: 'goc.pdf', size: 3, ready: false, mine: true, path: '' } as Doc;
  for (const reached of [true, false]) {
    let tries = 0;
    const s = start([], { offerFile: async (project, name, size) => {
      const id = `f${++tries}`;
      if (reached || tries > 1) s.list.push({ ...before, id, project, name, size });
      if (tries === 1) throw new Error('rớt mạng');
      return id;
    } });
    s.list.push(before);
    await s.t.refresh();
    s.files.set('goc.pdf', new Uint8Array(3));
    await s.t.submit('p', 'A', 'goc.pdf', false);
    s.t.now(s.t.get().jobs[0]);
    await vi.waitFor(() => assert.equal(s.t.get().jobs[0].id, reached ? 'f1' : 'f2'));
    s.t.stop();
    assert.deepEqual(s.list.map(d => d.id), ['cu', reached ? 'f1' : 'f2']);
  }
});

test('hai file giống hệt nhau cùng rớt câu trả lời: mỗi việc nhận một dòng', async () => {
  let down = true, n = 0;
  const s = start([], { offerFile: async (project, name, size) => { const id = `f${++n}`; s.list.push({ id, project, kind: 'nop', name, size, ready: false, mine: true, path: '' } as Doc); if (down) throw new Error('rớt mạng'); return id; } });
  await s.t.refresh();
  s.files.set('goc.pdf', new Uint8Array(3));
  await s.t.submit('p', 'A', 'goc.pdf', false);
  await s.t.submit('p', 'A', 'goc.pdf', false);
  down = false;
  for (const j of s.t.get().jobs) s.t.now(j);
  await vi.waitFor(() => assert.sameMembers(s.t.get().jobs.map(j => j.id), ['f1', 'f2']));
  s.t.stop();
  assert.lengthOf(s.list, 2);
});

test('gắn hồ sơ có sẵn mà câu trả lời bị rớt: thử lại không gắn lần thứ hai', async () => {
  let tries = 0;
  const s = start([], { linkFile: async (_d, project, name, size, path) => { s.list.push({ id: `c${++tries}`, project, kind: 'cu', name, size, ready: true, mine: true, path } as Doc); if (tries === 1) throw new Error('rớt mạng'); } });
  await s.t.refresh();
  s.files.set('goc.pdf', new Uint8Array(3));
  await s.t.attach('p', 'A', 'goc.pdf', false);
  s.t.now(s.t.get().jobs[0]);
  await vi.waitFor(() => assert.lengthOf(s.t.get().jobs, 0));
  s.t.stop();
  assert.lengthOf(s.list, 1);
});

test('mở phần mềm chỉ dọn file nén dở, không đụng file chờ gửi của tài khoản khác trên cùng máy', async () => {
  const files = new Set(['cho/cua-A.gui', 'cho/cua-B.gui', 'cho/nen-do.gui']);
  const disk = { sep: '/', list: async () => [...files].map(f => ({ name: f.slice(4), dir: false })), remove: async (p: string) => { files.delete(p); } } as unknown as Disk;
  const api = { docs: async () => ({ hub: null, list: [] }) } as unknown as DocsApi;
  const job = (local: string) => JSON.stringify([{ id: local, op: 'gui', project: 'p', company: 'A', name: 'x', size: 3, local, saved: '' }]);
  const b = job('cho/cua-B.gui');
  const t = transfers({ api, disk, places: { outbox: 'cho', downloads: 'tai' }, memory: { get: () => b, set() {}, all: () => [job('cho/cua-A.gui'), b, 'hỏng'] }, hub: () => null });
  await vi.waitFor(() => assert.isFalse(files.has('cho/nen-do.gui')));
  t.stop();
  assert.sameMembers([...files], ['cho/cua-A.gui', 'cho/cua-B.gui']);
});

/** Máy của một người chỉ xem danh sách hồ sơ, database trả lời sau `ms`. */
function viewer(ms: number) {
  const list: Doc[] = [], seen = { asked: 0, now: 0, most: 0 };
  const api = { docs: async () => {
    seen.asked++; seen.most = Math.max(seen.most, ++seen.now);
    const hub = { name: 'x', on: true, device: 'd' }, had = [...list];
    await new Promise(r => setTimeout(r, ms));
    seen.now--;
    return { hub, list: had };
  } } as unknown as DocsApi;
  const t = transfers({ api, disk: memory().disk, places: { outbox: 'cho', downloads: 'tai' }, memory: { get: () => null, set() {}, all: () => [] }, hub: () => null });
  return { t, list, seen };
}

test('danh sách hồ sơ: database nhanh thì hỏi mỗi phút, chậm thì hỏi thưa ra', async () => {
  vi.useFakeTimers();
  try {
    const fast = viewer(50), slow = viewer(1450), stuck = viewer(8000);
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    for (const x of [fast, slow, stuck]) x.t.stop();
    assert.approximately(fast.seen.asked, 30, 1);
    assert.isAtMost(slow.seen.asked, 7);
    assert.isAtLeast(stuck.seen.asked, 5, 'chậm mấy cũng không quá năm phút một lần');
    const { asked } = slow.seen;
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    assert.equal(slow.seen.asked, asked, 'dừng rồi thì thôi hỏi');
  } finally { vi.useRealTimers(); }
});

test('danh sách hồ sơ: được báo dồn dập thì mỗi lúc một lượt hỏi, và vẫn thấy file cuối', async () => {
  vi.useFakeTimers();
  try {
    const s = viewer(1450);
    await vi.advanceTimersByTimeAsync(2000);
    // Một người nộp 20 file: mỗi file báo hai lần.
    for (let i = 0; i < 40; i++) { if (i % 2) s.list.push({ id: `f${i}` } as Doc); s.t.heard('ho-so'); await vi.advanceTimersByTimeAsync(100); }
    await vi.advanceTimersByTimeAsync(5000);
    s.t.stop();
    assert.equal(s.seen.most, 1);
    assert.isAtMost(s.seen.asked, 6);
    assert.lengthOf(s.t.get().docs!.list, 20);
  } finally { vi.useRealTimers(); }
});

test('danh sách hồ sơ: một lượt hỏi bị treo thì lượt sau vẫn hỏi', async () => {
  vi.useFakeTimers();
  try {
    let asked = 0;
    const api = { docs: () => (asked++ ? Promise.resolve({ hub: null, list: [{ id: 'f' } as Doc] }) : new Promise(() => {})) } as unknown as DocsApi;
    const t = transfers({ api, disk: memory().disk, places: { outbox: 'cho', downloads: 'tai' }, memory: { get: () => null, set() {}, all: () => [] }, hub: () => null });
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    t.stop();
    assert.lengthOf(t.get().docs?.list ?? [], 1);
  } finally { vi.useRealTimers(); }
});

test('danh sách hồ sơ: câu trả lời cũ về muộn không đè danh sách mới hơn', async () => {
  vi.useFakeTimers();
  try {
    const answer: ((ids: string[]) => void)[] = [];
    const api = { docs: () => new Promise(r => { answer.push(ids => r({ hub: null, list: ids.map(id => ({ id }) as Doc) })); }) } as unknown as DocsApi;
    const t = transfers({ api, disk: memory().disk, places: { outbox: 'cho', downloads: 'tai' }, memory: { get: () => null, set() {}, all: () => [] }, hub: () => null }), shown = () => t.get().docs?.list.map(x => x.id);
    await vi.advanceTimersByTimeAsync(100);
    void t.refresh();
    t.heard('ho-so');
    answer[0]([]);
    await vi.advanceTimersByTimeAsync(100);
    answer[2](['moi']);
    await vi.advanceTimersByTimeAsync(100);
    assert.deepEqual(shown(), ['moi']);
    answer[1]([]);
    await vi.advanceTimersByTimeAsync(100);
    assert.deepEqual(shown(), ['moi']);
    t.stop();
  } finally { vi.useRealTimers(); }
});

test('dọn file nhận dở: chỉ xoá file quá 30 ngày mà danh sách không còn nhắc tới, không đụng file khác', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kho-')), day = 86_400_000, id = (n: number) => `${n}0000000-0000-4000-8000-000000000000`;
  const put = (name: string, days: number) => { const f = path.join(dir, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'); fs.utimesSync(f, new Date(), new Date(Date.now() - days * day)); };
  const left = () => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(dir, path.join(e.parentPath, e.name))).sort();
  const fill = () => {
    put(`Đang nhận/${id(1)}.part`, 31); // đã huỷ từ lâu
    put(`Đang nhận/${id(2)}.part`, 29); // đã huỷ, chưa đủ lâu
    put(`Đang nhận/${id(3)}.part`, 400); // người gửi chưa mở máy lại, còn trong danh sách
    put('Đang nhận/bản vẽ.part', 400); // không phải do Gantto đặt tên
    put(`Đang nhận/${id(4)}.zip`, 400);
    put(`Đang nhận/${id(5)}.part/trong.txt`, 400); // thư mục
    put(`A/${id(6)}.part`, 400); // ngoài thư mục đang nhận
  };
  const list = [{ id: id(3), ready: false }] as Doc[], hub = { name: 'x', on: true, device: 'd' };
  let asked = 0;
  const open = (over: Partial<DocsApi> = {}) => {
    const api = { docs: async () => { asked++; return { hub, list }; }, hubCalls: async () => [], ...over } as unknown as DocsApi;
    return transfers({ api, disk: real, places: { outbox: path.join(dir, 'cho'), downloads: path.join(dir, 'tai') }, memory: { get: () => null, set() {}, all: () => [] }, hub: () => ({ device: 'd', dir }) });
  };
  const settled = () => new Promise(r => setTimeout(r, 60));
  try {
    fill();
    const all = left();
    // Không chắc chắn thì không xoá: máy này không còn là máy lưu, danh sách không phải của quản trị, hoặc không hỏi được.
    for (const over of [{ hubCalls: async () => null }, { docs: async () => ({ hub: { ...hub, device: '' }, list: [] }) }, { docs: async () => ({ hub: null, list: [] }) }, { docs: async () => { throw new Error('rớt mạng'); } }] as Partial<DocsApi>[]) {
      const t = open(over);
      await settled();
      t.stop();
      assert.deepEqual(left(), all);
    }
    vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] });
    const t = open(), kept = all.filter(f => !f.includes(id(1)));
    await vi.waitFor(() => assert.deepEqual(left(), kept));
    // Mỗi ngày một lần, không phải mỗi lượt hỏi 15 giây.
    put(`Đang nhận/${id(1)}.part`, 31);
    const before = asked;
    await t.look();
    await settled();
    assert.deepEqual([left(), asked], [all, before]);
    vi.setSystemTime(Date.now() + day + 1000); // file thứ hai nay cũng đủ 30 ngày
    await t.look();
    await vi.waitFor(() => assert.deepEqual(left(), kept.filter(f => !f.includes(id(2)))));
    t.stop();
  } finally { vi.useRealTimers(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('tin ho-so khi không mở danh sách, không có việc chờ và không phải máy lưu: không tải ngay; vừa mở lại thì tải ngay', async () => {
  vi.useFakeTimers();
  try {
    let open = false, asked = 0;
    const list: Doc[] = [];
    const api = { docs: async () => { asked++; return { hub: { name: 'x', on: true, device: 'd' }, list: [...list] }; } } as unknown as DocsApi;
    const t = transfers({ api, disk: memory().disk, places: { outbox: 'cho', downloads: 'tai' }, memory: { get: () => null, set() {}, all: () => [] }, hub: () => null, watching: () => open });
    await vi.advanceTimersByTimeAsync(100);
    assert.equal(asked, 1, 'lượt hỏi lúc mở phần mềm');
    for (let i = 0; i < 40; i++) { if (i % 2) list.push({ id: `f${i}` } as Doc); t.heard('ho-so'); await vi.advanceTimersByTimeAsync(100); }
    assert.equal(asked, 1, 'chưa mở danh sách thì không tải lại ngay');

    // Mở lại chỗ hiện danh sách khi danh sách đang cũ -> tải ngay.
    open = true;
    t.watch();
    await vi.advanceTimersByTimeAsync(100);
    assert.equal(asked, 2);
    assert.lengthOf(t.get().docs!.list, 20);

    // Đóng rồi mở lại khi không có thay đổi mới -> không tải thừa.
    open = false;
    await vi.advanceTimersByTimeAsync(100);
    open = true;
    t.watch();
    await vi.advanceTimersByTimeAsync(100);
    assert.equal(asked, 2);

    // Đang mở danh sách mà nghe 'ho-so' -> tải ngay.
    list.push({ id: 'f-moi' } as Doc);
    t.heard('ho-so');
    await vi.advanceTimersByTimeAsync(100);
    assert.equal(asked, 3);
    assert.lengthOf(t.get().docs!.list, 21);
    t.stop();
  } finally { vi.useRealTimers(); }
});

test('để máy đó không ai xem hồ sơ: thôi hỏi mỗi phút, mở ra thì tải ngay, có việc chờ thì vẫn hỏi', async () => {
  vi.useFakeTimers();
  try {
    let open = false, asked = 0, raw: string | null = null;
    const list: Doc[] = [];
    const make = () => transfers({
      api: { docs: async () => { asked++; return { hub: { name: 'x', on: false, device: 'd' }, list: [...list] }; } } as unknown as DocsApi,
      disk: memory().disk, places: { outbox: 'cho', downloads: 'tai' }, memory: { get: () => raw, set() {}, all: () => [] }, hub: () => null, watching: () => open,
    });
    const t = make();
    await vi.advanceTimersByTimeAsync(8 * 60 * 60_000);
    assert.equal(asked, 1, 'chỉ lượt hỏi lúc mở phần mềm');
    // Kênh báo bị đứt nên không nghe được tin nào, mở ra vẫn phải thấy file mới.
    list.push({ id: 'f1' } as Doc);
    open = true;
    t.watch();
    await vi.advanceTimersByTimeAsync(100);
    assert.deepEqual([asked, t.get().docs!.list.length], [2, 1]);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    assert.approximately(asked, 12, 1, 'đang xem thì vẫn mỗi phút một lượt');
    open = false;
    const closed = asked;
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    assert.equal(asked, closed);
    t.stop();
    // File đang chờ máy lưu hồ sơ bật lại.
    asked = 0;
    raw = JSON.stringify([{ id: 'f1', op: 'gui', project: 'p', company: 'A', name: 'a.pdf', size: 1, local: 'cho/a.gui', saved: '' }]);
    const busy = make();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    busy.stop();
    assert.approximately(asked, 10, 1);
  } finally { vi.useRealTimers(); }
});

test('tin ho-so khi không mở danh sách nhưng có việc đang chờ hoặc là máy lưu hồ sơ: vẫn tải ngay', async () => {
  vi.useFakeTimers();
  try {
    // Máy có việc gửi đang chờ (tin 'ho-so' báo máy lưu vừa bật lại).
    let askedJob = 0;
    const job = JSON.stringify([{ id: 'f1', op: 'gui', project: 'p', company: 'A', name: 'a.pdf', size: 1, local: 'cho/a.gui', saved: '' }]);
    const tJob = transfers({
      api: { docs: async () => { askedJob++; return { hub: { name: 'x', on: false, device: 'd' }, list: [] }; } } as unknown as DocsApi,
      disk: memory().disk, places: { outbox: 'cho', downloads: 'tai' },
      memory: { get: () => job, set() {}, all: () => [] },
      hub: () => null, watching: () => false,
    });
    await vi.advanceTimersByTimeAsync(100);
    assert.equal(askedJob, 1);
    tJob.heard('ho-so');
    await vi.advanceTimersByTimeAsync(100);
    assert.equal(askedJob, 2, 'có việc đang chờ thì phải hỏi ngay');
    tJob.stop();

    // Máy lưu hồ sơ: vẫn tải ngay khi nghe 'ho-so' và vẫn nhận cuộc gọi ngay khi nghe 'goi'.
    let askedHub = 0, callsHub = 0;
    const tHub = transfers({
      api: {
        docs: async () => { askedHub++; return { hub: { name: 'x', on: true, device: 'd' }, list: [] }; },
        hubCalls: async () => { callsHub++; return []; },
      } as unknown as DocsApi,
      disk: memory().disk, places: { outbox: 'cho', downloads: 'tai' },
      memory: { get: () => null, set() {}, all: () => [] },
      hub: () => ({ device: 'd', dir: 'kho' }), watching: () => false,
    });
    await vi.advanceTimersByTimeAsync(100);
    assert.deepEqual([askedHub, callsHub], [1, 1]);
    tHub.heard('ho-so');
    await vi.advanceTimersByTimeAsync(100);
    assert.equal(askedHub, 2, 'máy lưu hồ sơ vẫn hỏi ngay khi nghe ho-so');
    tHub.heard('goi');
    await vi.advanceTimersByTimeAsync(100);
    assert.equal(callsHub, 2, 'máy lưu hồ sơ vẫn nhận cuộc gọi ngay khi nghe goi');
    tHub.stop();
  } finally { vi.useRealTimers(); }
});
