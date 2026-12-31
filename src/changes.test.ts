import { assert, test } from 'vitest';
import { mayChange } from './access';
import { apply, blend, carry, chunks, ConflictError, diff, invert, merge, ordered, type Change, type Item } from './changes';
import { addProduct, removeProduct } from './logic';
import { makeSeed } from './seed';
import { settingsOf } from './settings';

const db = makeSeed('2026-12-24');
const edit = (over: object, i = 0) => ({ ...db, projects: db.projects.map((p, j) => (j === i ? { ...p, ...over } : p)) });

test('so sánh rồi ghép lại ra đúng bản mới, đảo lại ra bản cũ', () => {
  const next = { ...edit({ note: 'mới' }), assignments: db.assignments.slice(3), duties: [...db.duties, { ...db.duties[0], id: 'moi' }] };
  const changes = diff(db, next);
  assert.equal(changes.length, 5);
  assert.deepEqual(apply(db, changes), next);
  const byId = (x: { id: string }, y: { id: string }) => x.id.localeCompare(y.id);
  assert.deepEqual([...apply(next, invert(changes)).assignments].sort(byId), [...db.assignments].sort(byId));
  assert.deepEqual(diff(db, structuredClone(db)), []);
});

test('hai người sửa hai trường khác nhau thì giữ cả hai, cùng trường thì báo', () => {
  const mine = diff(db, edit({ note: 'của tôi' })), other = diff(db, edit({ address: 'của bạn' })), clash = diff(db, edit({ note: 'khác' }));
  const both = apply(apply(db, other), mine).projects[0];
  assert.deepEqual([both.note, both.address], ['của tôi', 'của bạn']);
  assert.throws(() => apply(apply(db, mine), clash), ConflictError);
  assert.deepEqual(apply(apply(db, mine), mine), apply(db, mine), 'gửi lại lần nữa không sao');
});

test('không xoá mục người khác vừa sửa, không sửa mục đã bị xoá', () => {
  const a: Item = { id: 'x', v: 1 }, b: Item = { id: 'x', v: 2 };
  assert.throws(() => merge(b, { table: 'people', id: 'x', before: a, after: null }), ConflictError);
  assert.throws(() => merge(null, { table: 'people', id: 'x', before: a, after: b }), ConflictError);
  assert.equal(merge(null, { table: 'people', id: 'x', before: a, after: null }), null);
});

test('nhân viên sửa được dự án mình phụ trách, trừ tên và người phụ trách', () => {
  const p = db.projects[0], as = (c: Change, person = p.tech) => mayChange({ role: 'nhanvien', person }, c, p as unknown as Item);
  const done = diff(db, edit({ milestones: p.milestones.map(m => ({ ...m, done: '2026-12-24' })) }))[0];
  const handed = diff(db, edit({ tech: 'kt9' }))[0];
  assert.isTrue(as(done));
  assert.isFalse(as(done, 'kt9'));
  assert.isFalse(as(done, ''));
  assert.isFalse(as(handed));
  assert.isFalse(as(diff(db, edit({ company: 'Tên khác' }))[0]), 'đổi tên');
  assert.isTrue(as(diff(db, edit({ helpers: ['kt9'] }))[0]), 'người hỗ trợ');
  assert.isFalse(as({ ...done, after: null }), 'xoá dự án');
  assert.isFalse(as(diff(db, edit({ deadline: '2027-09-09' }))[0]), 'thời hạn');
  assert.isFalse(as(diff(db, edit({ signed: '2025-09-09' }))[0]), 'ngày ký');
  assert.isFalse(as({ ...done, before: { ...done.before!, tech: 'kt9' } }), 'khai sai bản cũ không qua mặt được');
  assert.isFalse(as(diff(db, { ...db, assignments: [] })[0]));
  const work = (person: string) => ({ table: 'duties' as const, id: 'd', before: null, after: { id: 'd', person } });
  assert.isTrue(mayChange({ role: 'nhanvien', person: 'kt1' }, work('kt1'), null), 'tự chấm công');
  assert.isFalse(mayChange({ role: 'nhanvien', person: 'kt1' }, work('kt2'), null), 'chấm cho người khác');
  assert.isFalse(mayChange({ role: 'nhanvien', person: 'kt1' }, work('kt1'), { id: 'd', person: 'kt2' }), 'khai sai bản cũ');
  assert.isTrue(mayChange({ role: 'dieuphoi', person: '' }, handed, p as unknown as Item));
});

test('không được đánh dấu xong thì không tách, gộp được sản phẩm có mốc đã xong', () => {
  let n = 0;
  const id = () => `s${++n}`, s = { ...settingsOf(db), rules: { roles: [{ key: 'KT', n: 1, can: ['moc' as const] }] } };
  const open = { ...db.projects[0], deadline: '', copies: 0, products: [], milestones: [{ key: 'mem', name: 'Gửi BC', plan: '2026-12-01', done: '' }] }, closed = { ...open, milestones: [{ ...open.milestones[0], done: '2026-12-01' }] };
  const split = addProduct(open, id, s.steps), done = { ...split, milestones: split.milestones.map(m => ({ ...m, done: '2026-12-01' })) };
  for (const [was, next, ok] of [[open, split, true], [closed, addProduct(closed, id, s.steps), false], [split, removeProduct(split, 's2'), true], [done, removeProduct(done, 's2'), false], [done, addProduct(done, id, s.steps), true]] as const) {
    assert.equal(mayChange({ role: 'nhanvien', person: was.tech }, { table: 'projects', id: was.id, before: was as unknown as Item, after: next as unknown as Item }, was as unknown as Item, s), ok);
  }
});

