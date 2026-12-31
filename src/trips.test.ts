import { assert, test } from 'vitest';
import * as L from './logic';
import { makeSeed } from './seed';
import { BLANK, DEFAULTS, EARLIER, settingsOf } from './settings';
import { fillFromSchedule } from './attendance';
import { migrate } from './migrate';
import { blankTrip, bind, busyWith, cleanGear, daysOf, freeSteps, gearNames, gearText, keepTrips, landing, moveTrip, removeTrip, saveTrip, stateOf, staysOn, swapProject, toneOf, visitsOf, workNames } from './trips';
import type { Assignment, Db, Project } from './types';

const now = '2026-12-25';
const project = (id: string, over: Partial<Project> = {}): Project => ({ ...L.blankProject(), id, company: `Công ty ${id}`, tech: 'a', helpers: ['b'], address: 'KCN 1, Bắc Ninh', signed: '2026-12-01', ...over });
const survey = (from: string, plan: string, done = '') => ({ milestones: L.defaultMilestones().map(m => (m.key === 'khaosat' ? { ...m, from, plan, done } : m)) });
const base = (projects: Project[], assignments: Assignment[] = []): Db => ({
  version: 2, people: ['a', 'b', 'c'].map(id => ({ id, name: id, short: id, dept: 'KT', active: true })), projects, assignments, duties: [], trips: [], groups: [], settings: [], customers: [],
});
let n = 0;
const id = () => `t${++n}`;
const work = (person: string, date: string, kind: Assignment['kind'] = 'hientruong', p = 'p'): Assignment => ({ id: `${person}${date}${kind}`, person, date, kind, project: p });
const step = (db: Db, p = 'p') => { const m = db.projects.find(x => x.id === p)!.milestones.find(x => x.key === 'khaosat')!; return [m.from ?? '', m.plan, m.done]; };

test('chỉ giữ chuyến khi xoá sẽ dựng lại mốc đã xong', () => {
  const day = '2027-01-12';
  const projectOn = (done = '') => base([project('p', survey(day, day, done))]);
  const loose = (db: Db, from = day, to = day) => {
    const next = saveTrip(db, null, { ...blankTrip(from, ['a']), to, project: 'p', title: 'Khảo sát', works: ['khaosat'] }, id);
    return [next, visitsOf(next).find(v => v.source === 'trip')!] as const;
  };
  const [planned, plannedTrip] = loose(projectOn());
  assert.isFalse(staysOn(planned, [], plannedTrip), 'mốc dự kiến cùng ngày');
  const [overlap, overlapTrip] = loose(projectOn(), '2027-01-05', day);
  assert.isFalse(staysOn(overlap, [], overlapTrip), 'mốc dự kiến ở cuối chuyến');
  const scheduled = { ...projectOn(), assignments: [work('a', day, 'khaosat')] };
  const scheduledTrip = visitsOf(scheduled).find(v => v.source === 'days')!;
  assert.isFalse(staysOn(scheduled, [], scheduledTrip), 'lịch khảo sát xếp theo ngày trùng mốc dự kiến');
  const [done, doneTrip] = loose(projectOn(day));
  assert.isTrue(staysOn(done, [], doneTrip), 'chuyến rời thay mốc đã xong');
  const bound = saveTrip(projectOn(day), null, { ...blankTrip(day, ['a']), project: 'p', survey: true, title: 'Khảo sát', works: ['khaosat'] }, id);
  assert.isTrue(staysOn(bound, [], visitsOf(bound)[0]), 'chuyến gắn với mốc đã xong');
  const two = (done: string) => base([project('p', { milestones: [survey(day, day), survey(done, done, done)].flatMap(x => x.milestones.filter(m => m.key === 'khaosat')) })]);
  const firstOf = (db: Db) => visitsOf(db).find(v => v.from === day)!;
  assert.isTrue(staysOn(two(day), [], firstOf(two(day))), 'hai mốc cùng ngày, một đã xong: bỏ ngày mốc kia thì chuyến vẫn còn');
  assert.isFalse(staysOn(two('2027-01-05'), [], firstOf(two('2027-01-05'))), 'mốc đã xong ở ngày khác không liên quan');
  const mark = { mem: 'CT', cung: 'CT' } as Record<string, string>, both = { ...base([project('p', { milestones: L.defaultMilestones().map(m => (m.key in mark ? { ...m, plan: day, done: day } : m)) })]), settings: [{ ...DEFAULTS, steps: DEFAULTS.steps.map(x => ({ ...x, mark: mark[x.key] ?? x.mark })) }] } as Db;
  const mem = saveTrip(both, null, { ...blankTrip(day, ['a']), project: 'p', ...bind('mem'), title: 'Gửi' }, id);
  assert.isTrue(staysOn(mem, [], visitsOf(mem).find(v => v.source === 'trip')!), 'mốc khác loại cũng xong cùng ngày không che được mốc này');
});

