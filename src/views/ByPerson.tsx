import { useMemo, type CSSProperties } from 'react';
import '../schedule.css';
import { dayMenu } from '../actions';
import * as L from '../logic';
import { openMenu } from '../menu';
import { useAccess, useStore } from '../store';
import { settingsOf } from '../settings';
import { lanes } from '../timeline';
import type { Assignment } from '../types';
import { dm, useSweep, wd } from '../ui';
import type { ViewProps } from './Schedule';

export function ByPerson({ span: { start, end }, find = '', open }: Omit<ViewProps, 'open'> & Partial<Pick<ViewProps, 'open'>>) {
  const access = useAccess();
  const { db, others } = useStore();
  const now = L.today();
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
  const words = find.trim().toLowerCase();
  /** Lịch đã xếp, rồi tới khảo sát theo mốc của dự án. */
  const work = useMemo(() => {
    const list = db.assignments.filter(a => a.date >= start && a.date <= end);
    return [...list, ...L.surveyWork([...db.projects, ...others], list, start, end)];
  }, [db.assignments, db.projects, others, start, end]);
  const busy = new Set(work.map(a => a.person));
  const people = db.people.filter(p => p.dept === 'KT' && p.name.toLowerCase().includes(words) && ((p.active && access.sees(p.id)) || busy.has(p.id)));
  const bad = useMemo(() => new Set(L.conflicts(db).map(c => c.person + c.date)), [db]);
  const cells = useMemo(() => L.groupBy(work, a => a.person + a.date), [work]);
  const at = (person: string, d: string): Assignment[] => cells.get(person + d) ?? [];
  const company = (id: string) => (db.projects.find(p => p.id === id) ?? others.find(p => p.id === id))?.company ?? '';
  const brief = (id: string) => company(id).replace(/^(Nhà máy|Công ty TNHH|Công ty CP|Công ty|Toà nhà|Bệnh viện|Khách sạn|Trung tâm)\s+/i, '');
  /** Cùng một việc nhiều ngày liền thì vẽ thành một thanh, bắt đầu ở ngày đầu tiên. Các thanh trùng ngày nằm ở làn khác nhau. */
  const bars = (person: string) => {
    const list: { a: Assignment; from: number; to: number }[] = [];
    days.forEach((d, i) => at(person, d).forEach(a => {
      const same = list.find(b => b.to === i - 1 && b.a.kind === a.kind && b.a.project === a.project && L.isSurvey(b.a) === L.isSurvey(a));
      if (same) same.to = i; else list.push({ a, from: i, to: i });
    }));
    const lane = lanes(list.map(b => ({ left: b.from, right: b.to + 1 })));
    return list.map((b, i) => ({ ...b, lane: lane[i] }));
  };
  const active = people.filter(p => p.active && access.sees(p.id));
  const free = (d: string) => active.filter(p => !at(p.id, d).length).length;
  const side = (d: string) => (L.weekday(d) % 6 === 0 ? 'sun ' : '') + (L.weekday(d) === 1 ? 'mon ' : '') + (d === now ? 'today ' : '');
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label="Lịch điều phối theo người">
      <table className={tight ? 'plan runs tight' : 'plan runs'}>
        <thead><tr><th className="name">{settingsOf(db).tech}</th>
          {days.map(d => <th key={d} className={side(d) + (d === now ? 'now' : '')}>{wd(d)}<small>{tight ? Number(d.slice(8)) : dm(d)}</small></th>)}
        </tr></thead>
        <tbody>
          {open && access.edit && !words && <tr className="free"><th className="name" scope="row">Còn trống</th>
            {days.map(d => { const n = free(d); return <td key={d} className={side(d)}><button type="button" className={L.weekday(d) % 6 === 0 ? 'off' : n ? '' : 'none'} aria-label={`${dm(d)}: ${n} người còn trống`} onClick={() => open({ people: [], from: d, to: d })}>{n}</button></td>; })}</tr>}
          {people.map(p => {
            const row = bars(p.id), rows = Math.max(1, ...row.map(b => b.lane + 1));
            return (
            <tr key={p.id} className={rows > 1 ? 'stacked' : ''} style={{ '--lanes': rows } as CSSProperties}>
              <th className="name" scope="row" data-person={p.id}>{p.name}</th>
              {days.map((d, i) => {
                const items = at(p.id, d), isBad = bad.has(p.id + d);
                const said = items.map(a => `${L.KINDS[a.kind].label} ${company(a.project)}`).join(', ') || 'trống';
                const chip = (a: Assignment, days: number, lane: number) => (
                  <span key={a.id} className={`chip k-${a.kind}${days > 1 ? ' long' : ''}${L.isSurvey(a) ? ' auto' : ''}`} style={{ width: `calc(${days * 100}% + ${(days - 1) * 5}px)`, ...(rows > 1 ? { gridRow: lane + 1 } : {}) }}><b>{a.kind === 'khaosat' && (tight ? days > 3 : days > 1 || rows === 1) ? L.KINDS.khaosat.label : L.KINDS[a.kind].short}</b>{(!tight || days > 1) && brief(a.project)}</span>
                );
                return (
                  <td key={d} onContextMenu={e => open && openMenu(e, `${p.name}, ${wd(d)} ${dm(d)}`, dayMenu(db, access, p, d, items.filter(L.isSurvey)))}
                    className={side(d) + (isBad ? 'clash' : '') + (swept(p.id, d) ? ' swept' : '')}
                    onPointerEnter={() => over(`${p.id}|${d}`)}>
                    <button type="button" disabled={!open} onPointerDown={e => { if (access.edit) grab(e, `${p.id}|${d}`); }} title={`${wd(d)} ${dm(d)}: ${said}${isBad ? ', trùng lịch' : ''}`} aria-label={`${p.name} ${dm(d)}: ${said}${isBad ? ', trùng lịch' : ''}`}
                      onClick={() => open?.({ people: [p.id], from: d, to: d })}>
                      {row.filter(b => b.from === i).map(b => chip(b.a, b.to - b.from + 1, b.lane))}
                    </button>
                  </td>
                );
              })}
            </tr>
            );
          })}
          {!people.length && <tr><td colSpan={days.length + 1}>Không có ai khớp</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
