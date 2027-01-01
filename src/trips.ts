// Lịch công tác: mỗi chuyến đi là một dòng, có thể kéo dài nhiều ngày và gồm nhiều người.
import { same } from './changes';
import * as L from './logic';
import { goersOf, hueOf, markOfStep, workName, settingsOf, stepLook, worksOf } from './settings';
import type { Assignment, Db, Gear, Milestone, Project, Settings, Site, Trip } from './types';

/** Một chuyến trên lịch. `trip` là chuyến đã nhập, `step` suy ra từ mốc được gán loại chấm công, `days` gộp từ lịch xếp theo ngày. */
export interface Visit extends Trip { source: 'trip' | 'step' | 'days'; /** Các dòng lịch theo ngày của `days`. */ rows: string[] }
export type State = 'done' | 'firm' | 'plan';

export const blankTrip = (day: string, people: string[] = []): Visit => ({
  id: '', project: '', survey: false, step: '', title: '', place: '', from: day, to: day, month: '', firm: false, people: people.map(person => ({ person, role: '' })), works: [], gear: [], source: 'trip', rows: [],
});
/** Địa chỉ thường kết thúc bằng tỉnh, thành phố. */
export const placeOf = (address: string) => address.split(',').at(-1)!.trim();

/** Dòng lịch theo ngày được gộp vào chuyến đi. */
export const isVisit = (a: Assignment) => !!a.project && (a.kind === 'khaosat' || a.kind === 'hientruong');

export function visitsOf(db: Db, others: Site[] = []): Visit[] {
  const sites: (Site | Project)[] = [...db.projects, ...others];
  const out: Visit[] = db.trips.map(t => ({ ...L.tripAt(t, sites), gear: t.gear ?? [], source: 'trip', rows: [] })); // máy chưa nâng cấp database thì chuyến chưa có gear
  const s = settingsOf(db), manual = db.assignments.filter(isVisit), ids = new Set<string>();
  for (const { p, m } of L.openSteps(sites, db.trips, db.assignments, s)) {
    const step = L.boundKey(m), survey = step === 'khaosat', { from, to } = L.extent(m);
    const people = goersOf(s, p, m).map(person => ({ person, role: '' }));
    let id = `moc-${p.id}${m.key === 'khaosat' ? '' : `-${m.key}`}`;
    if (ids.has(id)) id += `-${from}`; // dự án không được xem thì các mốc khảo sát của nó cùng một khoá
    ids.add(id);
    out.push({ id, project: p.id, survey, step: survey ? '' : step, title: p.company, place: 'address' in p ? placeOf(p.address) : '', from, to, month: '', firm: !!m.done, people, works: survey ? ['khaosat'] : [], gear: [], source: 'step', rows: [] });
  }
  const title = new Map(sites.map(p => [p.id, p]));
  for (const list of L.groupBy(manual, a => `${a.project}|${a.kind}|${a.work ?? ''}`).values()) {
    let last: Visit | undefined, crew = '';
    for (const [date, items] of [...L.groupBy(list, a => a.date)].sort((a, b) => a[0].localeCompare(b[0]))) {
      const people = [...new Set(items.map(a => a.person))], key = [...people].sort().join('|');
      if (last && crew === key && L.addDays(last.to, 1) === date) { last.to = date; last.rows.push(...items.map(a => a.id)); continue; }
      const p = title.get(items[0].project);
      crew = key;
      last = { ...blankTrip(date, people), id: `ngay-${items[0].id}`, project: items[0].project, title: p?.company ?? 'Dự án khác', place: p && 'address' in p ? placeOf(p.address) : '', firm: true, works: [items[0].work || items[0].kind], source: 'days', rows: items.map(a => a.id) };
      out.push(last);
    }
  }
  return out;
}

export const stateOf = (v: Trip, now: string): State => (!v.firm ? 'plan' : v.to && v.to < now ? 'done' : 'firm');
/** Thả chuyến vào nhóm `to` trong danh sách thì nó nằm ở nhóm nào, null là không chuyển được. Chuyến chính thức đã qua ngày luôn là đã thực hiện. */
export function landing(v: Trip, to: State, now: string): State | null {
  if (to === 'plan') return v.firm ? 'plan' : null;
  if (v.firm) return null;
  const at = stateOf({ ...v, firm: true }, now);
  return to === 'done' && at !== 'done' ? null : at;
}
/** Việc của chuyến: theo loại việc đã chọn, không có thì theo mốc mà chuyến gắn vào. */
const looks = (v: Trip, s: Settings): { name: string; color: number }[] => {
  const list = worksOf(s).filter(w => v.works.includes(w.key)).map(w => ({ name: w.name, color: hueOf(w) }));
  return list.length || !L.boundTo(v) ? list : [stepLook(s, { key: L.boundTo(v) })];
};
export const workNames = (v: Trip, s: Settings) => looks(v, s).map(w => w.name).filter(Boolean).join(' + ');
/** Lớp màu: một loại việc thì theo màu của nó, nhiều loại thì chung một màu. */
export const toneOf = (v: Trip, s: Settings) => { const list = looks(v, s); return list.length > 1 ? 'w-many' : `w-${list[0]?.color ?? 0}`; };