test('mốc khảo sát của dự án tự thành chuyến, không phải nhập hai lần', () => {
  const db = base([project('p', survey('2027-01-04', '2027-01-06'))]);
  const [v] = visitsOf(db);
  assert.deepEqual([v.source, v.title, v.place, v.from, v.to, v.people.map(c => c.person)], ['step', 'Công ty p', 'Bắc Ninh', '2027-01-04', '2027-01-06', ['a', 'b']]);
  // Chỉ dời ngày thì đổi thẳng mốc, không sinh thêm chuyến.
  const moved = moveTrip(db, v, '2027-01-11', null, id);
  assert.deepEqual([step(moved), moved.trips.length], [['2027-01-11', '2027-01-13', ''], 0]);
  // Đổi người thì thành chuyến thật, vẫn gắn với mốc.
  const swapped = moveTrip(db, v, v.from, ['b', 'c'], id);
  assert.deepEqual(swapped.trips[0].people.map(c => c.person), ['a', 'c']);
  assert.lengthOf(visitsOf(swapped), 1);
  assert.deepEqual(L.surveyWork(swapped.projects, L.withTrips(swapped).assignments, swapped.trips, '2027-01-01', '2027-01-31', DEFAULTS), [], 'không hiện thêm ô khảo sát của người cũ');
  // Sửa ngày ở dự án thì chuyến đi theo, sửa ngày ở chuyến thì mốc đi theo.
  const later = { ...swapped, projects: [project('p', survey('2027-02-01', '2027-02-02'))] };
  assert.deepEqual(visitsOf(later).map(x => [x.from, x.to]), [['2027-02-01', '2027-02-02']]);
  const back = saveTrip(later, visitsOf(later)[0], { ...visitsOf(later)[0], from: '2027-02-08', to: '2027-02-08' }, id);
  assert.deepEqual([step(back), back.trips.length], [['', '2027-02-08', ''], 1]);
  assert.deepEqual([step(removeTrip(back, visitsOf(back)[0])), visitsOf(removeTrip(back, visitsOf(back)[0])).length], [['', '', ''], 0]);
  assert.equal(L.validate({ ...back, settings: [DEFAULTS] }), '');
});

test('nhập chuyến cho dự án chưa có ngày khảo sát thì mốc có ngày luôn; đợt hai không đụng tới mốc', () => {
  const db = base([project('p')]);
  assert.deepEqual(freeSteps(db, 'p', ''), [{ key: 'khaosat', name: 'Khảo sát', open: true }]);
  const one = saveTrip(db, null, { ...blankTrip('2027-01-05', ['a']), project: 'p', survey: true, title: 'Công ty p' }, id);
  assert.deepEqual(step(one), ['', '2027-01-05', '']);
  assert.deepEqual(freeSteps(one, 'p', ''), []);
  const two = saveTrip(one, null, { ...blankTrip('2027-01-20', ['a']), project: 'p', title: 'Công ty p (Đợt 2)' }, id);
  assert.deepEqual([step(two), visitsOf(two).length], [['', '2027-01-05', ''], 2]);
  const undated = saveTrip(one, visitsOf(one)[0], { ...visitsOf(one)[0], from: '', to: '', month: '2027-01' }, id);
  assert.deepEqual([step(undated), visitsOf(undated).map(v => v.month)], [['', '', ''], ['2027-01']]);
  const again = moveTrip(undated, visitsOf(undated)[0], '2027-01-12', null, id);
  assert.deepEqual([step(again), visitsOf(again)[0].month], [['', '2027-01-12', ''], '']);
});

test('dời chuyến của mốc đã xong: sang ngày sau hôm nay thì mốc chưa xong nữa, về ngày trước thì vẫn xong', () => {
  const now = L.today(), past = L.addDays(now, -5);
  const db = base([project('p', { milestones: [{ key: 'khaosat', name: 'Khảo sát', plan: past, done: past }] })]);
  const done = (to: string) => moveTrip(db, visitsOf(db)[0], to, null, id).projects[0].milestones.map(m => [m.plan, m.done]);
  assert.deepEqual(done(L.addDays(now, 3)), [[L.addDays(now, 3), '']]);
  assert.deepEqual(done(L.addDays(now, -2)), [[L.addDays(now, -2), L.addDays(now, -2)]]);
});

test('lịch đã xếp theo ngày gộp thành chuyến, sửa thì thay đúng các dòng đó', () => {
  const rows = ['2026-12-21', '2026-12-22', '2026-12-24'].flatMap(d => ['a', 'b'].map(p => work(p, d))), other = work('c', '2026-12-21', 'baocao');
  const db = base([project('p')], [...rows, other]);
  const list = visitsOf(db);
  assert.deepEqual(list.map(v => [v.from, v.to, v.people.length, v.source]), [['2026-12-21', '2026-12-22', 2, 'days'], ['2026-12-24', '2026-12-24', 2, 'days']]);
  const next = moveTrip(db, list[0], '2026-12-28', null, id);
  assert.lengthOf(next.assignments, 3);
  assert.deepEqual(next.trips.map(t => [t.from, t.to, t.firm]), [['2026-12-28', '2026-12-29', true]]);
  assert.lengthOf(removeTrip(db, list[0]).assignments, 3);
});

