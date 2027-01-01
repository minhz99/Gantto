import { useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import '../trips.css';
import { plain } from '../customers';
import { useDrag } from '../drag';
import * as L from '../logic';
import type { Span } from '../period';
import { holidayOn, hueOf, inUnit, isOff, jobsOf, markOfStep, recentOf, settingsOf, stepLook, worksOf } from '../settings';
import { newId, update, updateSaying, useAccess, useStore } from '../store';
import { lanes } from '../timeline';
import { blankTrip, busyWith, freshVisit, gearText, landing, moveTrip, saveTrip, stateOf, toneOf, visitsOf, workNames, type State, type Visit } from '../trips';
import { briefName, dm } from '../ui';
import { leadsOf } from '../units';
import { openTrip, whenOf } from './TripForm';

const GROUPS: [State, string][] = [['done', 'Đã thực hiện'], ['firm', 'Kế hoạch chính thức'], ['plan', 'Kế hoạch dự kiến']];

/** Mọi chuyến kèm người bị trùng lịch, lọc theo chữ tìm. */
export function useVisits(find: string, unit = '') {
  const { db, others } = useStore();
  const all = useMemo(() => visitsOf(db, others), [db, others]);
  const bad = useMemo(() => new Map(all.map(v => [v.id, new Set(v.people.filter(c => busyWith(db, all, c.person, v, v.source === 'step')).map(c => c.person))])), [db, all]);
  const names = useMemo(() => new Map(db.people.map(p => [p.id, p])), [db.people]);
  const words = plain(find.trim());
  const s = settingsOf(db), mine = unit ? all.filter(v => v.people.some(c => { const p = names.get(c.person); return p && inUnit(s, p, unit); })) : all;
  const shown = words ? mine.filter(v => plain([v.title, v.place, ...v.people.map(c => names.get(c.person)?.name ?? '')].join(' ')).includes(words)) : mine;
  /** Đang tìm hoặc lọc mà trong khoảng ngày này không có gì để vẽ. */
  const none = (from: string, to: string) => (!!words || !!unit) && !shown.some(v => !v.from || (v.from <= to && v.to >= from));
  return { db, shown, bad, names, none };
}
type Names = ReturnType<typeof useVisits>['names'];
export const crew = (v: Visit, names: Names, bad?: Set<string>) => v.people.flatMap(c => {
  const p = names.get(c.person);
  return p ? [<span key={c.person} className={bad?.has(c.person) ? 'red' : ''}>{p.short}{c.role && ` (${c.role})`}</span>] : [];
}).flatMap((x, i): ReactNode[] => (i ? [', ', x] : [x]));

/** Như `crew` cho danh sách: người phụ trách dự án in đậm, vai trò trong chuyến chỉ hiện khi rê chuột. */
const party = (v: Visit, names: Names, leads: string[], bad?: Set<string>) => v.people.flatMap(c => {
  const p = names.get(c.person);
  return p ? [<span key={c.person} title={c.role || undefined} className={`${leads.includes(c.person) ? 'lead' : ''}${bad?.has(c.person) ? ' red' : ''}`}>{p.short}</span>] : [];
}).flatMap((x, i): ReactNode[] => (i ? [', ', x] : [x]));

export const isMine = (v: Visit, me: string) => !!me && v.people.some(c => c.person === me);

/** Các chuyến của tuần bắt đầu từ `w`: chiếm từ ngày thứ `a` tới ngày thứ `b`, nằm ở làn nào. */
export function weekOf(shown: Visit[], w: string) {
  const last = L.addDays(w, 6);
  const list = shown.filter(v => v.from && v.from <= last && v.to >= w).map(v => ({ v, a: Math.max(0, L.diffDays(w, v.from)), b: Math.min(6, L.diffDays(w, v.to)) })).sort((x, y) => x.a - y.a || y.b - x.b);
  const lane = lanes(list.map(x => ({ left: x.a, right: x.b + 1 })));
  return { list: list.map((x, i) => ({ ...x, lane: lane[i] })), count: Math.max(0, ...lane.map(n => n + 1)) };
}

const press = (run: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(); } };