/** Phải có mặt ở nơi khác. Mốc hay việc làm tại công ty thì làm kèm việc khác được. */
const isOut = (s: Settings, v: Trip) => L.markOfTrip(s, v).base === 'di';
/** Người này bận gì trong những ngày của chuyến. Rỗng là rảnh. `guess`: người đi mới suy ra từ mốc nên không so với bảng công, như findConflicts. */
export function busyWith(db: Db, all: Visit[], person: string, v: Trip, guess = false): string {
  if (!v.from) return '';
  const s = settingsOf(db), out = isOut(s, v), other = out && all.find(x => x.from && x.from <= v.to && x.to >= v.from && x.id !== v.id && !(v.project && x.project === v.project) && x.people.some(c => c.person === person) && isOut(s, x));
  if (other) return other.title;
  const off = db.assignments.find(a => a.person === person && a.date >= v.from && a.date <= v.to && (a.kind === 'nghi' || (out && (a.kind === 'dihoc' || (!isVisit(a) && a.project !== v.project && L.onTrip(s, a))))));
  if (off) return workName(s, off);
  if (out && !guess) for (const [d, rest] of L.restsOf(db, person)) if (d >= v.from && d <= v.to) return rest.name;
  return '';
}

/** Các mốc chưa chuyến nào khác nhận. */
function unclaimed(db: Db, p: Project, trip: string): Milestone[] {
  const used = new Set(db.trips.filter(t => t.project === p.id && t.id !== trip).map(t => L.stepOf(p, t)));
  return p.milestones.filter(m => !used.has(m));
}
/** Các mốc của dự án mà chuyến này gắn được: mốc phải lên lịch và chưa chuyến nào khác nhận. `open` là mốc chưa có ngày và chưa xong. `now` là chuyến đang mở, để mốc nó đang gắn đứng trước. `at` là chuyến theo những gì đang nhập: nhiều mốc cùng khoá thì gọi tên đúng mốc sẽ đổi ngày khi lưu. */
export function freeSteps(db: Db, project: string, trip: string, now?: Trip, at?: Trip): { key: string; name: string; open: boolean }[] {
  const s = settingsOf(db), p = db.projects.find(x => x.id === project), own = p && now?.project === project ? L.stepOf(p, now) : undefined;
  const all = p ? unclaimed(db, p, trip) : [], hit = (m: Milestone) => m === own || (!!at && (!own || L.boundKey(own) !== L.boundKey(m)) && m === pickStep(all, L.boundKey(m), at));
  const list = all.filter(m => markOfStep(s, m)).sort((a, b) => Number(b === own) - Number(a === own) || Number(hit(b)) - Number(hit(a)) || Number(!b.plan && !b.done) - Number(!a.plan && !a.done))
    .map(m => ({ key: L.boundKey(m), name: [m.name, p?.products.find(x => x.id === m.product)?.name].filter(Boolean).join(', '), open: !m.plan && !m.done }));
  return list.filter((x, i) => list.findIndex(y => y.key === x.key) === i);
}
export const bind = (key: string): Pick<Trip, 'survey' | 'step'> => ({ survey: key === 'khaosat', step: key === 'khaosat' ? '' : key });