test('tình trạng, trùng lịch, chấm công và giai đoạn', () => {
  const put = (db: Db, over: object) => saveTrip(db, null, { ...blankTrip('2026-12-21', ['a']), title: 'x', works: ['hientruong'], ...over }, id);
  let db = put(base([project('p'), project('q')]), { project: 'p', to: '2026-12-22', firm: true });
  assert.equal(stateOf(db.trips[0], now), 'done');
  assert.equal(stateOf({ ...db.trips[0], firm: false }, now), 'plan', 'dự kiến đã qua ngày thì chưa chắc đã đi');
  assert.equal(L.stageOf(db, db.projects[0], now), 'viet', 'đã đi hiện trường xong');
  const planned = put(db, { project: 'q', from: '2026-12-22', to: '2026-12-23' });
  assert.deepEqual(L.conflicts(planned).map(c => c.person + c.date), ['a2026-12-22']);
  const all = visitsOf(planned);
  assert.equal(busyWith(planned, all, 'a', all[0]), 'x');
  assert.equal(busyWith(planned, all, 'b', all[0]), '');
  assert.equal(busyWith({ ...planned, assignments: [work('b', '2026-12-21', 'nghi', '')] }, all, 'b', all[0]), 'Nghỉ');
  // Chỉ chuyến chính thức mới điền thành công tác.
  const marks = fillFromSchedule(planned, '2026-12', now, id).duties.filter(d => d.person === 'a' && d.shift === 'S' && d.place === 'CT').map(d => d.date);
  assert.deepEqual(marks, ['2026-12-21', '2026-12-22']);
  // Chuyến khảo sát chính thức đang đi thì mốc chưa xong, đi xong thì mốc xong.
  db = put(base([project('p')]), { project: 'p', survey: true, from: '2026-12-24', to: '2026-12-26', firm: true, works: ['khaosat'] });
  const state = (day: string) => L.steps(db, db.projects[0], day).find(s => s.key === 'khaosat')!.state;
  assert.deepEqual([state('2026-12-25'), state('2026-12-27')], ['todo', 'done']);
});

test('người đã chấm nghỉ ở bảng công thì bận với chuyến đi, như xếp Nghỉ trên lịch', () => {
  const v = { ...blankTrip('2026-12-21', []), title: 'x', works: ['hientruong'], to: '2026-12-22' };
  const duty = (place: string, shift: 'S' | 'C' = 'S', date = '2026-12-22') => ({ id: place + shift + date, person: 'b', date, shift, place, note: '' });
  const busy = (duties: Db['duties'], over: Partial<Db> = {}, trip = v) => busyWith({ ...base([project('p')]), duties, ...over }, [], 'b', trip);
  assert.equal(busy([]), '');
  assert.equal(busy([duty('NP'), duty('NP', 'C')]), 'Nghỉ', 'cả ngày');
  assert.equal(busy([duty('NP'), duty('VP', 'C')]), 'Nghỉ', 'nghỉ sáng, chiều ở văn phòng');
  assert.equal(busy([duty('NP')]), 'Nghỉ', 'nghỉ sáng, chiều chưa chấm');
  assert.equal(busy([duty('NP'), duty('CT', 'C')]), '', 'nghỉ sáng, chiều đi công tác thì vẫn đi được');
  assert.equal(busy([duty('VP'), duty(BLANK, 'C')]), '');
  assert.equal(busy([duty('NP', 'S', '2026-12-20'), duty('NP', 'S', '2026-12-23')]), '', 'nghỉ ngoài những ngày đi');
  assert.equal(busy([duty('NP')], {}, { ...v, from: '', to: '', month: '2026-12' }), '', 'chuyến chưa có ngày');
  assert.equal(busy([duty('NP')], { settings: [{ ...DEFAULTS, rules: { tabsOff: ['cham-cong'] } }] }), '', 'công ty không dùng Chấm công');
});

test('màu theo loại việc, dữ liệu mẫu và bản sao lưu cũ', () => {
  const v = blankTrip(now);
  assert.deepEqual([[], ['khaosat'], ['khaosat', 'hientruong']].map(works => toneOf({ ...v, works }, EARLIER)), ['w-0', 'w-1', 'w-many']);
  assert.equal(L.validate(makeSeed(now)), '');
  const { trips: _, ...old } = makeSeed(now);
  assert.deepEqual((migrate(old) as Db).trips, []);
  assert.equal(L.validate(migrate(old)), '');
});