test('chia thay đổi lớn: thêm và sửa theo thứ tự bảng, xoá theo thứ tự ngược lại, không mất mục nào', () => {
  const c = (table: Change['table'], id: string, gone = false): Change => ({ table, id, before: { id }, after: gone ? null : { id } } as Change);
  const list = [c('assignments', 'a1', true), c('people', 'n1'), c('projects', 'p1', true), c('assignments', 'a2'), c('people', 'n2', true), c('projects', 'p2')];
  assert.deepEqual(ordered(list).map(x => x.id), ['n1', 'p2', 'a2', 'a1', 'p1', 'n2']);
  const parts = chunks(list, 4);
  assert.deepEqual(parts.map(p => p.length), [4, 2]);
  assert.deepEqual(parts.flat(), ordered(list));
});

test('chia thay đổi lớn: đổi loại công thì dòng cũ của buổi đi ngay trước dòng mới', () => {
  const duty = (id: string, date: string) => ({ id, person: 'kt1', date, shift: 'S', place: 'VP' });
  const put = (id: string, date: string): Change => ({ table: 'duties', id, before: null, after: duty(id, date) }), drop = (id: string, date: string): Change => ({ table: 'duties', id, before: duty(id, date), after: null });
  assert.deepEqual(ordered([put('m1', '2026-12-01'), put('m2', '2026-12-02'), drop('c3', '2026-12-03'), drop('c2', '2026-12-02'), drop('c1', '2026-12-01')]).map(x => x.id), ['c1', 'm1', 'c2', 'm2', 'c3']);
});

test('biểu mẫu mở từ trước chỉ ghi phần mình sửa, phần người khác vừa sửa thì giữ', () => {
  const m = (key: string, plan: string, done = '') => ({ key, name: key, plan, done });
  const was = { id: 'p', note: 'cũ', contact: 'A', helpers: ['x'], milestones: [m('a', '2026-12-01'), m('b', '2026-12-05'), m('c', '2026-12-09')] };
  const now = { ...was, contact: 'B', helpers: ['x', 'y'], milestones: [m('a', '2026-12-01', '2026-12-01'), was.milestones[1], was.milestones[2], m('d', '')] };
  const next = { ...was, note: 'mới', helpers: ['x', 'z'], milestones: [was.milestones[0], m('b', '2026-12-06')] };
  assert.deepEqual(blend(now, was, next), { id: 'p', note: 'mới', contact: 'B', helpers: ['x', 'z', 'y'], milestones: [now.milestones[0], m('b', '2026-12-06'), m('d', '')] });
  assert.deepEqual(blend(now, was, was), now, 'không sửa gì thì không đổi gì');
  assert.throws(() => blend(now, was, { ...was, contact: 'C' }), ConflictError); // cùng một ô
  assert.throws(() => blend(now, was, { ...was, milestones: was.milestones.slice(1) }), ConflictError); // xoá mốc người khác vừa tích xong
  assert.throws(() => blend(now, was, { ...was, milestones: [m('a', '2026-12-02'), ...was.milestones.slice(1)] }), ConflictError); // cùng một mốc
  assert.throws(() => blend(undefined, was, next), ConflictError); // đã bị xoá
  assert.deepEqual(blend<{ key: string; from?: string; plan: string }>({ key: 'a', from: '1', plan: '2' }, { key: 'a', from: '1', plan: '2' }, { key: 'a', plan: '2' }), { key: 'a', plan: '2' });
});

test('đưa phần sửa dở sang bản mới: ghép từng mục, cùng sửa một chỗ thì theo bản mới và cho biết', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(key => ({ key, name: key })), was = { list: [a, b], deny: ['x'], rules: { near: 3, teams: [a] as unknown[] } };
  const mine = { list: [b, { ...a, name: 'A' }, c], deny: [], rules: { near: 3, teams: [a, c], late: 1 } };
  assert.deepEqual(carry(was, was, mine), { value: mine, clash: false });
  const theirs = { list: [a, { ...b, name: 'B' }, { key: 'd', name: 'd' }], deny: ['x', 'y'], rules: { near: 5, teams: [b] } };
  assert.deepEqual(carry<object>(theirs, was, mine), { value: { list: [{ ...b, name: 'B' }, { ...a, name: 'A' }, c, { key: 'd', name: 'd' }], deny: ['y'], rules: { near: 5, teams: [b, c], late: 1 } }, clash: false });
  // Mình không xếp lại thì giữ thứ tự của bản mới.
  assert.deepEqual(carry({ list: [b, a] }, { list: [a, b] }, { list: [{ ...a, name: 'A' }, b] }).value, { list: [b, { ...a, name: 'A' }] });
  const both = (now: object, next: object) => carry<object>({ list: [now], n: 2 }, { list: [a], n: 1 }, { list: [next], n: 1 });
  assert.deepEqual(both({ ...a, name: 'họ' }, { ...a, name: 'mình', short: 's' }), { value: { list: [{ ...a, name: 'họ', short: 's' }], n: 2 }, clash: true });
  assert.deepEqual(carry<object>({ list: [{ ...a, name: 'họ' }] }, { list: [a] }, { list: [] }), { value: { list: [{ ...a, name: 'họ' }] }, clash: true }, 'xoá mục người khác vừa sửa thì giữ mục đó');
  assert.deepEqual(carry<object>({ list: [] }, { list: [a] }, { list: [{ ...a, name: 'mình' }] }), { value: { list: [] }, clash: true }, 'sửa mục người khác vừa xoá');
});
