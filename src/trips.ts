// Lịch công tác: mỗi chuyến đi là một dòng, có thể kéo dài nhiều ngày và gồm nhiều người.
import * as L from './logic';
import { worksOf } from './settings';
import type { Assignment, Db, Project, Settings, Site, Trip } from './types';

/** Một chuyến trên lịch. `trip` là chuyến đã nhập, `step` suy ra từ mốc khảo sát của dự án, `days` gộp từ lịch xếp theo ngày. */
export interface Visit extends Trip { source: 'trip' | 'step' | 'days'; /** Các dòng lịch theo ngày của `days`. */ rows: string[] }
export type State = 'done' | 'firm' | 'plan';

export const blankTrip = (day: string, people: string[] = []): Visit => ({
  id: '', project: '', survey: false, title: '', place: '', from: day, to: day, month: '', firm: false, people: people.map(person => ({ person, role: '' })), works: [], source: 'trip', rows: [],
});
/** Địa chỉ thường kết thúc bằng tỉnh, thành phố. */
export const placeOf = (address: string) => address.split(',').at(-1)!.trim();

/** Dòng lịch theo ngày được gộp vào chuyến đi. */
export const isVisit = (a: Assignment) => !!a.project && (a.kind === 'khaosat' || a.kind === 'hientruong');

export function visitsOf(db: Db, others: Site[] = []): Visit[] {
  const sites: (Site | Project)[] = [...db.projects, ...others];
  const out: Visit[] = db.trips.map(t => ({ ...L.tripAt(t, sites), source: 'trip', rows: [] }));
  const taken = new Set(db.trips.filter(t => t.survey).map(t => t.project));
  const manual = db.assignments.filter(isVisit);
  const surveyed = L.groupBy(manual.filter(a => a.kind === 'khaosat'), a => a.project);
  for (const p of sites) {
    const m = L.surveyStep(p);
    if (!m || taken.has(p.id)) continue;
    const { from, to } = L.extent(m);
    if (surveyed.get(p.id)?.some(a => a.date >= from && a.date <= to)) continue;
    const people = [...new Set([p.tech, ...p.helpers])].filter(Boolean).map(person => ({ person, role: '' }));
    out.push({ id: `moc-${p.id}`, project: p.id, survey: true, title: p.company, place: 'address' in p ? placeOf(p.address) : '', from, to, month: '', firm: !!m.done, people, works: ['khaosat'], source: 'step', rows: [] });
  }
  const title = new Map(sites.map(p => [p.id, p]));
  for (const list of L.groupBy(manual, a => `${a.project}|${a.kind}`).values()) {
    let last: Visit | undefined, crew = '';
    for (const [date, items] of [...L.groupBy(list, a => a.date)].sort((a, b) => a[0].localeCompare(b[0]))) {
      const people = [...new Set(items.map(a => a.person))], key = [...people].sort().join('|');
      if (last && crew === key && L.addDays(last.to, 1) === date) { last.to = date; last.rows.push(...items.map(a => a.id)); continue; }
      const p = title.get(items[0].project);
      crew = key;
      last = { ...blankTrip(date, people), id: `ngay-${items[0].id}`, project: items[0].project, title: p?.company ?? 'Dự án khác', place: p && 'address' in p ? placeOf(p.address) : '', firm: true, works: [items[0].kind], source: 'days', rows: items.map(a => a.id) };
      out.push(last);
    }
  }
  return out;
}

export const stateOf = (v: Trip, now: string): State => (!v.firm ? 'plan' : v.to && v.to < now ? 'done' : 'firm');
export const workNames = (v: Trip, s: Settings) => worksOf(s).filter(w => v.works.includes(w.key)).map(w => w.name).join(' + ');
/** Lớp màu: một loại việc thì theo màu của nó, nhiều loại thì chung một màu. */
export function toneOf(v: Trip, s: Settings): string {
  const list = worksOf(s).filter(w => v.works.includes(w.key));
  return list.length > 1 ? 'w-many' : `w-${list[0]?.color ?? 0}`;
}

/** Người này bận gì trong những ngày của chuyến. Rỗng là rảnh. */
export function busyWith(db: Db, all: Visit[], person: string, v: Trip): string {
  if (!v.from) return '';
  const other = all.find(x => x.id !== v.id && x.from && x.from <= v.to && x.to >= v.from && !(v.project && x.project === v.project) && x.people.some(c => c.person === person));
  if (other) return other.title;
  const off = db.assignments.find(a => a.person === person && a.date >= v.from && a.date <= v.to && (a.kind === 'nghi' || a.kind === 'dihoc'));
  return off ? L.KINDS[off.kind].label : '';
}