test('mốc tự đặt được gán loại chấm công thì lên lịch, gắn được với chuyến và tính công', () => {
  const settings = [{ ...DEFAULTS, steps: [{ key: 'khaosat', name: 'Gặp khách', range: true, mark: 'VP', color: 4 }, { key: 'lap', name: 'Lắp đặt', range: true, mark: 'CT', color: 2 }, { key: 'han', name: 'Nộp', range: false, mark: '' }] }], s = settings[0];
  const milestones = [{ key: 'khaosat', name: 'Gặp khách', plan: '2026-12-21', done: '' }, { key: 'lap', name: 'Lắp đặt', from: '2026-12-22', plan: '2026-12-23', done: '' }, { key: 'nop', name: 'Nộp', plan: '2026-12-24', done: '' }];
  const db: Db = { ...base([project('p', { milestones })]), settings };
  const all = visitsOf(db);
  assert.deepEqual(all.map(v => [v.id, v.from, v.to, L.boundTo(v), v.step]), [['moc-p', '2026-12-21', '2026-12-21', 'khaosat', ''], ['moc-p-lap', '2026-12-22', '2026-12-23', 'lap', 'lap']]);
  assert.deepEqual([workNames(all[1], s), toneOf(all[1], s)], ['Lắp đặt', 'w-2']);
  // Ngày của mốc tính công luôn, theo đúng loại đã gán.
  const marks = (d: Db) => fillFromSchedule(d, '2026-12', now, id).duties.filter(x => x.person === 'a' && x.shift === 'S' && x.date >= '2026-12-21').map(x => x.date.slice(8) + x.place).sort();
  assert.deepEqual(marks(db), ['21VP', '22CT', '23CT', '24VP', '25VP']);
  // Đổi người thì thành chuyến gắn với đúng mốc đó, dời chuyến thì mốc đi theo.
  const swapped = moveTrip(db, all[1], '2026-12-24', ['b', 'c'], id), moved = swapped.projects[0].milestones;
  assert.deepEqual([swapped.trips[0].step, swapped.trips[0].survey, moved[1].from, moved[1].plan, moved[0].plan], ['lap', false, '2026-12-24', '2026-12-25', '2026-12-21']);
  assert.lengthOf(visitsOf(swapped), 2);
  assert.deepEqual(freeSteps(swapped, 'p', '').map(x => x.key), ['khaosat']);
  assert.deepEqual(L.surveyWork(swapped.projects, L.withTrips(swapped).assignments, swapped.trips, '2026-12-01', '2026-12-31', s).map(a => a.step), ['khaosat', 'khaosat']);
  const gone = removeTrip(swapped, visitsOf(swapped).find(v => v.step)!);
  assert.deepEqual([gone.trips.length, gone.projects[0].milestones[1].plan, gone.projects[0].milestones[0].plan], [0, '', '2026-12-21']);
  assert.equal(L.validate(swapped), '');
  // Chuyến chính thức đi xong thì mốc xong.
  const firm = { ...swapped, trips: swapped.trips.map(t => ({ ...t, firm: true })) };
  assert.deepEqual(['2026-12-25', '2026-12-26'].map(d => L.steps(firm, firm.projects[0], d).find(x => x.key === 'lap')!.state), ['todo', 'done']);
  // Không gán gì thì khảo sát là công tác như trước, mốc khác không lên lịch.
  assert.deepEqual(visitsOf({ ...db, settings: [EARLIER] }).map(v => v.id), ['moc-p']);
  assert.deepEqual(marks({ ...db, settings: [EARLIER] }).slice(0, 2), ['21CT', '22VP']);
  assert.deepEqual([bind('khaosat'), bind('lap')], [{ survey: true, step: '' }, { survey: false, step: 'lap' }]);
});

test('loại việc của chuyến gán ở văn phòng thì không tính công tác, không trùng lịch', () => {
  const settings = [{ ...DEFAULTS, works: [{ key: 'hop', name: 'Họp', color: 1, mark: 'VP' }, { key: 'di', name: 'Đi', color: 2 }] }];
  const put = (db: Db, works: string[], p: string) => saveTrip(db, null, { ...blankTrip('2026-12-21', ['a']), title: p, project: p, works, firm: true }, id);
  const db: Db = { ...base([project('p'), project('q')]), settings }, place = (d: Db) => fillFromSchedule(d, '2026-12', '2026-12-21', id).duties.find(x => x.person === 'a' && x.date === '2026-12-21')!.place;
  const office = put(db, ['hop'], 'p');
  assert.deepEqual([place(office), place(put(office, ['hop', 'di'], 'q'))], ['VP', 'CT']);
  const both = put(office, ['di'], 'q'), all = visitsOf(both);
  assert.deepEqual(all.map(v => busyWith(both, all, 'a', v)), ['', ''], 'họp ở công ty không làm người đó bận');
  assert.lengthOf(L.conflicts(put(office, ['hop'], 'q')), 0);
  assert.lengthOf(L.conflicts(put(put(db, ['di'], 'p'), ['di'], 'q')), 1);
});

