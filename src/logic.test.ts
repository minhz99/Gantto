import { assert, test } from 'vitest';
import * as L from './logic';
import { makeSeed } from './seed';
import type { Assignment, Db, Duty, Kind, Place, Shift, Status } from './types';

const base = (assignments: Assignment[] = [], duties: Duty[] = []): Db => ({
  version: 1,
  people: [{ id: 'a', name: 'A', short: 'A', dept: 'KT', active: true }, { id: 'b', name: 'B', short: 'B', dept: 'KT', active: true }],
  projects: [], assignments, duties,
});
const work = (kind: Kind, project = '', person = 'a', date = '2026-05-02'): Assignment => ({ id: 'x', person, date, kind, project });
const duty = (place: Place, shift: Shift, person = 'a', date = '2026-05-02'): Duty => ({ id: 'y', place, shift, person, date });

test('ngày tháng', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.monday('2026-12-27'), '2026-12-21');
  assert.equal(L.addMonths('2026-12', 1), '2027-01');
  assert.equal(L.monthDays('2028-02').length, 29);
  assert.deepEqual(L.saturdays('2026-05'), ['2026-05-02', '2026-05-09', '2026-05-16', '2026-05-23', '2026-05-30']);
});

test('trùng lịch', () => {
  const n = (...a: Assignment[]) => L.conflicts(base(a)).length;
  assert.equal(n(work('hientruong', 'p1'), work('hientruong', 'p2')), 1);
  assert.equal(n(work('hientruong', 'p1'), work('dichuyen', 'p1')), 0, 'cùng dự án thì không trùng');
  assert.equal(n(work('hientruong', 'p1'), work('baocao', 'p2')), 0, 'viết báo cáo làm kèm được');
  assert.equal(n(work('nghi'), work('baocao', 'p2')), 1);
  assert.equal(n(work('hientruong', 'p1'), work('hientruong', 'p2', 'b')), 0, 'khác người');
});

test('trực thứ 7 vướng lịch công tác', () => {
  const n = (a: Assignment[], ...d: Duty[]) => L.conflicts(base(a, d)).length;
  assert.equal(n([work('hientruong', 'p1')], duty('VP1', 'S')), 1);
  assert.equal(n([work('hientruong', 'p1')], duty('CT', 'S')), 0);
  assert.equal(n([work('nghi')], duty('CT', 'S')), 1);
  assert.equal(n([], duty('VP1', 'S'), duty('VP2', 'S')), 1);
  assert.equal(n([], duty('VP1', 'S'), duty('VP2', 'C')), 0);
});

test('chỉ báo trùng ở những ngày vừa thêm', () => {
  const db = base([work('hientruong', 'p1'), work('hientruong', 'p2'), work('hientruong', 'p1', 'b')]);
  assert.deepEqual(L.newConflicts(db, [work('hientruong', 'p2', 'b')]).map(c => c.person), ['b']);
});

test('công trực: công tác 1, văn phòng 0,5, cần nửa số thứ 7', () => {
  const [a, b] = L.dutyScore(base([], [duty('CT', 'S'), duty('CT', 'C'), duty('VP1', 'S'), duty('VP1', 'S', 'b')]), '2026-05');
  assert.deepEqual([a.score, a.need, a.ok], [2.5, 2.5, true]);
  assert.deepEqual([b.score, b.ok], [0.5, false]);
});

test('tải công việc theo tuần', () => {
  const db = base([
    work('hientruong', 'p1', 'a', '2026-05-04'), work('baocao', 'p2', 'a', '2026-05-04'),
    work('nghi', '', 'a', '2026-05-05'), work('trong', '', 'a', '2026-05-06'),
    work('hientruong', 'p1', 'a', '2026-05-09'), work('hientruong', 'p1', 'a', '2026-05-11'),
  ]);
  assert.deepEqual(L.weekLoad(db, 'a', '2026-05-04'), { used: 1, capacity: 4, free: 3, weekend: 1 });
  assert.deepEqual(L.weekLoad(db, 'b', '2026-05-04'), { used: 0, capacity: 5, free: 5, weekend: 0 });
});

test('thời hạn', () => {
  const s = (deadline: string, status: Status = 'baocao') => L.deadlineState({ deadline, status }, '2026-05-10');
  assert.equal(s('2026-05-09'), 'qua');
  assert.equal(s('2026-05-10'), 'sap');
  assert.equal(s('2026-05-24'), 'sap');
  assert.equal(s('2026-05-25'), '');
  assert.equal(s('2026-05-01', 'xong'), '');
});

test('dữ liệu mẫu hợp lệ và có đủ tình huống cảnh báo', () => {
  for (const now of ['2026-12-24', '2027-02-28', '2028-02-29']) {
    const db = makeSeed(now);
    assert.equal(L.validate(db), '');
    assert.equal(db.people.length, 20);
    assert.ok(L.openCount(db, 'kt1') > L.LIMIT);
    assert.deepEqual(L.conflicts(db).filter(c => c.reason === 'work').map(c => c.person), ['kt12']);
  }
});

test('từ chối bản sao lưu hỏng', () => {
  assert.ok(L.validate(null));
  assert.ok(L.validate({ people: [] }));
  const db = makeSeed('2026-12-24');
  db.assignments[0].person = 'khong-co';
  assert.ok(L.validate(db));
  const e = makeSeed('2026-12-24');
  e.projects[0].status = 'constructor' as Status;
  assert.ok(L.validate(e));
});
