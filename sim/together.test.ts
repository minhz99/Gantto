// Nhiều người cùng làm một lúc trên cùng dữ liệu.
import { afterAll, assert, beforeAll, beforeEach, test } from 'vitest';
import { addDays, today } from '../src/logic';
import { audit, authors } from './audit';
import type { Player } from './player';
import { quote, until } from './stack';
import { World } from './world';

let world: World;
beforeAll(async () => { world = await World.start(); });
beforeEach(() => world.reset());
afterAll(() => world?.stop());

/** Cả hai cùng bấm Lưu khi chưa ai thấy thay đổi của ai. */
async function atOnce(...acts: [Player, () => void][]) {
  const held = acts.map(([p, act]) => { const h = p.next('save', 'hold'); act(); return h; });
  let ready = 0;
  for (const h of held) void h.hit.then(() => ready++);
  await until('mọi máy đang gửi', () => ready === held.length, 10_000);
  held.forEach(h => h.release());
}
const project = async (id: string) => (await world.data()).projects.find(p => p.id === id);

test('hai người sửa hai ô khác nhau của một dự án: giữ cả hai', async () => {
  const a = await world.join('ql1'), b = await world.join('ql2'), c = await world.join('nv1');
  await atOnce([a, () => a.edit('projects', 'p1', { note: 'của ql1' })], [b, () => b.edit('projects', 'p1', { address: 'của ql2' })], [c, () => c.edit('projects', 'p1', { contact: 'của nv1' })]);
  assert.deepInclude(await audit(world), { saved: 3, refused: 0 });
  assert.deepInclude(await project('p1'), { note: 'của ql1', address: 'của ql2', contact: 'của nv1' });
  assert.sameMembers(await authors(world, 'projects', 'p1'), ['ql1', 'ql2', 'nv1'], 'lịch sử ghi đúng người');
});

test('hai người sửa cùng một ô: một người được, người kia được báo, ai cũng thấy cùng một kết quả', async () => {
  const a = await world.join('ql1'), b = await world.join('ql2');
  await atOnce([a, () => a.edit('projects', 'p1', { note: 'A' })], [b, () => b.edit('projects', 'p1', { note: 'B' })]);
  assert.deepInclude(await audit(world), { saved: 1, refused: 1 });
  assert.equal(a.notices.length + b.notices.length, 1);
  assert.equal((a.notices.length ? b : a).find('projects', 'p1')?.note, a.notices.length ? 'B' : 'A');
});

test('một người xoá dự án, người kia đang xếp lịch cho dự án đó', async () => {
  const a = await world.join('ql1'), b = await world.join('ql2'), day = addDays(today(), 40);
  await atOnce(
    [a, () => a.app.update(d => ({ ...d, projects: d.projects.filter(p => p.id !== 'p2'), assignments: d.assignments.filter(x => x.project !== 'p2'), trips: d.trips.filter(t => t.project !== 'p2') }))],
    [b, () => b.app.update(d => ({ ...d, assignments: [...d.assignments, { id: 'moi', person: 'kt1', date: day, kind: 'hientruong', work: '', project: 'p2' }] }))],
  );
  assert.deepInclude(await audit(world), { saved: 1, refused: 1 });
  const db = await world.data();
  assert.equal(db.projects.some(p => p.id === 'p2'), db.assignments.some(x => x.id === 'moi'), 'còn dự án thì còn lịch, mất dự án thì không có lịch');
  assert.equal(db.projects.some(p => p.id === 'p2'), db.assignments.some(x => x.project === 'p2'), 'không xoá nửa chừng');
});

test('lịch vừa thêm bị từ chối, xoá đi rồi hoàn tác: lịch có trên máy chủ, đối chiếu không báo nhầm', async () => {
  const a = await world.join('ql1'), b = await world.join('ql2'), day = addDays(today(), 40), h = b.next('save', 'hold');
  b.app.update(d => ({ ...d, assignments: [...d.assignments, ...['p1', 'p2'].map(project => ({ id: `moi-${project}`, person: 'kt1', date: day, kind: 'hientruong' as const, work: '', project }))] }));
  await h.hit;
  b.app.update(d => ({ ...d, assignments: d.assignments.filter(x => x.id !== 'moi-p1') }));
  a.app.update(d => ({ ...d, projects: d.projects.filter(p => p.id !== 'p2'), assignments: d.assignments.filter(x => x.project !== 'p2'), trips: d.trips.filter(t => t.project !== 'p2') }));
  await a.settled();
  h.release();
  await b.settled();
  b.app.undo();
  await audit(world);
  assert.equal(b.notices.length, 1);
  assert.isTrue((await world.data()).assignments.some(x => x.id === 'moi-p1'));
});