test('thiết bị mang theo: bỏ dòng trống, gộp dòng trùng tên, gợi ý theo chuyến trước', () => {
  assert.deepEqual(cleanGear([{ name: ' Camera  nhiệt ', count: 1 }, { name: '', count: 3 }, { name: 'camera nhiệt', count: 2 }, { name: 'Ampe kìm', count: 0 }, { name: 'Lux kế', count: 2000 }]),
    [{ name: 'Camera nhiệt', count: 3 }, { name: 'Ampe kìm', count: 1 }, { name: 'Lux kế', count: 999 }]);
  assert.equal(gearText([{ name: 'Camera nhiệt', count: 1 }, { name: 'Ampe kìm', count: 2 }]), 'Camera nhiệt, Ampe kìm (2)');
  const db = makeSeed(now);
  assert.equal(gearNames(db.trips)[0], 'Camera nhiệt');
  const saved = saveTrip(db, null, { ...blankTrip(now), title: 'Đo kiểm', gear: [{ name: ' Lux kế ', count: 2 }, { name: ' ', count: 1 }] }, () => 'c-moi');
  assert.deepEqual(saved.trips.find(t => t.id === 'c-moi')!.gear, [{ name: 'Lux kế', count: 2 }]);
  assert.equal(L.validate(saved), '');
  assert.notEqual(L.validate({ ...saved, trips: [{ ...saved.trips[0], gear: [{ name: 'x', count: 1.5 }] }] }), '');
  const { gear: _, ...old } = db.trips[0];
  assert.deepEqual(visitsOf({ ...db, trips: [old as typeof db.trips[0]] }).find(v => v.id === old.id)!.gear, [], 'database chưa nâng cấp');
  assert.deepEqual((migrate({ ...db, trips: [old] }) as Db).trips[0].gear, []);
});

test('Tổng quan, lịch theo người và lịch công tác báo trùng giống nhau', () => {
  for (const day of ['2026-12-24', '2026-12-27', '2027-02-28', '2028-02-29']) {
    const db = makeSeed(day), all = visitsOf(db), found = L.conflicts(db).filter(c => c.reason === 'work');
    const inTrips = new Set(all.flatMap(v => v.people.filter(c => busyWith(db, all, c.person, v)).map(c => `${c.person} ${v.id}`)));
    const inDays = new Set(all.flatMap(v => v.people.filter(c => found.some(x => x.person === c.person && x.date >= v.from && x.date <= v.to)).map(c => `${c.person} ${v.id}`)));
    assert.deepEqual([...inDays].sort(), [...inTrips].sort());
  }
});
test('mốc khảo sát trùng ngày với chuyến khác thì báo, mới là dự kiến nên không so với chấm công', () => {
  const p = project('p', survey('2026-12-28', '2026-12-29')), q = project('q');
  const db: Db = { ...base([p, q]), duties: [{ id: 'd', person: 'a', date: '2026-12-29', shift: 'S', place: 'VP' }] };
  assert.lengthOf(L.conflicts(db), 0);
  const both = { ...db, assignments: [work('a', '2026-12-28', 'hientruong', 'q')] };
  assert.deepEqual(L.conflicts(both).map(c => [c.person, c.date, c.reason]), [['a', '2026-12-28', 'work']]);
  assert.lengthOf(L.conflicts({ ...both, assignments: [work('a', '2026-12-28')] }), 0, 'cùng dự án thì không trùng');
});

test('hai sản phẩm cùng có mốc khảo sát: dời, xoá chuyến chỉ đụng tới mốc của chuyến đó', () => {
  const milestones = [{ key: 'khaosat@s1', name: 'Khảo sát', product: 's1', plan: '2027-01-05', done: '' }, { key: 'khaosat@s2', name: 'Khảo sát', product: 's2', plan: '2027-03-09', done: '' }];
  const db = base([project('p', { milestones })]), days = (d: Db) => d.projects[0].milestones.map(m => m.plan);
  const [v] = visitsOf(db);
  assert.deepEqual(days(moveTrip(db, v, '2027-01-12', null, id)), ['2027-01-12', '2027-03-09']);
  assert.deepEqual(days(removeTrip(db, v)), ['', '2027-03-09']);
  const crew = moveTrip(db, v, '2027-01-12', ['b', 'c'], id);
  assert.deepEqual([days(crew), visitsOf(crew)[0].from], [['2027-01-12', '2027-03-09'], '2027-01-12']);
  // Mốc của sản phẩm đầu đã xong thì xoá chuyến không làm mất ngày của mốc còn lại.
  const past = { ...db, projects: [project('p', { milestones: [{ ...milestones[0], done: '2027-01-05' }, milestones[1]] })] };
  assert.deepEqual(days(removeTrip(past, visitsOf(past)[0])), ['2027-01-05', '2027-03-09']);
  // Chuyến chính thức đi xong thì đúng mốc đó xong.
  const firm = { ...crew, trips: crew.trips.map(t => ({ ...t, firm: true })) };
  assert.deepEqual(L.steps(firm, firm.projects[0], '2027-01-20').filter(x => x.key.startsWith('khaosat')).map(x => x.state), ['done', 'todo']);
});