/** Dự án có mốc khảo sát mà chưa chuyến nào khác nhận. */
export const canSurvey = (db: Db, project: string, trip: string) => !!db.projects.find(p => p.id === project)?.milestones.some(m => L.kindOf(m) === 'khaosat')
  && !db.trips.some(t => t.survey && t.project === project && t.id !== trip);
export const surveyOpen = (db: Db, project: string) => !!db.projects.find(p => p.id === project)?.milestones.some(m => L.kindOf(m) === 'khaosat' && !m.plan && !m.done);

const setSurvey = (db: Db, project: string, from: string, to: string): Db => ({
  ...db, projects: db.projects.map(p => (p.id !== project ? p : {
    ...p, milestones: p.milestones.map(m => {
      if (L.kindOf(m) !== 'khaosat') return m;
      const { from: _, ...rest } = m;
      return { ...rest, ...(from && from !== to ? { from } : {}), plan: to, done: m.done && to };
    }),
  })),
});
const without = (db: Db, v: Visit): Db => (v.source === 'days' ? { ...db, assignments: db.assignments.filter(a => !v.rows.includes(a.id)) } : v.source === 'trip' ? { ...db, trips: db.trips.filter(t => t.id !== v.id) } : db);

/** Lưu một chuyến. Chuyến suy ra từ mốc hoặc từ lịch theo ngày thì thành chuyến thật, không để lại bản cũ. */
export function saveTrip(db: Db, old: Visit | null, next: Trip, id: () => string): Db {
  const { source: _, rows: __, ...t } = next as Visit;
  const kept = old?.source === 'trip' && db.trips.some(x => x.id === old.id);
  const trip: Trip = { ...t, id: kept ? old.id : id(), title: t.title.trim(), place: t.place.trim(), people: t.people.map(c => ({ ...c, role: c.role.trim() })), ...(t.from ? { month: '' } : { from: '', to: '' }) };
  let out = kept ? { ...db, trips: db.trips.map(x => (x.id === trip.id ? trip : x)) } : old ? { ...without(db, old), trips: [...db.trips, trip] } : { ...db, trips: [...db.trips, trip] };
  // Gỡ khỏi mốc hoặc đổi sang dự án khác thì mốc của dự án cũ giữ nguyên ngày.
  const now = db.projects.find(p => p.id === trip.project), m = now?.milestones.find(x => L.kindOf(x) === 'khaosat');
  if (trip.survey && m) {
    const at = m.done || m.plan ? L.extent(m) : { from: '', to: '' };
    if (at.from !== trip.from || at.to !== trip.to) out = setSurvey(out, trip.project, trip.from, trip.to);
  }
  return out;
}
/** Xoá chuyến khảo sát thì mốc của dự án cũng bỏ ngày, nếu không chuyến sẽ hiện lại. Mốc đã xong thì giữ. */
export function removeTrip(db: Db, v: Visit): Db {
  const out = without(db, v), p = db.projects.find(x => x.id === v.project);
  return v.survey && p?.milestones.some(m => L.kindOf(m) === 'khaosat' && !m.done && m.plan) ? setSurvey(out, v.project, '', '') : out;
}
/** Dời chuyến sang ngày khác, và đổi người `swap[0]` thành `swap[1]` nếu có. Mốc của dự án mà chỉ dời ngày thì không cần thêm chuyến. */
export function moveTrip(db: Db, v: Visit, from: string, swap: [string, string] | null, id: () => string): Db {
  const to = L.addDays(from, v.from ? L.diffDays(v.from, v.to) : 0);
  const change = swap && swap[0] !== swap[1] && !v.people.some(c => c.person === swap[1]);
  if (!change && from === v.from) return db;
  if (!change && v.source === 'step') return setSurvey(db, v.project, from, to);
  const people = !change ? v.people : swap[0] ? v.people.map(c => (c.person === swap[0] ? { ...c, person: swap[1] } : c)) : [...v.people, { person: swap[1], role: '' }];
  return saveTrip(db, v, { ...v, from, to, month: '', people }, id);
}
/** Ô của từng người trong lịch theo người. */
export const daysOf = (all: Visit[], start: string, end: string): Assignment[] =>
  L.tripWork(all.filter(v => v.from && v.from <= end && v.to >= start)).filter(a => a.date >= start && a.date <= end);
