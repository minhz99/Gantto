import { assert, test } from 'vitest';
import { mayChange } from './access';
import { apply, chunks, ConflictError, diff, invert, merge, ordered, type Change, type Item } from './changes';
import { makeSeed } from './seed';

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

test('chia thay đổi lớn: thêm và sửa theo thứ tự bảng, xoá theo thứ tự ngược lại, không mất mục nào', () => {
  const c = (table: Change['table'], id: string, gone = false): Change => ({ table, id, before: { id }, after: gone ? null : { id } } as Change);
  const list = [c('assignments', 'a1', true), c('people', 'n1'), c('projects', 'p1', true), c('assignments', 'a2'), c('people', 'n2', true), c('projects', 'p2')];
  assert.deepEqual(ordered(list).map(x => x.id), ['n1', 'p2', 'a2', 'a1', 'p1', 'n2']);
  const parts = chunks(list, 4);
  assert.deepEqual(parts.map(p => p.length), [4, 2]);
  assert.deepEqual(parts.flat(), ordered(list));
});
