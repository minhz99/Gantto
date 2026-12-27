import { useEffect, useRef } from 'react';
import * as L from '../logic';
import { monthsIn, weeksIn, type Span } from '../period';
import { useAccess, useStore } from '../store';
import { isOver, settingsOf, unitName } from '../settings';
import type { Db } from '../types';
import { dm } from '../ui';

/** Mức bận của từng người theo tuần hoặc theo tháng. Bấm một ô để mở lịch của tuần hoặc tháng đó. */
export function Load({ span, by, find = '', onPick }: { span: Span; by: 'week' | 'month'; find?: string; onPick: (day: string) => void }) {
  const { db, others } = useStore();
  const { sees } = useAccess();
  const s = settingsOf(db), now = L.today(), month = by === 'month';
  const cols = month ? monthsIn(span).map(m => ({ start: `${m}-01`, end: L.monthDays(m).at(-1)!, head: `T${Number(m.slice(5))}`, sub: m.slice(0, 4), said: `tháng ${Number(m.slice(5))}/${m.slice(0, 4)}` }))
    : weeksIn(span).map(d => ({ start: d, end: L.addDays(d, 6), head: 'Tuần', sub: dm(d), said: `tuần ${dm(d)}` }));
  const full = L.withTrips(db);
  const work: Db = { ...full, assignments: [...full.assignments, ...L.surveyWork([...db.projects, ...others], full.assignments, span.start, L.addDays(span.end, 6), s)] };
  const words = find.trim().toLowerCase();
  const rows = db.people.filter(p => p.dept === 'KT' && p.active && sees(p.id) && (p.name.toLowerCase().includes(words) || (!!words && unitName(s, p).toLowerCase().includes(words)))).map(p => {
    const load = cols.map(c => L.loadIn(work, p.id, c.start, c.end));
    return { ...p, load, free: load.reduce((n, w) => n + w.free, 0), projects: L.openCount(db, p.id) };
  }).sort((a, b) => b.free - a.free || a.projects - b.projects);
  // Mở ra là thấy kỳ hiện tại, kể cả khi bảng rộng hơn màn hình.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, at = el?.querySelector<HTMLElement>('thead .now'), name = el?.querySelector<HTMLElement>('thead .name');
    if (el) el.scrollLeft = at && name ? at.offsetLeft - name.offsetWidth - (el.clientWidth - name.offsetWidth - at.offsetWidth) / 2 : 0;
  }, [span.start, by]);
  return (
    <>
      <div className="heat-legend" aria-label="Chú thích mức độ bận">
        <span className="swatch-row"><i className="h0" />Trống</span>
        <span className="swatch-row"><i className="h1" />Đến 25%</span>
        <span className="swatch-row"><i className="h2" />Đến 50%</span>
        <span className="swatch-row"><i className="h3" />Dưới 100%</span>
        <span className="swatch-row"><i className="h4" />Kín hoặc nghỉ</span>
      </div>
      <div className="scroll" ref={box} tabIndex={0} role="region" aria-label={month ? 'Bảng tải công việc theo tháng' : 'Bảng tải công việc theo tuần'}>
        <table className="plan heat">
          <thead><tr><th className="name">{s.tech}</th><th>Ngày trống</th><th>Dự án</th>
            {cols.map(c => <th key={c.start} className={now >= c.start && now <= c.end ? 'now' : ''}>{c.head}<small>{c.sub}</small></th>)}</tr></thead>
          <tbody>{rows.map(p => (
            <tr key={p.id} data-person={p.id}>
              <th className="name" scope="row">{p.name}</th>
              <td><b>{p.free}</b></td>
              <td className={isOver(s, p.projects) ? 'red' : ''}>{p.projects}{isOver(s, p.projects) ? ' !' : ''}</td>
              {p.load.map((w, i) => {
                const ratio = w.capacity ? w.used / w.capacity : 1;
                const level = w.capacity && w.used === 0 ? 0 : ratio >= 1 ? 4 : Math.min(3, Math.ceil(ratio * 4));
                return (
                  <td key={cols[i].start}>
                    <button type="button" className={'h' + level} onClick={() => onPick(cols[i].start)}
                      aria-label={`${p.name}, ${cols[i].said}: ${w.capacity ? `bận ${w.used} trên ${w.capacity} ngày` : 'nghỉ cả kỳ'}${w.weekend ? `, thêm ${w.weekend} ngày cuối tuần` : ''}`}>
                      {w.capacity ? `${w.used}/${w.capacity}` : 'Nghỉ'}{w.weekend > 0 && <small>+{w.weekend} cuối tuần</small>}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {!rows.length && <p className="empty-note">Không có ai khớp</p>}
    </>
  );
}