test('máy sau gửi muộn: đối chiếu chờ mọi máy cùng thấy bản cuối', async () => {
  const a = await world.join('quantri'), b = await world.join('ql1'), h = b.next('save', 'hold');
  b.edit('projects', 'p2', { address: 'gửi muộn' });
  await h.hit;
  const late = a.settled.bind(a);
  let first = true;
  a.settled = async () => { await late(); if (first) { first = false; h.release(); } }; // máy đầu đã xong thì thay đổi của máy sau mới tới máy chủ
  await audit(world);
  assert.equal(a.find('projects', 'p2')?.address, 'gửi muộn');
});

test('quản lý, máy tính và điện thoại của nhân viên cùng chấm một buổi: chỉ một dòng', async () => {
  const boss = await world.join('ql1'), pc = await world.join('nv1'), phone = await world.phone(pc), cell = [{ person: 'kt1', date: today() }];
  const punch = (p: Player, mark: string): [Player, () => void] => [p, () => p.app.update(d => p.app.setMarks(d, cell, ['S'], mark, () => p.app.newId('d')))];
  await world.stack.exec(`delete from public.duties where person = 'kt1' and date = ${quote(today())}`);
  for (const p of [boss, pc, phone]) await p.settled();
  await atOnce(punch(boss, 'VP1'), punch(pc, 'CT'), punch(phone, 'VP2'));
  assert.deepInclude(await audit(world), { saved: 1, refused: 2 });
  // Hai máy cùng đổi loại công của buổi đang có, máy thứ ba xoá.
  const now = async () => (await world.data()).duties.filter(d => d.person === 'kt1' && d.date === today()).map(d => d.place), [mark] = await now(), [x, y] = ['VP1', 'CT', 'VP2'].filter(m => m !== mark);
  await atOnce(punch(boss, x), punch(phone, y), punch(pc, ''));
  await audit(world);
  assert.isAtMost((await now()).length, 1);
});

test('bị bỏ khỏi dự án trong lúc đang sửa: không lưu được, có báo, và thôi thấy dự án', async () => {
  const boss = await world.join('ql1'), staff = await world.join('nv1'), h = staff.next('save', 'hold');
  staff.edit('projects', 'p1', { note: 'sửa khi còn quyền' });
  await h.hit;
  boss.app.update(d => ({ ...d, projects: d.projects.map(p => (p.id === 'p1' ? { ...boss.app.setLead(p, 'tech', 'kt5'), helpers: [], viewers: [], shared: false } : p)), assignments: d.assignments.filter(a => !(a.project === 'p1' && a.person === 'kt1')), trips: d.trips.filter(t => t.project !== 'p1') }));
  await boss.settled();
  h.release();
  assert.deepInclude(await audit(world), { saved: 1, refused: 1 });
  assert.isUndefined(staff.find('projects', 'p1'));
  assert.notEqual((await project('p1'))?.note, 'sửa khi còn quyền');
});

test('hoàn tác chỉ trả lại phần mình đã sửa', async () => {
  const a = await world.join('ql1'), b = await world.join('ql2'), before = a.find('projects', 'p1')!.note;
  a.edit('projects', 'p1', { note: 'nhầm' });
  await a.settled();
  await b.settled();
  b.edit('projects', 'p1', { address: 'địa chỉ mới' });
  await b.settled();
  a.app.undo(); // máy A có thể chưa thấy địa chỉ mới
  await audit(world);
  assert.deepInclude(await project('p1'), { note: before, address: 'địa chỉ mới' });
});

test('tài khoản bị khoá khi còn thay đổi chưa gửi: không ghi được gì, không còn đọc được gì', async () => {
  const staff = await world.join('nv2');
  staff.net.down = true;
  staff.edit('projects', 'p8', { note: 'sau khi bị khoá' });
  await world.stack.exec(`update public.accounts set active = false where id = ${quote(world.ids.nv2)}`);
  staff.net.down = false;
  staff.nudge();
  await until('máy về màn hình đăng nhập', () => staff.state.phase === 'login');
  assert.notEqual((await project('p8'))?.note, 'sau khi bị khoá');
  assert.isEmpty(await authors(world, 'projects', 'p8'));
});

test('bảy máy, mỗi máy sửa ba mươi lần cùng lúc vào cùng vài dự án: đủ từng thay đổi', async () => {
  const names = ['ql1', 'ql2', 'ql1', 'ql2', 'ql1', 'ql2', 'ql1'] as const, all: Player[] = [];
  for (const [i, who] of names.entries()) all.push(await world.join(who, { name: `${who} máy ${i}` }));
  for (let n = 0; n < 30; n++) all.forEach((p, i) => p.edit('projects', `p${1 + (n % 4)}`, { [(['note', 'address', 'contact', 'phone', 'industry', 'auditBy', 'type'] as const)[i]]: `${i}-${n}` }));
  const { saved, lost } = await audit(world);
  assert.deepEqual([saved, lost], [210, []]);
});
