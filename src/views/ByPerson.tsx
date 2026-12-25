import { dayMenu } from '../actions';
import * as L from '../logic';
import { openMenu } from '../menu';
import { useAccess, useStore } from '../store';
import { settingsOf } from '../settings';
import type { Assignment } from '../types';
import { dm, useSweep, wd } from '../ui';
import type { ViewProps } from './Schedule';

export function ByPerson({ start, weeks, open }: Omit<ViewProps, 'open'> & Partial<Pick<ViewProps, 'open'>>) {
  const access = useAccess();
  const { db } = useStore();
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
  const days = L.range(start, L.addDays(start, weeks * 7 - 1));
  const last = days[days.length - 1];
  const dense = weeks > 4; // quá 4 tuần thì chỉ còn chỗ cho màu
  const people = db.people.filter(p => p.dept === 'KT'
    && ((p.active && access.sees(p.id)) || db.assignments.some(a => a.person === p.id && a.date >= start && a.date <= last)));
  const bad = new Set(L.conflicts(db).map(c => c.person + c.date));
  const cells = new Map<string, Assignment[]>();
  db.assignments.forEach(a => {
    if (a.date < start || a.date > last) return;
    cells.set(a.person + a.date, [...(cells.get(a.person + a.date) ?? []), a]);
  });
  const company = (id: string) => db.projects.find(p => p.id === id)?.company ?? '';
  const brief = (id: string) => company(id).replace(/^(Nhà máy|Công ty TNHH|Công ty CP|Công ty|Toà nhà|Bệnh viện|Khách sạn|Trung tâm)\s+/i, '');
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label="Lịch điều phối theo người">
      <table className={dense ? 'plan dense' : 'plan'}>
        <thead><tr><th className="name">{settingsOf(db).tech}</th>
          {dense
            ? days.filter(d => L.weekday(d) === 1).map(d => <th key={d} colSpan={7}>{dm(d)}</th>)
            : days.map(d => <th key={d} className={(d === now ? 'now ' : '') + (L.weekday(d) === 0 ? 'sun' : '')}>{wd(d)}<small>{dm(d)}</small></th>)}
        </tr></thead>
        <tbody>{people.map(p => (
          <tr key={p.id}>
            <th className="name" scope="row" data-person={p.id}>{p.name}</th>
            {days.map(d => {
              const items = cells.get(p.id + d) ?? [];
              const isBad = bad.has(p.id + d);
              const said = items.map(a => `${L.KINDS[a.kind].label} ${company(a.project)}`).join(', ') || 'trống';
              return (
                <td key={d} onContextMenu={e => open && openMenu(e, `${p.name}, ${wd(d)} ${dm(d)}`, dayMenu(db, access, p, d))}
                  className={(L.weekday(d) === 0 ? 'sun ' : '') + (isBad ? 'clash' : '') + (swept(p.id, d) ? ' swept' : '')}
                  onPointerEnter={() => over(`${p.id}|${d}`)}>
                  <button type="button" disabled={!open} onPointerDown={e => { if (access.edit) grab(e, `${p.id}|${d}`); }} title={`${wd(d)} ${dm(d)}: ${said}${isBad ? ', trùng lịch' : ''}`} aria-label={`${p.name} ${dm(d)}: ${said}${isBad ? ', trùng lịch' : ''}`}
                    onClick={() => open?.({ people: [p.id], from: d, to: d })}>
                    {items.map(a => <span key={a.id} className={'chip k-' + a.kind}>{!dense && <><b>{L.KINDS[a.kind].short}</b>{brief(a.project)}</>}</span>)}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
