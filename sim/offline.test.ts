// Mất mạng, máy chủ trả lời dở dang, phần mềm bị tắt ngang, đổi người trên cùng một máy.
import { afterAll, assert, beforeAll, beforeEach, test } from 'vitest';
import { addDays, monthDays, today } from '../src/logic';
import { audit, authors } from './audit';
import { GOOD, Player } from './player';
import { quote, sleep, until, USER_PASSWORD } from './stack';
import { World } from './world';

let world: World;
beforeAll(async () => { world = await World.start(); });
beforeEach(() => world.reset());
afterAll(() => world?.stop());

const project = async (id: string) => (await world.data()).projects.find(p => p.id === id);
const waiting = (p: { state: { unsaved: number } }) => p.state.unsaved;

test('máy chủ đã lưu nhưng câu trả lời không về: gửi lại mà không ghi hai lần', async () => {
  const a = await world.join('ql1'), mute = a.next('save', 'mute');
  a.app.update(d => ({ ...d, projects: d.projects.map(p => (p.id === 'p1' ? { ...p, note: 'một lần' } : p)), assignments: [...d.assignments, { id: 'moi', person: 'kt1', date: addDays(today(), 60), kind: 'hientruong', work: '', project: 'p1' }] }));
  await mute.hit;
  assert.deepInclude(await audit(world), { saved: 1, refused: 0 });
  assert.deepEqual([await authors(world, 'projects', 'p1'), await authors(world, 'assignments', 'moi')], [['ql1'], ['ql1']]);
  assert.isAbove(a.sent.length, 1, 'có gửi lại');
  assert.isEmpty(a.notices);
});

test('làm việc lúc mất mạng, đóng rồi mở lại phần mềm, có mạng thì gửi đủ, không đè người khác', async () => {
  const a = await world.join('ql1'), b = await world.join('ql2');
  a.net.down = true;
  for (let i = 1; i <= 20; i++) a.edit('projects', `p${i}`, { note: `mất mạng ${i}` });
  assert.isTrue(a.state.safe, 'đã nằm trên máy');
  for (let i = 1; i <= 20; i++) b.edit('projects', `p${i}`, { address: `có mạng ${i}` });
  b.edit('projects', 'p21', { note: 'của b' });
  await b.settled();
  await a.open();
  assert.equal(a.state.phase, 'unreachable');
  Object.assign(a.net, GOOD);
  assert.deepInclude(await audit(world), { saved: 41, refused: 0 });
  assert.deepInclude(await project('p7'), { note: 'mất mạng 7', address: 'có mạng 7' });
});

test.each(['lost', 'mute'] as const)('mất điện đúng lúc đang lưu (%s): mở lại thì có đủ, không ghi hai lần', async kind => {
  const a = await world.join('ql1'), cut = a.next('save', kind);
  a.edit('projects', 'p1', { note: 'trước khi mất điện' });
  a.edit('projects', 'p1', { address: 'cũng vậy' });
  await cut.hit;
  a.kill();
  await a.open();
  await audit(world);
  assert.deepInclude(await project('p1'), { note: 'trước khi mất điện', address: 'cũng vậy' });
  assert.lengthOf(await authors(world, 'projects', 'p1'), 2);
});

test('hai người dùng chung một máy: việc chưa gửi của người trước không gửi dưới tên người sau', async () => {
  const pc = await world.join('ql1');
  pc.next('save', 'lost');
  pc.net.down = true;
  pc.edit('projects', 'p2', { note: 'của ql1' });
  await pc.app.logout();
  pc.net.down = false;
  await pc.login('nv2@vi-du.test');
  assert.isUndefined(pc.find('projects', 'p2'), 'người sau không thấy dự án của người trước');
  pc.edit('projects', 'p8', { note: 'của nv2' });
  await pc.settled();
  assert.notEqual((await project('p2'))?.note, 'của ql1', 'chưa gửi khi chưa đăng nhập lại');
  await pc.app.logout();
  await pc.login('ql1@vi-du.test');
  await audit(world);
  assert.deepEqual([(await project('p2'))?.note, await authors(world, 'projects', 'p2'), await authors(world, 'projects', 'p8')], ['của ql1', ['ql1'], ['nv2']]);
});