/** `others` là kèm các việc không phải chuyến đi, cho lịch theo người. */
export function Legend({ others }: { others?: boolean }) {
  const { db } = useStore(), { me } = useAccess(), s = settingsOf(db);
  const steps = s.steps.filter(x => x.key !== 'khaosat' && markOfStep(s, x)).map(x => ({ key: `moc-${x.key}`, ...stepLook(s, x) }));
  return <p className="legend">
    {[...worksOf(s).map(w => ({ ...w, color: hueOf(w) })), ...steps].map(w => <span key={w.key}><i className={`w-${w.color}`} />{w.name}</span>)}<span><i className="w-many" />Nhiều việc</span>
    <span><i className="s-done" />Đã đi</span><span><i className="s-firm" />Chính thức</span><span><i className="s-plan" />Dự kiến</span>{me && <span><i className="s-mine" />Có tôi</span>}
    {others && jobsOf(s).filter(j => !j.off && j.key !== 'khaosat' && j.key !== 'hientruong').map(j => <span key={j.key}><i className={'k-' + j.key} />{j.name}</span>)}</p>;
}

export const NoTrip = () => <p className="empty-note">Không có chuyến nào khớp trong khoảng này</p>;
export function TripCalendar({ span: { start, end }, find, unit }: { span: Span; find: string; unit?: string }) {
  const access = useAccess();
  const { db, shown, bad, names, none } = useVisits(find, unit), { others } = useStore();
  const s = settingsOf(db), now = L.today();
  const { live, grab, dragged } = useDrag<Visit>((v, from, to) => update(d => { const now = freshVisit(d, others, v); return now ? moveTrip(d, now, v.from && from ? L.addDays(v.from, L.diffDays(from.day, to.day)) : to.day, null, () => newId('c')) : d; }));
  const target = live?.to && { from: live.item.from && live.from ? L.addDays(live.item.from, L.diffDays(live.from.day, live.to.day)) : live.to.day, days: live.item.from ? L.diffDays(live.item.from, live.item.to) : 0 };
  const over = (d: string) => !!target && d >= target.from && d <= L.addDays(target.from, target.days);
  const undated = shown.filter(v => !v.from).sort((a, b) => a.month.localeCompare(b.month));
  const chip = (v: Visit, cls = '', style?: CSSProperties) => {
    const clash = bad.get(v.id);
    return (
      <div key={v.id} role="button" tabIndex={0} data-trip={v.id} style={style} className={`trip ${toneOf(v, s)} s-${stateOf(v, now)}${clash?.size ? ' bad' : ''}${live?.item.id === v.id ? ' held' : ''}${isMine(v, access.me) ? ' mine' : ''}${cls}`}
        title={[`${v.title}${v.place && `, ${v.place}`}`, whenOf(v), workNames(v, s), v.gear.length ? `Thiết bị: ${gearText(v.gear)}` : ''].filter(Boolean).join('\n')}
        onPointerDown={(e: PointerEvent) => { if (access.edit) grab(e, v); }} onClick={() => { if (!dragged()) openTrip(v); }} onKeyDown={press(() => openTrip(v))}>
        <b>{briefName(v.title)}{v.place && <em> {v.place}</em>}</b><span>{!v.from && `Tháng ${Number(v.month.slice(5))}: `}{crew(v, names, clash)}</span>
      </div>
    );
  };
  const weeks = L.range(start, end).filter(d => L.weekday(d) === 1);
  return (
    <>
      {none(start, end) && <NoTrip />}
      {undated.length > 0 && <div className="trip-tray"><b>Chưa có ngày</b>{undated.map(v => chip(v))}</div>}
      <div className="trip-scroll" tabIndex={0} role="region" aria-label="Lịch công tác">
        <div className={live ? 'trip-cal dragging' : 'trip-cal'}>
          <div className="trip-days">{['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'].map(d => <span key={d}>{d}</span>)}</div>
          {weeks.map(w => {
            const last = L.addDays(w, 6), { list, count } = weekOf(shown, w);
            return (
              <div className="trip-week" key={w} style={{ gridTemplateRows: `28px repeat(${Math.max(1, count)}, auto) 14px` }}>
                {L.range(w, last).map((d, i) => (
                  <button type="button" key={d} data-day={d} disabled={!access.edit} aria-label={`Thêm chuyến ngày ${dm(d)}`} title={holidayOn(s, d) || undefined} style={{ gridColumn: i + 1 }} onClick={() => openTrip(blankTrip(d))}
                    className={`trip-day${isOff(s, d) ? ' off' : ''}${d === now ? ' now' : d < now ? ' past' : ''}${over(d) ? ' over' : ''}`}><span>{!i || d.endsWith('-01') ? dm(d) : Number(d.slice(8))}</span></button>
                ))}
                {list.map(({ v, a, b, lane }) => chip(v, `${v.from < w ? ' cut-l' : ''}${v.to > last ? ' cut-r' : ''}`, { gridColumn: `${a + 1} / ${b + 2}`, gridRow: lane + 2 }))}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

export function TripList({ find, unit }: { find: string; unit?: string }) {
  const access = useAccess();
  const { db, shown, bad, names } = useVisits(find, unit), { others } = useStore();
  const leads = useMemo(() => new Map([...db.projects, ...others].map(p => [p.id, leadsOf(p)])), [db.projects, others]);
  const s = settingsOf(db), now = L.today();
  /** Chuyến đã đi chỉ hiện gần đây, bấm để xem xa hơn. */
  const [older, setOlder] = useState('');
  const first = L.addDays(now, -recentOf(s)), since = older && older < first ? older : first;
  /** Kéo một chuyến sang nhóm khác là đổi giữa dự kiến và chính thức. Chưa có ngày thì mở chuyến để điền. */
  const { live, grab, dragged } = useDrag<Visit>((v, _, { day }) => {
    const at = landing(v, day as State, now);
    if (!at) return;
    if (!v.from) return openTrip(v, { firm: at !== 'plan' });
    updateSaying(`${v.title}: ${GROUPS.find(g => g[0] === at)![1]}`, d => { const now = freshVisit(d, others, v); return now ? saveTrip(d, now, { ...now, firm: at !== 'plan' }, () => newId('c')) : d; });
  });
  const target = live?.to && landing(live.item, live.to.day as State, now);
  const groups = GROUPS.map(([k, name]) => {
    const list = shown.filter(v => stateOf(v, now) === k).sort((a, b) => (a.from || `${a.month}-99`).localeCompare(b.from || `${b.month}-99`));
    const recent = k === 'done' && !find.trim() ? list.filter(v => v.to >= since) : list;
    // Lần bấm kế tiếp lùi 180 ngày tính từ chuyến cũ gần nhất, để lần nào bấm cũng có thêm chuyến.
    const last = list.filter(v => !recent.includes(v)).map(v => v.to).sort().at(-1);
    return { k, name, list: recent, more: list.length - recent.length, next: last ? L.addDays(last, -180) : '' };
  }).filter(g => access.edit || g.list.length || g.more);
  if (!groups.some(g => g.list.length || g.more)) return <p className="empty-note">{find.trim() || unit ? 'Không có chuyến nào khớp' : 'Chưa có chuyến nào'}</p>;
  return <div className={`trip-lists${live ? ' dragging' : ''}`}>{groups.map(g => (
    <section key={g.k} data-day={g.k} className={`panel trip-list${target === g.k ? ' over' : ''}`}>
      <div className="panel-head"><h2 className={`t-${g.k}`}>{g.name}</h2><span className="count-pill">{g.list.length}</span>{g.more > 0 && <button type="button" onClick={() => setOlder(g.next)}>Xem cũ hơn</button>}</div>
      {g.list.length > 0 && <table className="trips"><thead><tr><th>Ngày</th><th>Khách hàng</th><th>Nơi đến</th><th>Người đi</th><th>Loại việc</th></tr></thead>
        <tbody>{g.list.map(v => (
          <tr key={v.id} data-trip={v.id} className={`${isMine(v, access.me) ? 'mine' : ''}${access.edit ? ' movable' : ''}${live?.item.id === v.id ? ' held' : ''}`} onPointerDown={e => { if (access.edit) grab(e, v); }}>
            <td>{whenOf(v)}</td><td><button type="button" className="link" onClick={() => { if (!dragged()) openTrip(v); }}>{v.title}</button></td><td>{v.place}</td><td>{party(v, names, leads.get(v.project) ?? [], bad.get(v.id))}</td>
            <td>{v.works.length > 0 && <span className={`trip-tag ${toneOf(v, s)}`}>{workNames(v, s)}</span>}</td>
          </tr>))}</tbody></table>}
    </section>
  ))}</div>;
}
