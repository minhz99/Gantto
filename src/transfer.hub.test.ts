// Phần chạy trên máy lưu hồ sơ và ngăn chờ gửi, với đường truyền và ổ đĩa giả trong bộ nhớ.
import { assert, test, vi } from 'vitest';
import type { Disk } from './disk';
import type * as Peer from './peer';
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
  const m = memory(), list: Doc[] = [], done: string[] = [];
  const api = {
    docs: async () => ({ hub: { name: 'x', on: false, device: 'd' }, list }), hubCalls: async () => calls.splice(0), answerCall: async () => {},
    fileDone: async (_: string, id: string, path: string) => { done.push(path); list.push({ id, path, ready: true } as Doc); }, offerFile: async () => 'moi', dropFile: async () => {}, ...over,
  } as unknown as DocsApi;
  const t = transfers({ api, disk: m.disk, places: { outbox: 'cho', downloads: 'tai' }, memory: { get: () => null, set() {}, all: () => [] }, hub: () => ({ device: 'd', dir: 'kho' }) });
  return { ...m, t, list, done };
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