test('phiên đăng nhập bị đóng từ xa: về màn hình đăng nhập, vào lại thì gửi tiếp', async () => {
  const boss = await world.join('quantri');
  boss.net.down = true;
  boss.edit('people', 'kt1', { short: 'Bảo mới' });
  await world.stack.exec(`delete from auth.sessions where user_id = ${quote(world.ids.quantri)}`);
  boss.net.down = false;
  await until('máy hỏi đăng nhập lại', () => { boss.nudge(); return boss.state.phase === 'login'; }, 20_000);
  await boss.login();
  await audit(world);
  assert.equal((await world.data()).people.find(p => p.id === 'kt1')?.short, 'Bảo mới');
});

test('nhân viên bị đăng xuất từ xa: về màn hình đăng nhập chứ không báo mất mạng, vào lại thì gửi tiếp', async () => {
  const staff = await world.join('nv1');
  staff.net.down = true;
  staff.edit('projects', 'p1', { note: 'sửa trước khi bị đăng xuất' });
  await world.stack.exec(`delete from auth.sessions where user_id = ${quote(world.ids.nv1)}`);
  staff.net.down = false;
  await until('máy hỏi đăng nhập lại', () => { staff.nudge(); return staff.state.phase === 'login'; }, 20_000);
  await staff.login();
  assert.deepInclude(await audit(world), { saved: 1, refused: 0 });
  // Đóng phần mềm lúc phiên còn, mở lại khi phiên đã bị đóng.
  await world.stack.exec(`delete from auth.sessions where user_id = ${quote(world.ids.nv1)}`);
  await staff.open();
  assert.equal(staff.state.phase, 'login');
});

test('quản trị mở ở máy thứ hai: bị chặn, chuyển sang thì máy trước bị đăng xuất, việc chưa gửi vẫn giữ', async () => {
  const office = await world.join('quantri', { name: 'máy văn phòng', mode: 'admin' }), home = new Player(world.stack, office.email, { name: 'máy ở nhà', mode: 'admin' });
  world.players.push(home);
  const enter = async (p: Player) => { await (await p.app.backend).login(p.email, USER_PASSWORD); await p.app.connect(); };
  await home.open();
  await enter(home);
  assert.deepEqual([home.state.phase, home.state.other], ['busy', 'Máy khác']);
  assert.lengthOf(home.db.people, 0, 'máy bị chặn không tải được gì');
  await office.open();
  assert.equal(office.state.phase, 'ready', 'máy đang dùng mở lại vẫn vào thẳng');
  // Nhập lại mật khẩu mở một phiên phụ, vẫn là máy này.
  await (await office.app.backend).setBackupKey({ pub: 'p'.repeat(90), wrapped: 'w'.repeat(200) }, USER_PASSWORD);
  office.net.down = true;
  office.edit('people', 'kt1', { short: 'Bảo mới' });
  await (await home.app.backend).takeSeat();
  await home.app.connect();
  assert.equal(home.state.phase, 'ready');
  office.net.down = false;
  await until('máy trước về màn hình đăng nhập', () => { office.nudge(); return office.state.phase === 'login'; }, 20_000);
  assert.deepEqual([office.state.other, waiting(office)], ['Máy khác', 1]);
  await enter(office);
  assert.equal(office.state.phase, 'busy');
  await (await home.app.backend).logout();
  await office.app.connect();
  assert.equal(office.state.phase, 'ready', 'máy kia đăng xuất thì vào thẳng');
  await office.settled();
  assert.equal((await world.data()).people.find(p => p.id === 'kt1')?.short, 'Bảo mới');
  await world.stack.exec('delete from private.backup_key where true;');
});

test('phiên bị đóng từ xa mà máy chưa biết, sửa tiếp: giữ thay đổi, hỏi đăng nhập, vào lại thì gửi', async () => {
  const boss = await world.join('quantri');
  await world.stack.exec(`delete from auth.sessions where user_id = ${quote(world.ids.quantri)}`);
  boss.edit('people', 'kt1', { short: 'Bảo mới' });
  await until('máy hỏi đăng nhập lại', () => boss.state.phase === 'login', 20_000);
  await boss.login();
  assert.deepInclude(await audit(world), { saved: 1, refused: 0 });
  assert.equal((await world.data()).people.find(p => p.id === 'kt1')?.short, 'Bảo mới');
});

