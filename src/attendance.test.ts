import { assert, test } from 'vitest';
import { BLANK, EARLIER } from './settings';
import * as A from './attendance';
import { conflicts, validate } from './logic';
import { makeSeed } from './seed';
import type { AutoDuty, Db, Duty, Kind, Rules, Shift } from './types';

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

test('điền theo lịch: không điền những ngày trước khi người đó được thêm vào Nhân sự, như tự chấm và bảng Theo nơi', () => {
  const born = `n${Date.parse('2026-12-03T03:00:00Z').toString(36)}abcdefghij`, db = base([], [['2026-12-04', 'hientruong']]);
  db.people.push({ ...db.people[0], id: born, name: 'Mới' });
  const of = (d: Db, p: string) => d.duties.filter(x => x.person === p && x.shift === 'S').map(x => x.date.slice(8)).sort();
  const filled = A.fillFromSchedule(db, '2026-12', '2026-12-07', id);
  assert.deepEqual([of(filled, born), of(filled, 'a')], [['03', '04', '07'], ['01', '02', '03', '04', '07']], 'người khác không đổi');
  assert.deepEqual(of(A.fillFromSchedule(db, '2026-11', '2026-12-07', id), born), [], 'cả tháng trước đó');
  assert.deepEqual([...A.byPlace(filled, filled.people, ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07'], '2026-12-07').missing], [], 'bảng Theo nơi không còn báo ai chưa chấm');
  // Người quản lý vẫn chấm tay được những ngày đó, và được báo là còn ngày chưa điền.
  assert.deepEqual([A.tooEarly(db, '2026-12', '2026-12-07'), A.tooEarly(filled, '2026-12', '2026-12-07'), A.tooEarly(db, '2027-01', '2027-01-05')], [[born], [born], []]);
  const early = ['2026-12-01', '2026-12-02'].map(date => ({ person: born, date }));
  assert.deepEqual(A.tooEarly(A.setMarks(filled, early, A.SHIFTS, 'VP', id), '2026-12', '2026-12-07'), []);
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

// ---------- Tự chấm công ----------
const auto = (rule: Partial<AutoDuty>, duties: Duty[] = [], work: [string, Kind][] = [], rules: Rules = {}): Db => ({ ...base(duties, work), settings: [{ ...EARLIER, rules: { ...rules, auto: { from: '2026-12-01', ...rule } } }] });
const boss = { me: '', all: true, opened: false }, self = { me: 'a', all: false, opened: true };
const got = (db: Db, person = 'a') => db.duties.filter(d => d.person === person && d.shift === 'S').sort((x, y) => x.date.localeCompare(y.date)).map(d => d.date.slice(8) + d.place);

test('chưa bật thì không tự chấm gì', () => {
  const db = base();
  assert.equal(A.autoFill(db, { ...boss, now: '2026-12-04' }), db);
  const off = auto({ plan: { thuong: 'VP' } }, [], [], { tabsOff: ['cham-cong'] });
  assert.equal(A.autoFill(off, { ...boss, now: '2026-12-04' }), off, 'không dùng thẻ Chấm công');
});

test('tự chấm theo lịch: mỗi trường hợp một loại, từ ngày bật tới hôm nay, giữ ngày đã chấm', () => {
  const known = [duty('2026-11-27', 'VP'), duty('2026-11-27', 'VP', 'S', 'b'), duty('2026-12-02', 'NP', 'C')];
  const db = auto({ plan: { thuong: 'VP', di: 'CT', dile: '*' } }, known, [['2026-12-03', 'hientruong'], ['2026-12-04', 'nghi'], ['2026-12-05', 'hientruong']]);
  const out = A.autoFill(db, { ...boss, now: '2026-12-07' });
  assert.deepEqual(got(out), ['27VP', '01VP', '03CT', '04NP', '05CT', '07VP'].sort((x, y) => (x[0] === '2' ? -1 : y[0] === '2' ? 1 : x.localeCompare(y))));
  assert.deepEqual(got(out, 'b'), ['27VP', '01VP', '02VP', '03VP', '04VP', '07VP']);
  assert.equal(out.duties.filter(d => d.person === 'a' && d.date === '2026-12-02').length, 1, 'ngày đã chấm một buổi thì giữ nguyên');
  assert.equal(A.autoFill(out, { ...boss, now: '2026-12-07' }), out, 'chạy lại không thêm gì');
  assert.equal(validate(out), '');
  assert.deepEqual(got(A.autoFill(auto({ plan: { di: 'CT' } }, known, [['2026-12-03', 'hientruong']]), { ...boss, now: '2026-12-04' })), ['27VP', '03CT'], 'ngày thường để trống');
});

test('khi mở máy: chỉ người đó, chỉ hôm nay, theo lịch thì đợi hết ngày', () => {
  const known = [duty('2026-12-01', 'VP'), duty('2026-12-01', 'VP', 'S', 'b')], db = auto({ plan: { thuong: 'NP' }, open: { thuong: 'VP' } }, known);
  assert.deepEqual(got(A.autoFill(db, { ...self, now: '2026-12-02' })), ['01VP', '02VP']);
  assert.deepEqual(got(A.autoFill(db, { ...self, opened: false, now: '2026-12-02' })), ['01VP'], 'chưa mở máy thì chưa ghi');
  assert.deepEqual(got(A.autoFill(db, { ...boss, now: '2026-12-03' })), ['01VP', '02NP'], 'hết ngày mà chưa mở máy thì theo lịch');
  assert.deepEqual(got(A.autoFill(db, { ...self, now: '2026-12-03' }), 'b'), ['01VP'], 'nhân viên không chấm cho người khác');
  assert.deepEqual(got(A.autoFill(auto({ plan: { thuong: 'VP' }, open: { thuong: 'CT' } }, known, [], { deny: ['cong'] }), { ...boss, now: '2026-12-02' })), ['01VP', '02VP'], 'nhân viên không tự chấm được thì chỉ còn theo lịch');
  const sat = auto({ open: { le: 'VP' } }, known);
  assert.deepEqual(got(A.autoFill(sat, { ...self, now: '2026-12-05' })), ['01VP', '05VP']);
  const leave = auto({ open: { thuong: 'VP' } }, known, [['2026-12-02', 'nghi']]);
  assert.deepEqual(got(A.autoFill(leave, { ...self, now: '2026-12-02' })), ['01VP'], 'ngày xếp nghỉ thì để người đó tự chấm');
});

test('người mới, máy lâu ngày mới mở, ngày đã khoá', () => {
  const plan = { plan: { thuong: 'VP' } }, now = '2026-12-31';
  assert.deepEqual(got(A.autoFill(auto(plan), { ...boss, now })), ['30VP', '31VP'], 'chưa từng có công thì không điền ngược cả tháng');
  const born = `n${Date.parse('2026-12-31T03:00:00Z').toString(36)}abcdefghij`, fresh = auto(plan);
  assert.deepEqual(got(A.autoFill({ ...fresh, people: [{ ...fresh.people[0], id: born }] }, { ...boss, now }), born), ['31VP']);
  const long = A.autoFill(auto(plan, [duty('2026-12-17', 'VP')]), { ...boss, now });
  assert.equal(got(long)[0], '17VP');
  assert.equal(got(long)[1], '18VP', 'nhìn lại tối đa 14 ngày');
  assert.deepEqual(got(A.autoFill(auto(plan, [duty('2026-12-28', 'VP')]), { ...boss, all: false, me: 'a', open: '2026-12-30', now })), ['28VP', '30VP', '31VP']);
  assert.deepEqual(got(A.autoFill(auto({ plan: { thuong: 'mat' } }), { ...boss, now })), [], 'loại đã bỏ thì không chấm');
});

test('xoá công lúc đang tự chấm: để trống hẳn, không bị điền lại, chấm tay lại được', () => {
  const cell = [{ person: 'a', date: '2026-12-02' }], db = A.autoFill(auto({ plan: { thuong: 'VP' } }, [duty('2026-12-01', 'VP')], [['2026-12-02', 'hientruong']]), { ...boss, now: '2026-12-03' });
  const full = A.setMarks(db, cell, A.SHIFTS, 'VP', id), gone = A.setMarks(full, cell, A.SHIFTS, '', id, '2026-12-03');
  assert.equal(A.punched(gone.duties).filter(d => d.person === 'a' && d.date === '2026-12-02').length, 0);
  assert.equal(A.autoFill(gone, { ...boss, now: '2026-12-03' }), gone);
  assert.equal(conflicts(gone).length, 0);
  assert.equal(validate(gone), '');
  assert.equal(A.totals(gone, '2026-12').get('a')?.score, A.totals(A.setMarks(full, cell, A.SHIFTS, '', id, '2026-12-01'), '2026-12').get('a')?.score);
  assert.equal(gone.duties.length, A.setMarks(gone, cell, A.SHIFTS, 'CT', id).duties.length, 'chấm lại thì thay dấu để trống');
  assert.equal(A.setMarks(base([duty('2026-12-02', 'VP')]), cell, A.SHIFTS, '', id, '2026-12-03').duties.length, 0, 'không bật tự chấm thì xoá hẳn');
});

test('theo nơi: cả ngày ghi một lần, một buổi thì kèm buổi, nơi trống vẫn có hàng', () => {
  const db = base([duty('2026-12-05', 'VP'), duty('2026-12-05', 'VP', 'C'), duty('2026-12-05', 'CT', 'S', 'b'), duty('2026-12-05', 'VP', 'C', 'b')]);
  const { rows } = A.byPlace(db, db.people, ['2026-12-05'], '2026-12-06');
  assert.deepEqual(rows.map(r => [r.mark.key, r.days.get('2026-12-05') ?? []]), [['VP', [{ person: 'a' }, { person: 'b', shift: 'C' }]], ['CT', [{ person: 'b', shift: 'S' }]], ['NP', []]]);
});

test('theo nơi: chưa chấm chỉ tính ngày làm việc đã tới, người đang làm, gồm cả buổi đã xoá tay', () => {
  const db = base([duty('2026-12-01', 'VP'), duty('2026-12-02', BLANK)]);
  db.people.push({ id: 'c', name: 'C', short: 'C', dept: 'KT', active: false });
  // 06/12 là Chủ nhật, 07/12 chưa tới.
  const { missing } = A.byPlace(db, db.people, ['2026-12-01', '2026-12-02', '2026-12-06', '2026-12-07'], '2026-12-06');
  assert.deepEqual([...missing], [['2026-12-01', ['b']], ['2026-12-02', ['a', 'b']]]);
});
