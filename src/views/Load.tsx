import { plain } from '../customers';
import * as L from '../logic';
import { monthsIn, weeksIn, type Span } from '../period';
import { usePhone } from '../phone';
import { useAccess, useStore } from '../store';
import { inUnit, isOver, settingsOf, unitLabel, unitName } from '../settings';
import type { Db } from '../types';
import { dm, useNowShown } from '../ui';
import type { CSSProperties } from 'react';

/** Mức bận của từng người theo tuần hoặc theo tháng. Bấm một ô để mở lịch của tuần hoặc tháng đó. */
export function Load({ span, by, find = '', unit = '', onPick }: { span: Span; by: 'week' | 'month'; find?: string; unit?: string; onPick: (day: string) => void }) {
  const { db, others } = useStore();
  const { sees } = useAccess(), phone = usePhone();
  const s = settingsOf(db), now = L.today(), month = by === 'month';
  const cols = month ? monthsIn(span).map(m => ({ start: `${m}-01`, end: L.monthDays(m).at(-1)!, head: `T${Number(m.slice(5))}`, sub: m.slice(0, 4), said: `tháng ${Number(m.slice(5))}/${m.slice(0, 4)}` }))
    : weeksIn(span).map(d => ({ start: d, end: L.addDays(d, 6), head: phone ? d.slice(8) : 'Tuần', sub: phone ? `T${Number(d.slice(5, 7))}` : dm(d), said: `tuần ${dm(d)}` }));
  const full = L.withTrips(db);
  const work: Db = { ...full, assignments: [...full.assignments, ...L.surveyWork([...db.projects, ...others], full.assignments, db.trips, cols[0].start, L.addDays(span.end, 6), s)] };
  // Ngày đã qua không còn nhận việc được nên không tính là trống. Xem một kỳ cũ thì đếm cả kỳ.
  const last = cols.at(-1)!.end, from = now > cols[0].start && now <= last ? now : cols[0].start;
  const words = plain(find.trim());
  const rows = db.people.filter(p => (unit ? inUnit(s, p, unit) : p.dept === 'KT') && p.active && sees(p.id) && (plain(p.name).includes(words) || (!!words && plain(unitName(s, p)).includes(words)))).map(p => {
    const load = cols.map(c => L.loadIn(work, p.id, c.start, c.end));
    return { ...p, load, free: L.loadIn(work, p.id, from, last).free, projects: L.openCount(db, p.id) };
  }).sort((a, b) => b.free - a.free || a.projects - b.projects);
  const box = useNowShown(span.start + by);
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
        <table className="plan heat" style={{ '--cols': cols.length } as CSSProperties}>
          <thead><tr><th className="name">{unit ? unitLabel(s, unit) : s.tech}</th>{!phone && <><th>Ngày trống</th><th>Dự án</th></>}
            {cols.map(c => <th key={c.start} className={now >= c.start && now <= c.end ? 'now' : ''}>{c.head}<small>{c.sub}</small></th>)}</tr></thead>
          <tbody>{rows.map(p => (
            <tr key={p.id} data-person={p.id}>
              <th className="name" scope="row">{p.name}{phone && <small>{p.free} ngày trống, <span className={isOver(s, p.projects) ? 'red' : ''}>{p.projects} dự án{isOver(s, p.projects) ? ' !' : ''}</span></small>}</th>
              {!phone && <><td><b>{p.free}</b></td>
              <td className={isOver(s, p.projects) ? 'red' : ''}>{p.projects}{isOver(s, p.projects) ? ' !' : ''}</td></>}
              {p.load.map((w, i) => {
                const ratio = w.capacity ? w.used / w.capacity : 1;
                const level = w.capacity && w.used === 0 ? 0 : ratio >= 1 ? 4 : Math.min(3, Math.ceil(ratio * 4));
                return (
                  <td key={cols[i].start}>
                    <button type="button" className={'h' + level} onClick={() => onPick(cols[i].start)}
                      aria-label={`${p.name}, ${cols[i].said}: ${w.capacity ? `bận ${w.used} trên ${w.capacity} ngày` : 'nghỉ cả kỳ'}${w.weekend ? `, thêm ${w.weekend} ngày nghỉ` : ''}`}>
                      {!w.capacity ? 'Nghỉ' : phone ? <span>{w.used}<wbr />/{w.capacity}</span> : `${w.used}/${w.capacity}`}{w.weekend > 0 && <small>+{w.weekend}{!phone && ' ngày nghỉ'}</small>}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {!rows.length && <p className="empty-note">{words || unit ? 'Không có ai khớp' : 'Chưa có ai'}</p>}
    </>
  );
}
