import { assert, test } from 'vitest';
import { EARLIER } from './settings';
import * as A from './attendance';
import { conflicts, validate } from './logic';
import { makeSeed } from './seed';
import type { Db, Duty, Kind, Shift } from './types';

// 01/12/2026 là thứ 3, 05/12 là thứ 7.
const duty = (date: string, place: string, shift: Shift = 'S', person = 'a'): Duty => ({ id: date + place + shift + person, date, place, shift, person });
const base = (duties: Duty[] = [], work: [string, Kind][] = []): Db => ({
  version: 2, projects: [], trips: [], groups: [], customers: [], settings: [EARLIER], duties,
  people: [{ id: 'a', name: 'A', short: 'A', dept: 'KT', active: true }, { id: 'b', name: 'B', short: 'B', dept: 'KD', active: true }],
  assignments: work.map(([date, kind], i) => ({ id: 'w' + i, person: 'a', date, kind, project: '' })),
});
let n = 0;
const id = () => 'n' + ++n;

test('công ngày thường: văn phòng 1, công tác 1,1, nửa ngày một nửa, phép đếm riêng', () => {
  const t = A.totals(base([duty('2026-12-01', 'VP'), duty('2026-12-01', 'VP', 'C'), duty('2026-12-02', 'CT'), duty('2026-12-02', 'CT', 'C'),
    duty('2026-12-03', 'CT'), duty('2026-12-04', 'NP'), duty('2026-12-04', 'NP', 'C'), duty('2026-11-30', 'VP')]), '2026-12').get('a');
  assert.deepEqual(t, { person: 'a', score: 2.65, away: 1.5, leave: 1 });
});

test('loại đang chọn chỉ được đánh dấu khi mọi ô, mọi buổi đều đã ghi loại đó', () => {
  const db = base([duty('2026-12-01', 'VP'), duty('2026-12-01', 'VP', 'C'), duty('2026-12-02', 'VP'), duty('2026-12-02', 'CT', 'C')]);
  const one = [{ person: 'a', date: '2026-12-01' }], two = [...one, { person: 'a', date: '2026-12-02' }];
  assert.isTrue(A.allMarked(db, one, A.SHIFTS, 'VP'));
  assert.isFalse(A.allMarked(db, two, A.SHIFTS, 'VP'));
  assert.isTrue(A.allMarked(db, two, ['S'], 'VP'));
  assert.isFalse(A.allMarked(db, [{ person: 'b', date: '2026-12-01' }], ['S'], 'VP'));
});

test('thứ 7 tính theo mức riêng, ca nhập từ trước vẫn được cộng', () => {
  const db = base([duty('2026-12-05', 'CT'), duty('2026-12-05', 'VP1', 'C'), duty('2026-12-01', 'CT')]);
  assert.equal(A.totals(db, '2026-12').get('a')?.score, 2.05);
});

test('ghi đè đúng buổi, xoá được, thứ 7 như mọi ngày', () => {
  const sat = duty('2026-12-05', 'VP1');
  const cells = ['2026-12-01', '2026-12-05'].map(date => ({ person: 'a', date }));
  let db = A.setMarks(base([sat]), cells, ['S', 'C'], 'VP', id);
  assert.equal(db.duties.length, 4);
  assert.ok(db.duties.includes(sat), 'ca văn phòng cũ giữ nguyên khi chấm văn phòng');
  assert.equal(A.setMarks(db, cells, ['S', 'C'], 'VP', id).duties.length, 4, 'ghi lại không nhân đôi');
  db = A.setMarks(db, cells, ['C'], 'CT', id);
  assert.deepEqual(db.duties.filter(d => d.date === '2026-12-01').map(d => d.shift + d.place).sort(), ['CCT', 'SVP']);
  assert.deepEqual(A.setMarks(db, cells, ['S', 'C'], '', id).duties, []);
});

test('điền theo lịch: chỉ ngày trống, thứ 2 đến thứ 6, không quá hôm nay', () => {
  const db = A.fillFromSchedule(base([duty('2026-12-01', 'NP')], [['2026-12-02', 'hientruong'], ['2026-12-03', 'nghi'], ['2026-12-04', 'dihoc']]), '2026-12', '2026-12-07', id);
  const of = (p: string) => db.duties.filter(d => d.person === p && d.shift === 'S').sort((x, y) => x.date.localeCompare(y.date)).map(d => d.date.slice(8) + d.place);
  assert.deepEqual(of('a'), ['01NP', '02CT', '03NP', '04VP', '07VP']);
  assert.deepEqual(of('b'), ['01VP', '02VP', '03VP', '04VP', '07VP']);
  assert.equal(db.duties.filter(d => d.date === '2026-12-01' && d.person === 'a').length, 1);
  assert.equal(conflicts(db).length, 0);
  assert.equal(validate(db), '');
});

test('chấm công không khớp lịch thì báo, nửa ngày công tác thì không', () => {
  const count = (marks: Duty[], kind: Kind) => conflicts(base(marks, [['2026-12-01', kind]])).length;
  assert.equal(count([duty('2026-12-01', 'VP')], 'hientruong'), 1);
  assert.equal(count([duty('2026-12-01', 'VP'), duty('2026-12-01', 'CT', 'C')], 'hientruong'), 0);
  assert.equal(count([duty('2026-12-01', 'NP')], 'nghi'), 0);
  assert.equal(count([duty('2026-12-01', 'VP')], 'nghi'), 1);
  assert.equal(count([], 'nghi'), 0);
});

test('điền cả tháng dữ liệu mẫu không tạo thêm chỗ vướng', () => {
  const db = makeSeed('2026-12-24');
  assert.equal(conflicts(A.fillFromSchedule(db, '2026-12', '2026-12-24', id)).length, conflicts(db).length);
});

test('điện thoại gợi ý chấm theo lịch, đúng như nút điền ngày trống, và chỉ chấm hôm nay, hôm qua', () => {
  const db = base([], [['2026-12-02', 'hientruong'], ['2026-12-03', 'nghi']]);
  const filled = A.fillFromSchedule(db, '2026-12', '2026-12-04', () => Math.random().toString(36));
  for (const date of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
    assert.equal(A.suggest(db, { person: 'a', date }), filled.duties.find(d => d.person === 'a' && d.date === date)!.place, date);
  assert.deepEqual(A.phoneDays('2027-01-01'), ['2027-01-01', '2026-12-31']);
});