const trip = (over: object) => ({ id: 't', project: 'p', survey: false, step: '', title: 'Công ty p', place: '', from: '2027-02-01', to: '2027-02-02', month: '', firm: true, people: [{ person: 'a', role: '' }], works: [], gear: [], ...over });
const days = (db: Db) => visitsOf(db).map(v => [v.source, L.boundTo(v), v.from, v.to]);

test('mốc bị xoá hoặc bỏ ngày, dự án tạm dừng: chuyến giữ ngày đang hiện chứ không về ngày cũ', () => {
  const db: Db = { ...base([project('p', survey('2027-05-10', '2027-05-12'))]), trips: [trip({ survey: true })] };
  const seen = [['trip', 'khaosat', '2027-05-10', '2027-05-12']];
  assert.deepEqual(days(db), seen);
  assert.deepEqual(days(swapProject(db, 'p', p => ({ ...p, status: 'tamdung' }), true)), seen);
  assert.deepEqual(days(swapProject(db, 'p', p => ({ ...p, milestones: p.milestones.filter(m => m.key !== 'khaosat') }), true)), seen);
  assert.deepEqual(days(swapProject(db, 'p', p => ({ ...p, milestones: L.defaultMilestones() }), true)), seen);
  // Còn mốc thì không ghi gì vào chuyến, và người không được sửa chuyến thì không bao giờ ghi.
  assert.equal(keepTrips(db.trips, db.projects[0], { ...db.projects[0], note: 'x' })[0], db.trips[0]);
  assert.equal(swapProject(db, 'p', p => ({ ...p, milestones: [] }), false).trips, db.trips);
});

test('tách dự án thành nhiều sản phẩm rồi gộp lại: chuyến vẫn theo mốc, không hiện hai lần', () => {
  const settings = [{ ...DEFAULTS, steps: DEFAULTS.steps.map(s => (s.key === 'mem' ? { ...s, mark: 'CT' } : s)) }];
  const milestones = L.defaultMilestones().map(m => (m.key === 'mem' ? { ...m, plan: '2027-05-10' } : m));
  const db: Db = { ...base([project('p', { milestones })]), settings, trips: [trip({ step: 'mem' })] };
  let k = 0;
  // Nhân viên tách được sản phẩm nhưng không sửa được chuyến.
  const split = swapProject(db, 'p', p => L.addProduct(p, () => `s${++k}`), false);
  assert.deepEqual(days(split), [['trip', 'mem@s1', '2027-05-10', '2027-05-10']]);
  assert.ok(!freeSteps(split, 'p', '').some(x => x.key === 'mem@s1'));
  const back = swapProject({ ...split, trips: [trip({ step: 'mem@s1' })] }, 'p', p => L.removeProduct(p, 's2'), true);
  assert.deepEqual(days(back), [['trip', 'mem', '2027-05-10', '2027-05-10']]);
});

const two = (a: string, b: string) => ({ products: ['s1', 's2'].map(id => ({ id, name: id, deadline: '', copies: 0 })), milestones: [a, b].map((plan, i) => ({ key: `khaosat@s${i + 1}`, name: 'Khảo sát', product: `s${i + 1}`, plan, done: '' })) });
/** Ngày bận của từng người theo Lịch và theo phần đếm của Tải công việc, Nhân sự, Chấm công. */
const same = (db: Db) => {
  const all = L.withTrips(db).assignments, set = settingsOf(db), said = (list: Assignment[]) => [...new Set(list.map(a => a.person + a.date.slice(5)))].sort();
  const counted = said([...all, ...L.surveyWork(db.projects, all, db.trips, '2027-01-01', '2027-12-31', set)]);
  assert.deepEqual(counted, said(daysOf(visitsOf(db), '2027-01-01', '2027-12-31', set)));
  return counted;
};

