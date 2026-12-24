import { assert, test } from 'vitest';
import * as L from './logic';
import { migrate } from './migrate';
import { makeSeed } from './seed';
import type { Assignment, Db, Duty, Kind, Place, Project, Shift, Status } from './types';

const base = (assignments: Assignment[] = [], duties: Duty[] = []): Db => ({
  version: 2,
  people: [{ id: 'a', name: 'A', short: 'A', dept: 'KT', active: true }, { id: 'b', name: 'B', short: 'B', dept: 'KT', active: true }],
  projects: [], assignments, duties,
});
const work = (kind: Kind, project = '', person = 'a', date = '2026-05-02'): Assignment => ({ id: 'x', person, date, kind, project });
const duty = (place: Place, shift: Shift, person = 'a', date = '2026-05-02'): Duty => ({ id: 'y', place, shift, person, date });

const project = (over: Partial<Project> = {}): Project => ({
  id: 'p1', code: '', company: 'X', type: 'KTNL', status: 'auto', tech: '', sales: '', signed: '2026-05-01', deadline: '2026-07-01',
  milestones: L.defaultMilestones(), industry: '', toe: 0, address: '', contact: '', proposed: '', applied: '', note: '', shared: false, viewers: [], ...over,
});
const withDone = (...keys: string[]) => L.defaultMilestones().map(m => ({ ...m, done: keys.includes(m.key) ? '2026-05-05' : '' }));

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

test('giai đoạn tự suy ra từ mốc và lịch', () => {
  const at = (p: Project, ...a: Assignment[]) => L.stageOf({ ...base(a), projects: [p] }, p, '2026-05-10');
  const visit = (date: string) => work('hientruong', 'p1', 'a', date);
  assert.equal(at(project()), 'sap');
  assert.equal(at(project(), work('khaosat', 'p1', 'a', '2026-05-12')), 'sap');
  assert.equal(at(project(), work('khaosat', 'p1', 'a', '2026-05-08')), 'lam', 'khảo sát lấy từ lịch');
  assert.equal(at(project({ milestones: withDone('khaosat') }), visit('2026-05-09'), visit('2026-05-10')), 'lam');
  assert.equal(at(project({ milestones: withDone('khaosat') }), visit('2026-05-09')), 'viet');
  assert.equal(at(project({ milestones: withDone('khaosat', 'mem') })), 'viet');
  assert.equal(at(project({ milestones: withDone('mem', 'cung') })), 'xong');
  assert.equal(at(project({ status: 'tamdung' })), 'tamdung');
});

test('trạng thái mốc và mốc kế tiếp', () => {
  const p = project({ milestones: withDone('khaosat').map(m => ({ ...m, plan: { khaosat: '2026-05-04', mem: '2026-05-08', cung: '2026-05-20' }[m.key] ?? '' })) });
  const list = L.steps({ ...base(), projects: [p] }, p, '2026-05-10');
  assert.deepEqual(list.map(s => s.state), ['done', 'done', 'late', 'todo', 'todo']);
  assert.equal(L.nextStep(list)?.key, 'mem');
});

test('nâng cấp dữ liệu bản 1', () => {
  const { milestones: _, ...old } = project();
  const v1 = { ...base(), version: 1, projects: [{ ...old, status: 'baocao', fileDate: '2026-05-02', reportDate: '', printDate: '' }] };
  const db = migrate(v1) as Db;
  assert.deepEqual(db.projects.map(p => [p.shared, p.viewers]), db.projects.map(() => [false, []]));
  assert.equal(L.validate(db), '');
  assert.equal(db.projects[0].status, 'viet');
  assert.equal(db.projects[0].milestones.find(m => m.key === 'mem')?.done, '2026-05-02');
});

test('thời hạn', () => {
  const s = (deadline: string, status: Status = 'viet') => L.deadlineState(project({ deadline, status }), '2026-05-10');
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
    const stages = db.projects.map(p => L.stageOf(db, p, now));
    assert.ok(['sap', 'lam', 'viet', 'tamdung', 'xong'].every(s => stages.includes(s as (typeof stages)[number])));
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
