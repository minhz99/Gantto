import { assert, test } from 'vitest';
import * as L from './logic';
import { makeSeed } from './seed';
import { DEFAULTS, EARLIER } from './settings';
import { fillFromSchedule } from './attendance';
import { migrate } from './migrate';
import { blankTrip, busyWith, canSurvey, moveTrip, removeTrip, saveTrip, stateOf, surveyOpen, toneOf, visitsOf } from './trips';
import type { Assignment, Db, Project } from './types';

const now = '2026-12-25';
const project = (id: string, over: Partial<Project> = {}): Project => ({ ...L.blankProject(), id, company: `Công ty ${id}`, tech: 'a', helpers: ['b'], address: 'KCN 1, Bắc Ninh', signed: '2026-12-01', ...over });
const survey = (from: string, plan: string, done = '') => ({ milestones: L.defaultMilestones().map(m => (m.key === 'khaosat' ? { ...m, from, plan, done } : m)) });
const base = (projects: Project[], assignments: Assignment[] = []): Db => ({
  version: 2, people: ['a', 'b', 'c'].map(id => ({ id, name: id, short: id, dept: 'KT', active: true })), projects, assignments, duties: [], trips: [], groups: [], settings: [],
});
let n = 0;
const id = () => `t${++n}`;
const work = (person: string, date: string, kind: Assignment['kind'] = 'hientruong', p = 'p'): Assignment => ({ id: `${person}${date}${kind}`, person, date, kind, project: p });
const step = (db: Db, p = 'p') => { const m = db.projects.find(x => x.id === p)!.milestones.find(x => x.key === 'khaosat')!; return [m.from ?? '', m.plan, m.done]; };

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
  assert.deepEqual(L.surveyWork(swapped.projects, L.withTrips(swapped).assignments, '2027-01-01', '2027-01-31'), [], 'không hiện thêm ô khảo sát của người cũ');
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
  assert.isTrue(surveyOpen(db, 'p') && canSurvey(db, 'p', ''));
  const one = saveTrip(db, null, { ...blankTrip('2027-01-05', ['a']), project: 'p', survey: true, title: 'Công ty p' }, id);
  assert.deepEqual(step(one), ['', '2027-01-05', '']);
  assert.isFalse(canSurvey(one, 'p', ''));
  const two = saveTrip(one, null, { ...blankTrip('2027-01-20', ['a']), project: 'p', title: 'Công ty p (Đợt 2)' }, id);
  assert.deepEqual([step(two), visitsOf(two).length], [['', '2027-01-05', ''], 2]);
  const undated = saveTrip(one, visitsOf(one)[0], { ...visitsOf(one)[0], from: '', to: '', month: '2027-01' }, id);
  assert.deepEqual([step(undated), visitsOf(undated).map(v => v.month)], [['', '', ''], ['2027-01']]);
  const again = moveTrip(undated, visitsOf(undated)[0], '2027-01-12', null, id);
  assert.deepEqual([step(again), visitsOf(again)[0].month], [['', '2027-01-12', ''], '']);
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

test('màu theo loại việc, dữ liệu mẫu và bản sao lưu cũ', () => {
  const v = blankTrip(now);
  assert.deepEqual([[], ['khaosat'], ['khaosat', 'hientruong']].map(works => toneOf({ ...v, works }, EARLIER)), ['w-0', 'w-1', 'w-many']);
  assert.equal(L.validate(makeSeed(now)), '');
  const { trips: _, ...old } = makeSeed(now);
  assert.deepEqual((migrate(old) as Db).trips, []);
  assert.equal(L.validate(migrate(old)), '');
});