test('hai mốc khảo sát trong một dự án: hiện đủ hai chuyến, mỗi chuyến đi theo đúng mốc của nó', () => {
  const db = base([project('p', { ...two('2027-01-05', '2027-03-09'), helpers: [] })]), plans = (d: Db) => d.projects[0].milestones.map(m => m.plan);
  assert.deepEqual([days(db), same(db)], [[['step', 'khaosat', '2027-01-05', '2027-01-05'], ['step', 'khaosat', '2027-03-09', '2027-03-09']], ['a01-05', 'a03-09']]);
  assert.equal(new Set(visitsOf(db).map(v => v.id)).size, 2);
  // Đổi người của chuyến sau thì chuyến trước vẫn theo mốc, dời mốc sau thì chuyến sau đi theo.
  const second = saveTrip(db, visitsOf(db)[1], { ...visitsOf(db)[1], people: [{ person: 'c', role: '' }] }, id);
  assert.deepEqual([days(second).map(x => x[0]), same(second)], [['trip', 'step'], ['a01-05', 'c03-09']]);
  assert.deepEqual(freeSteps(second, 'p', '').map(x => x.name), ['Khảo sát, s1']);
  const later = swapProject(second, 'p', p => ({ ...p, milestones: two('2027-01-05', '2027-01-07').milestones }), true);
  assert.deepEqual([same(later), later.trips.length], [['a01-05', 'c01-07'], 1]);
  assert.equal(swapProject(later, 'p', p => ({ ...p, note: 'x' }), true).trips[0], later.trips[0]);
  // Xoá mốc sau thì chuyến giữ ngày đang hiện, không nhảy sang ngày của mốc trước.
  const cut = swapProject(second, 'p', p => L.removeProduct(p, 's2'), true);
  assert.deepEqual(same(cut), ['a01-05', 'c03-09']);
  // Thêm chuyến gắn với mốc: mốc chưa có ngày nhận ngày, mốc đã có ngày thì giữ.
  const open = base([project('p', { ...two('2027-01-05', ''), helpers: [] })]);
  const added = saveTrip(open, null, { ...blankTrip('2027-04-01', ['c']), project: 'p', survey: true, title: 'x' }, id);
  assert.deepEqual([plans(added), same(added)], [['2027-01-05', '2027-04-01'], ['a01-05', 'c04-01']]);
});

test('chuyến gắn với mốc mà chưa chọn ai đi: người phụ trách không bị tính là bận', () => {
  const db: Db = { ...base([project('p', survey('2027-01-04', '2027-01-05'))]), trips: [trip({ survey: true, people: [] })] };
  assert.deepEqual([days(db), same(db)], [[['trip', 'khaosat', '2027-01-04', '2027-01-05']], []]);
  assert.deepEqual(fillFromSchedule(db, '2027-01', '2027-01-31', id).duties.filter(x => x.person === 'a' && x.date <= '2027-01-05').map(x => x.place), ['VP', 'VP', 'VP', 'VP']);
});

test('sửa một ngày khảo sát xếp tay trong khoảng của mốc: cả mốc không hiện lại thành chuyến thứ hai', () => {
  const db = base([project('p', survey('2027-01-04', '2027-01-06'))], [{ id: 'x', person: 'c', date: '2027-01-05', kind: 'khaosat', project: 'p' }]), [v] = visitsOf(db);
  const moved = saveTrip(db, v, { ...v, place: 'Long An', from: '2027-01-06', to: '2027-01-06' }, id);
  assert.deepEqual([same(db), same(moved), step(moved)], [['c01-05'], ['c01-06'], ['2027-01-04', '2027-01-06', '']]);
  // Chuyến khảo sát nằm ngoài những ngày của mốc thì mốc vẫn là một chuyến riêng.
  assert.deepEqual(same(saveTrip(db, v, { ...v, from: '2027-02-01', to: '2027-02-01' }, id)), ['a01-04', 'a01-05', 'a01-06', 'b01-04', 'b01-05', 'b01-06', 'c02-01']);
});

test('kéo chuyến giữa các nhóm trong danh sách', () => {
  const at = (from: string, firm: boolean) => ({ ...blankTrip(from), firm }), next = '2027-01-05', past = '2026-12-20';
  assert.deepEqual([landing(at(next, false), 'firm', now), landing(at(next, false), 'done', now), landing(at(next, true), 'plan', now)], ['firm', null, 'plan'], 'chưa đi thì không thể là đã thực hiện');
  assert.deepEqual([landing(at(past, false), 'firm', now), landing(at(past, false), 'done', now), landing(at(past, true), 'plan', now)], ['done', 'done', 'plan']);
  assert.deepEqual([landing(at(next, false), 'plan', now), landing(at(next, true), 'firm', now), landing(at(past, true), 'done', now)], [null, null, null], 'thả lại nhóm cũ thì không đổi gì');
});