/** Các mốc cùng khoá, cùng ngày hiện thành một chuyến, xem openSteps, nên chuyến đó đổi ngày thì cả nhóm đổi. Chuyến khác cũng đang gắn vào những ngày này thì mỗi chuyến một mốc. */
function asOne(db: Db, p: Project, m: Milestone, v: Trip): Milestone[] {
  if (db.trips.some(t => t.id !== v.id && t.project === p.id && L.stepOf(p, t) === m)) return [m];
  return p.milestones.filter(x => x === m || ((x.plan || x.done) && L.boundKey(x) === L.boundKey(m) && same(L.extent(x), L.extent(m))));
}
const setDays = (db: Db, project: string, steps: Milestone[], from: string, to: string): Db => ({
  ...db, projects: db.projects.map(p => (p.id !== project ? p : {
    ...p, milestones: p.milestones.map(m => {
      if (!steps.includes(m)) return m;
      const { from: _, ...rest } = m;
      return { ...rest, ...(from && from !== to ? { from } : {}), plan: to, done: m.done && to <= L.today() ? to : '' }; // dời mốc đã xong sang ngày sau thì là chưa xong
    }),
  })),
});
/** Bỏ dòng chưa gõ tên, gộp các dòng trùng tên, số lượng là số nguyên từ 1 đến 999. */
export function cleanGear(list: Gear[]): Gear[] {
  const out: Gear[] = [];
  for (const g of list) {
    const name = g.name.trim().replace(/\s+/g, ' ').slice(0, 100), count = Math.min(999, Math.max(1, Math.round(Number(g.count) || 1)));
    if (!name) continue;
    const same = out.find(x => x.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi'));
    if (same) same.count = Math.min(999, same.count + count); else if (out.length < 100) out.push({ name, count });
  }
  return out;
}
/** Tên thiết bị đã dùng ở các chuyến trước, dùng nhiều đứng trước, để chọn nhanh. */
export function gearNames(trips: Trip[]): string[] {
  const n = new Map<string, number>();
  for (const t of trips) for (const g of t.gear ?? []) n.set(g.name, (n.get(g.name) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi')).map(x => x[0]);
}
export const gearText = (list: Gear[]) => list.map(g => (g.count > 1 ? `${g.name} (${g.count})` : g.name)).join(', ');

const without = (db: Db, v: Visit): Db => (v.source === 'days' ? { ...db, assignments: db.assignments.filter(a => !v.rows.includes(a.id)) } : v.source === 'trip' ? { ...db, trips: db.trips.filter(t => t.id !== v.id) } : db);

/** Khảo sát xếp theo ngày đang che đúng những ngày của mốc khảo sát. Thành chuyến thì phải gắn với mốc, nếu không mốc hiện lại thành chuyến thứ hai. */
function standsIn(db: Db, old: Visit, next: Trip): boolean {
  if (old.source !== 'days' || !old.works.includes('khaosat') || L.boundTo(next) || next.project !== old.project) return false;
  const p = db.projects.find(x => x.id === old.project), m = p && L.stepAt(p, 'khaosat', old), at = m && L.extent(m);
  return !!at && at.from === old.from && at.to === old.to && unclaimed(db, p, old.id).includes(m);
}
/** Mốc cho chuyến vừa gắn: mốc chưa có ngày trước, không thì mốc gần ngày đi nhất. */
const pickStep = (milestones: Milestone[], key: string, t: Trip) => milestones.find(m => L.boundKey(m) === key && !m.plan && !m.done) ?? L.stepAt({ milestones }, key, t);
/** Lưu một chuyến. Chuyến suy ra từ mốc hoặc từ lịch theo ngày thì thành chuyến thật, không để lại bản cũ. */
export function saveTrip(db: Db, old: Visit | null, next: Trip, id: () => string): Db {
  const { source: _, rows: __, ...rest } = next as Visit, stands = !!old && standsIn(db, old, next), t = { ...rest, ...(stands ? bind('khaosat') : {}) };
  const kept = old?.source === 'trip' && db.trips.some(x => x.id === old.id);
  const trip: Trip = { ...t, id: kept ? old.id : id(), title: t.title.trim(), place: t.place.trim(), people: t.people.map(c => ({ ...c, role: c.role.trim() })), gear: cleanGear(t.gear ?? []), ...(t.from ? { month: '' } : { from: '', to: '' }) };
  let out = kept ? { ...db, trips: db.trips.map(x => (x.id === trip.id ? trip : x)) } : old ? { ...without(db, old), trips: [...db.trips, trip] } : { ...db, trips: [...db.trips, trip] };
  // Gỡ khỏi mốc hoặc đổi sang dự án khác thì mốc của dự án cũ giữ nguyên ngày.
  const now = db.projects.find(p => p.id === trip.project), key = L.boundTo(trip), same = old?.project === trip.project && (stands || L.boundTo(old) === key) ? old : undefined;
  const m = now && key ? (same ? L.stepAt(now, key, same) : pickStep(unclaimed(db, now, trip.id), key, trip) ?? L.stepAt(now, key, trip)) : undefined;
  if (m) {
    const at = m.done || m.plan ? L.extent(m) : { from: '', to: '' };
    if (at.from !== trip.from || at.to !== trip.to) out = setDays(out, trip.project, same ? asOne(db, now!, m, same) : [m], trip.from, trip.to);
  }
  return out;
}
/** Xoá chuyến gắn với mốc thì mốc của dự án cũng bỏ ngày, nếu không chuyến sẽ hiện lại. Mốc đã xong thì giữ. */
export function removeTrip(db: Db, v: Visit): Db {
  const out = without(db, v), p = db.projects.find(x => x.id === v.project), m = p && L.stepAt(p, L.boundTo(v), v);
  return p && m && !m.done && m.plan ? setDays(out, v.project, asOne(db, p, m, v).filter(x => !x.done), '', '') : out;
}
/** Mốc đã xong giữ ngày, nên xoá chuyến của nó, hoặc chuyến khảo sát đang đứng thay nó, thì lịch dựng lại một chuyến với người của dự án, mất người đi đã nhập. Chuyến như vậy chỉ sửa, không xoá. */
export function staysOn(db: Db, others: Site[], v: Visit): boolean {
  const finished = (d: Db) => visitsOf(d, others).filter(x => x.project === v.project && x.source === 'step' && x.firm).map(x => [x.step, x.from, x.to].join()), before = finished(db);
  return !!v.project && ((v.source === 'step' && v.firm) || finished(removeTrip(db, v)).some(x => !before.includes(x)));
}
/** Dời chuyến sang ngày khác, và đổi người `swap[0]` thành `swap[1]` nếu có. Mốc của dự án mà chỉ dời ngày thì không cần thêm chuyến. */
export function moveTrip(db: Db, v: Visit, from: string, swap: [string, string] | null, id: () => string): Db {
  const to = L.addDays(from, v.from ? L.diffDays(v.from, v.to) : 0);
  const change = swap && swap[0] !== swap[1] && !v.people.some(c => c.person === swap[1]);
  if (!change && from === v.from) return db;
  if (!change && v.source === 'step') { const p = db.projects.find(x => x.id === v.project), m = p && L.stepAt(p, L.boundTo(v), v); return p && m ? setDays(db, p.id, asOne(db, p, m, v), from, to) : db; }
  const people = !change ? v.people : swap[0] ? v.people.map(c => (c.person === swap[0] ? { ...c, person: swap[1] } : c)) : [...v.people, { person: swap[1], role: '' }];
  return saveTrip(db, v, { ...v, from, to, month: '', people }, id);
}
/** Chuyến đúng như lúc này, vì trong lúc đang kéo thì máy khác có thể vừa sửa hoặc xoá nó. */
export const freshVisit = (db: Db, others: Site[], v: Visit) => visitsOf(db, others).find(x => x.id === v.id);
/** Mốc bị xoá, bỏ ngày hay đổi khoá thì chuyến gắn với nó giữ những ngày đang hiện, không quay về ngày cũ đã ghi lúc thêm chuyến.
    Dự án có nhiều mốc khảo sát thì chuyến đi theo đúng mốc của nó, không nhảy sang mốc khác. */
export function keepTrips(trips: Trip[], before: Project, after: Project): Trip[] {
  const alike = (a: Milestone, b: Milestone) => same(L.extent(a), L.extent(b));
  return trips.map(t => {
    if (t.project !== before.id || !L.boundTo(t)) return t;
    const was = L.tripAt(t, [before]), key = L.boundTo(was), own = L.stepOf(before, t), at = L.extentOf(before, key, t);
    if (!own || !at) return t;
    if (L.extentOf(after, key, t)) {
      // Tách hay gộp sản phẩm thì mốc đổi khoá, nên so cả ngày để biết chuyến có bị sang mốc khác không.
      const next = L.stepOf(after, t)!, other = next.key !== own.key && before.milestones.some(m => m !== own && L.boundKey(m) === key && (m.key === next.key || alike(m, next)));
      if (!other) return t;
      const kept = after.milestones.find(m => m.key === own.key && (m.plan || m.done));
      return { ...t, ...(kept ? L.extent(kept) : { ...at, ...bind('') }), month: '' };
    }
    const kind = L.kindOf(own), moved = kind === 'khaosat' ? undefined : after.milestones.find(m => !m.product && L.kindOf(m) === kind && alike(m, own));
    return { ...t, ...at, month: '', ...(moved ? { step: moved.key } : {}) };
  });
}
/** Sửa một dự án. `trips` là người dùng được sửa chuyến, xem keepTrips. */
export function swapProject(db: Db, id: string, change: (p: Project) => Project, trips: boolean): Db {
  const was = db.projects.find(p => p.id === id);
  if (!was) return db;
  const now = change(was);
  return { ...db, projects: db.projects.map(p => (p === was ? now : p)), ...(trips ? { trips: keepTrips(db.trips, was, now) } : {}) };
}
/** Việc theo ngày tính là đi công tác mà không thuộc chuyến nào, như Di chuyển. Ngày đi ở Nhân sự cũng kể những việc này. */
export const movesOf = (db: Db, start: string, end: string, s: Settings): Assignment[] => db.assignments.filter(a => a.date >= start && a.date <= end && !isVisit(a) && L.onTrip(s, a));
/** Ô của từng người trong lịch theo người. */
export const daysOf = (all: Visit[], start: string, end: string, s: Settings): Assignment[] =>
  L.tripWork(all.filter(v => v.from && v.from <= end && v.to >= start), s).filter(a => a.date >= start && a.date <= end);
