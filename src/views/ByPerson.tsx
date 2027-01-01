import { useMemo, type CSSProperties } from 'react';
import '../schedule.css';
import { dayMenu } from '../actions';
import { plain } from '../customers';
import * as L from '../logic';
import { openMenu } from '../menu';
import { newId, update, useAccess, useStore } from '../store';
import { holidayOn, initials, inUnit, isOff, lookOf, settingsOf, unitName, workName, workShort } from '../settings';
import { lanes } from '../timeline';
import { useDrag } from '../drag';
import { daysOf, freshVisit, isVisit, moveTrip, stateOf, toneOf, visitsOf, workNames, type Visit } from '../trips';
import type { Assignment } from '../types';
import { usePeek } from './Peek';
import { openTrip, whenOf } from './TripForm';
import { briefName, dm, useNowShown, useSweep, wd } from '../ui';
import type { ViewProps } from './Schedule';

export function ByPerson({ span: { start, end }, find = '', unit = '', open }: Omit<ViewProps, 'open'> & Partial<Pick<ViewProps, 'open'>>) {
  const access = useAccess();
  const { db, others } = useStore();
  const now = L.today(), s = settingsOf(db);
  // Quét chuột qua nhiều ngày của một người để phân công cả đoạn.
  const { span, start: grab, over } = useSweep((a, b) => {
    const [person, x] = a.split('|'), y = b.split('|')[1];
    open?.({ people: [person], from: x < y ? x : y, to: x < y ? y : x });
  });
  const swept = (person: string, d: string) => {
    if (!span || !span[0].startsWith(person + '|')) return false;
    const [x, y] = span.map(s => s.split('|')[1]).sort();
    return d >= x && d <= y;
  };
  const days = L.range(start, end), tight = days.length > 14;
  const words = plain(find.trim());
  const visits = useMemo(() => visitsOf(db, others), [db, others]);
  const trips = useMemo(() => new Map(visits.map(v => [v.id, v])), [visits]);
  /** Chuyến đi, kể cả mốc khảo sát và lịch hiện trường xếp theo ngày, rồi tới các việc khác. */
  const work = useMemo(() => [...daysOf(visits, start, end, s), ...db.assignments.filter(a => a.date >= start && a.date <= end && !isVisit(a))], [db.assignments, visits, start, end, s]);
  const tripOf = (a: Assignment): Visit | undefined => (L.isTrip(a) ? trips.get(L.tripId(a)) : undefined);
  // Kéo thanh chuyến đi: ngang là dời ngày, sang dòng khác là đổi người.
  /** Người đã nghỉ việc không nhận chuyến của người khác. */
  const takes = (row: string, person: string) => row === person || !!db.people.find(p => p.id === row)?.active;
  const { live, grab: lift, dragged } = useDrag<{ v: Visit; person: string }>(({ v, person }, from, to) => { if (from && takes(to.row, person)) update(d => { const now = freshVisit(d, others, v); return now ? moveTrip(d, now, L.addDays(v.from, L.diffDays(from.day, to.day)), [person, to.row], () => newId('c')) : d; }); });
  const landing = (person: string, d: string) => {
    if (!live?.to || !live.from || live.to.row !== person || !takes(person, live.item.person)) return false;
    const at = L.addDays(live.item.v.from, L.diffDays(live.from.day, live.to.day));
    return d >= at && d <= L.addDays(at, L.diffDays(live.item.v.from, live.item.v.to));
  };
  const busy = new Set(work.map(a => a.person));
  const people = db.people.filter(p => (unit ? inUnit(s, p, unit) : p.dept === 'KT' || busy.has(p.id)) && (plain(p.name).includes(words) || (!!words && plain(unitName(s, p)).includes(words))) && ((p.active && access.sees(p.id)) || busy.has(p.id)));
  const bad = useMemo(() => new Set(L.conflicts(db).map(c => c.person + c.date)), [db]);
  const cells = useMemo(() => L.groupBy(work, a => a.person + a.date), [work]);
  const at = (person: string, d: string): Assignment[] => cells.get(person + d) ?? [];
  const company = (id: string) => (db.projects.find(p => p.id === id) ?? others.find(p => p.id === id))?.company ?? '';
  const nameOf = (a: Assignment) => tripOf(a)?.title ?? company(a.project);
  const brief = (a: Assignment) => briefName(nameOf(a));
  /** Cùng một việc nhiều ngày liền thì vẽ thành một thanh, bắt đầu ở ngày đầu tiên. Các thanh trùng ngày nằm ở làn khác nhau. */
  const bars = (person: string) => {
    const list: { a: Assignment; from: number; to: number }[] = [];
    days.forEach((d, i) => at(person, d).forEach(a => {
      const same = list.find(b => b.to === i - 1 && b.a.kind === a.kind && b.a.work === a.work && b.a.project === a.project && tripOf(b.a) === tripOf(a));
      if (same) same.to = i; else list.push({ a, from: i, to: i });
    }));
    const lane = lanes(list.map(b => ({ left: b.from, right: b.to + 1 })));
    return list.map((b, i) => ({ ...b, lane: lane[i] }));
  };
  const peek = usePeek(), short = (id: string) => db.people.find(p => p.id === id)?.short;
  const about = (items: Assignment[], isBad: boolean) => items.length > 0 && <>
    {items.map(a => {
      const v = tripOf(a);
      return <div key={a.id}><b>{nameOf(a) || workName(s, a)}</b>{v ? <>
        <p>{[workNames(v, s), whenOf(v)].filter(Boolean).join(', ')}</p>{v.place && <p>{v.place}</p>}
        <p>{v.people.map(c => short(c.person)).filter(Boolean).join(', ')}</p>{!v.firm && <p>Dự kiến</p>}
      </> : nameOf(a) && <p>{workName(s, a)}</p>}</div>;
    })}
    {isBad && <div><p className="red">Trùng lịch</p></div>}
  </>;
  const active = people.filter(p => (unit || p.dept === 'KT') && p.active && access.sees(p.id));
  const free = (d: string) => active.filter(p => at(p.id, d).every(a => a.kind === 'trong') && !L.restsOf(db, p.id).get(d)?.whole).length;
  const box = useNowShown(start + end);
  const side = (d: string) => (isOff(s, d) ? 'sun ' : '') + (L.weekday(d) === 1 ? 'mon ' : '') + (d === now ? 'today ' : '');
  return (
    <div className="scroll" ref={box} tabIndex={0} role="region" aria-label="Lịch điều phối theo người">
      <table className={`plan runs${tight ? ' tight' : ''}${live ? ' dragging' : ''}`}>
        <thead><tr><th className="name">{people.some(p => p.dept !== 'KT') ? 'Họ tên' : s.tech}</th>
          {days.map(d => <th key={d} title={holidayOn(s, d) || undefined} className={side(d) + (d === now ? 'now' : '')}>{wd(d)}<small>{tight ? Number(d.slice(8)) : dm(d)}</small></th>)}
        </tr></thead>
        <tbody>
          {open && access.edit && !words && <tr className="free"><th className="name" scope="row">Còn trống</th>
            {days.map(d => { const n = free(d); return <td key={d} className={side(d)}><button type="button" className={isOff(s, d) ? 'off' : n ? '' : 'none'} aria-label={`${dm(d)}: ${n} người còn trống`} onClick={() => open({ people: [], from: d, to: d })}>{n}</button></td>; })}</tr>}
          {people.map(p => {
            const row = bars(p.id), rows = Math.max(1, ...row.map(b => b.lane + 1));
            return (
            <tr key={p.id} className={rows > 1 ? 'stacked' : ''} style={{ '--lanes': rows } as CSSProperties}>
              <th className="name" scope="row" data-person={p.id}>{p.name}</th>
              {days.map((d, i) => {
                const items = at(p.id, d), isBad = bad.has(p.id + d) || items.some((a, k) => L.isTrip(a) && L.onTrip(s, a) && items.slice(k + 1).some(b => L.isTrip(b) && L.onTrip(s, b) && !(a.project && a.project === b.project)));
                const said = items.map(a => (tripOf(a) ? `${a.label}: ${nameOf(a)}` : `${workName(s, a)} ${nameOf(a)}`)).join(', ') || 'trống';
                const chip = (a: Assignment, days: number, lane: number) => {
                  const v = tripOf(a), place = rows > 1 ? { gridRow: lane + 1 } : {};
                  if (v) return (
                    // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- bàn phím: phím Menu ở ô này, trong đó có mục mở chuyến
                    <span key={a.id} data-trip={v.id} className={`chip go ${toneOf(v, s)} s-${stateOf(v, now)}${days > 1 ? ' long' : ''}${live?.item.v.id === v.id ? ' held' : ''}`} style={{ width: `calc(${days * 100}% + ${(days - 1) * 5}px)`, ...place }}
                      onPointerDown={e => { if (open && access.edit) lift(e, { v, person: p.id }); }} onClick={e => { if (!open) return; e.stopPropagation(); if (!dragged()) openTrip(v); }}>{tight && days < 2 ? initials(brief(a)) : brief(a)}</span>
                  );
                  return (
                  <span key={a.id} className={`chip ${lookOf(s, a)}${days > 1 ? ' long' : ''}`} style={{ width: `calc(${days * 100}% + ${(days - 1) * 5}px)`, ...(rows > 1 ? { gridRow: lane + 1 } : {}) }}><b>{workShort(s, a)}</b>{(!tight || days > 1) && brief(a)}</span>
                  );
                };
                return (
                  <td key={d} data-day={d} data-row={p.id} onContextMenu={e => open && openMenu(e, `${p.name}, ${wd(d)} ${dm(d)}`, dayMenu(db, access, p, d, items.flatMap(a => tripOf(a) ?? [])))}
                    className={side(d) + (isBad ? 'clash' : '') + (swept(p.id, d) ? ' swept' : '') + (landing(p.id, d) ? ' over' : '')}
                    onPointerEnter={() => over(`${p.id}|${d}`)} onPointerLeave={peek.hide}
                    onPointerOver={e => { const bar = (e.target as Element).closest('[data-trip]'); peek.point(e, bar ?? e.currentTarget, () => about(bar ? items.filter(a => tripOf(a)?.id === bar.getAttribute('data-trip')) : items, isBad)); }}>
                    <button type="button" disabled={!open} onPointerDown={e => { if (access.edit && p.active) grab(e, `${p.id}|${d}`); }} aria-label={`${p.name} ${dm(d)}: ${said}${isBad ? ', trùng lịch' : ''}`}
                      onClick={() => open?.({ people: [p.id], from: d, to: d })}>
                      {row.filter(b => b.from === i).map(b => chip(b.a, b.to - b.from + 1, b.lane))}
                    </button>
                  </td>
                );
              })}
            </tr>
            );
          })}
          {!people.length && <tr><td colSpan={days.length + 1}>{words || unit ? 'Không có ai khớp' : 'Chưa có ai'}</td></tr>}
        </tbody>
      </table>
      {peek.card}
    </div>
  );
}