test('khảo sát xếp theo ngày trùng với mốc: sửa hay kéo thì mốc không hiện lại thành chuyến thứ hai', () => {
  const p = project('p', survey('2027-01-05', '2027-01-06')), work = (date: string) => ({ id: `a${date}`, person: 'kt1', date, kind: 'khaosat' as const, project: 'p' });
  const db = { ...base([p]), assignments: ['2027-01-05', '2027-01-06'].map(work) } as Db;
  const [v] = visitsOf(db);
  assert.deepEqual([visitsOf(db).length, v.source], [1, 'days']);
  const plan = saveTrip(db, v, { ...v, firm: false }, () => 'c1');
  assert.deepEqual(visitsOf(plan).map(x => [x.source, x.from, x.to, x.firm]), [['trip', '2027-01-05', '2027-01-06', false]]);
  assert.deepEqual(step(plan), ['2027-01-05', '2027-01-06', '']);
  const later = moveTrip(db, v, '2027-01-07', null, () => 'c1');
  assert.deepEqual([visitsOf(later).map(x => [x.source, x.from, x.to]), step(later)], [[['trip', '2027-01-07', '2027-01-08']], ['2027-01-07', '2027-01-08', '']]);
  // Chỉ xếp một phần ngày của mốc thì không động tới mốc.
  const part = { ...db, assignments: [work('2027-01-05')] } as Db, [w] = visitsOf(part);
  assert.deepEqual(step(saveTrip(part, w, { ...w, firm: false }, () => 'c1')), ['2027-01-05', '2027-01-06', '']);
});

test('khảo sát ba ngày mà đã xếp tay một ngày: Lịch và phần đếm ngày bận cho cùng một kết quả', () => {
  const seed = makeSeed('2026-12-28'), p = { ...seed.projects[0], status: 'auto' as const, tech: 'kt1', helpers: [], units: [], milestones: [{ key: 'khaosat', name: 'Khảo sát', from: '2026-12-28', plan: '2026-12-30', done: '' }] };
  const days = (assignments: Assignment[]) => {
    const db = { ...seed, projects: [p], trips: [], assignments }, shown = visitsOf(db).flatMap(v => L.range(v.from, v.to));
    const counted = [...assignments, ...L.surveyWork(db.projects, assignments, [], '2026-12-28', '2026-12-31', settingsOf(db))].filter(a => a.person === 'kt1').map(a => a.date);
    assert.deepEqual(counted.sort(), shown.sort());
    return shown.length;
  };
  assert.equal(days([]), 3);
  assert.equal(days([{ id: 'x', person: 'kt1', date: '2026-12-29', kind: 'khaosat', project: p.id }]), 1);
});

test('hai mốc khảo sát cùng ngày hiện thành một chuyến: dời, sửa hay xoá chuyến thì cả hai mốc đi theo', () => {
  const db = base([project('p', { ...two('2027-01-05', '2027-01-05'), helpers: [] })]), [v] = visitsOf(db), plans = (d: Db) => d.projects[0].milestones.map(m => m.plan);
  const moved = moveTrip(db, v, '2027-01-12', null, id), crew = moveTrip(db, v, v.from, ['a', 'c'], id), [trip] = visitsOf(crew);
  assert.deepEqual([plans(moved), same(moved)], [['2027-01-12', '2027-01-12'], ['a01-12']]);
  assert.deepEqual([plans(removeTrip(db, v)), visitsOf(removeTrip(db, v))], [['', ''], []]);
  const later = saveTrip(crew, trip, { ...trip, from: '2027-01-12', to: '2027-01-12' }, id);
  assert.deepEqual([plans(later), same(later)], [['2027-01-12', '2027-01-12'], ['c01-12']]);
  assert.deepEqual(plans(removeTrip(crew, trip)), ['', '']);
  // Mỗi mốc đã có chuyến riêng thì dời chuyến nào chỉ đổi mốc của chuyến đó.
  const both = { ...crew, trips: [...crew.trips, { ...crew.trips[0], id: 'x', people: [{ person: 'b', role: '' }] }] };
  assert.deepEqual(same(moveTrip(both, visitsOf(both)[0], '2027-01-12', null, id)), ['b01-05', 'c01-12']);
});

test('hai mốc khảo sát: tên mốc khi thêm chuyến là đúng mốc sẽ đổi ngày lúc lưu', () => {
  const at = (day: string) => ({ ...blankTrip(day, ['c']), project: 'p', survey: true, title: 'x' });
  const names = (d: Db, day: string) => freeSteps(d, 'p', '', undefined, at(day)).map(x => x.name), plans = (d: Db) => d.projects[0].milestones.map(m => m.plan);
  const db = base([project('p', { ...two('2027-01-07', '2027-01-20'), helpers: [] })]);
  assert.deepEqual([names(db, '2027-01-19'), plans(saveTrip(db, null, at('2027-01-19'), id))], [['Khảo sát, s2'], ['2027-01-07', '2027-01-19']]);
  assert.deepEqual([names(db, '2027-01-08'), plans(saveTrip(db, null, at('2027-01-08'), id))], [['Khảo sát, s1'], ['2027-01-08', '2027-01-20']]);
  const open = base([project('p', { ...two('2027-01-07', ''), helpers: [] })]);
  assert.deepEqual([names(open, '2027-01-07'), plans(saveTrip(open, null, at('2027-01-07'), id))], [['Khảo sát, s2'], ['2027-01-07', '2027-01-07']]);
});