test.each([['', false], [' (trình duyệt chặn IndexedDB)', true]])('điện thoại chấm công lúc mất mạng, đóng rồi mở lại vẫn thấy, có mạng thì gửi%s', async (_, blocked) => {
  const pc = await world.join('nv1'), day = today();
  await world.stack.exec(`delete from public.duties where person = 'kt1' and date >= ${quote(addDays(day, -1))} and date <= ${quote(day)}`);
  const phone = await world.phone(pc, { blocked });
  phone.net.down = true;
  phone.app.update(d => phone.app.setMarks(d, [{ person: 'kt1', date: day }, { person: 'kt1', date: addDays(day, -1) }], ['S', 'C'], 'CT', () => phone.app.newId('d')));
  phone.app.update(d => phone.app.setMarks(d, [{ person: 'kt1', date: addDays(day, -3) }], ['S'], 'VP2', () => phone.app.newId('d')));
  assert.lengthOf(phone.notices, 1, 'ngày cũ thì báo ngay');
  await phone.open();
  assert.deepEqual([phone.state.phase, waiting(phone), phone.db.duties.filter(d => d.person === 'kt1' && d.place === 'CT' && d.date >= addDays(day, -1) && d.date <= day).length], ['ready', 1, 4]);
  phone.net.down = false;
  assert.deepInclude(await audit(world), { saved: 1, refused: 0 });
});

test('thay đổi rất lớn, mạng đứt giữa chừng: cuối cùng đủ và không trùng', async () => {
  const a = await world.join('ql1'), month = addDays(today(), 60).slice(0, 7);
  const cells = [0, 1].flatMap(k => monthDays(addDays(`${month}-15`, k * 30).slice(0, 7))).flatMap(date => a.db.people.map(p => ({ person: p.id, date })));
  Object.assign(a.net, { lost: 0.2, mute: 0.2 });
  a.app.update(d => a.app.setMarks(d, cells, ['S', 'C'], 'VP1', () => a.app.newId('d')));
  // Đổi loại công của cả hai tháng khi lần đầu chưa gửi xong.
  a.app.update(d => a.app.setMarks(d, cells, ['S', 'C'], 'CT', () => a.app.newId('d')));
  await sleep(1500);
  Object.assign(a.net, GOOD);
  await audit(world);
  const days = new Set(cells.map(c => c.date)), rows = (await world.data()).duties.filter(d => days.has(d.date));
  assert.deepEqual([rows.length, rows.every(d => d.place === 'CT')], [cells.length * 2, true]);
  assert.isAtMost(Math.max(...a.sent), 500);
});

test('database báo đầy: giữ thay đổi, báo rõ, tự gửi khi có chỗ', async () => {
  const a = await world.join('ql1');
  a.next('save', 'full');
  const again = a.next('save', 'hold'); // giữ lần tự gửi lại, vì đồng hồ của bộ thử chạy nhanh nên nó có thể xong trước khi kịp xem hàng chờ
  a.edit('projects', 'p1', { note: 'lúc database đầy' });
  await until('báo database đầy', () => a.notices.some(n => /gần đầy/.test(n)), 10_000);
  assert.deepEqual([waiting(a), a.find('projects', 'p1')?.note], [1, 'lúc database đầy']);
  again.release();
  assert.deepInclude(await audit(world), { saved: 1, refused: 0 });
});

test('database khởi động lại lúc đang dùng: không mất thay đổi nào', async () => {
  const a = await world.join('ql1'), b = await world.join('nv1'), down = world.stack.restart();
  for (let i = 0; i < 20; i++) { a.edit('projects', `p${i + 1}`, { note: `a${i}` }); b.edit('projects', 'p1', { contact: `b${i}` }); await sleep(100); }
  await down;
  assert.deepInclude(await audit(world), { saved: 40, refused: 0 });
});

test('người khác giữ database quá tám giây: không mất, không báo sai', async () => {
  const a = await world.join('ql1'), slow = world.stack.busy(9);
  await sleep(300);
  a.edit('projects', 'p1', { note: 'phải chờ' });
  a.edit('projects', 'p1', { address: 'phải chờ' });
  await slow;
  assert.deepInclude(await audit(world), { saved: 2, refused: 0 });
  assert.isEmpty(a.notices);
});
