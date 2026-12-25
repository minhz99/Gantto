import * as L from '../logic';
import { useStore } from '../store';
import { isOver, settingsOf } from '../settings';
import { dm } from '../ui';

export function Load({ start, weeks, onWeek }: { start: string; weeks: number; onWeek: (monday: string) => void }) {
  const { db } = useStore();
  const s = settingsOf(db);
  const thisWeek = L.monday(L.today());
  const mondays = Array.from({ length: weeks }, (_, i) => L.addDays(start, i * 7));
  const rows = db.people.filter(p => p.dept === 'KT' && p.active).map(p => {
    const load = mondays.map(m => L.weekLoad(db, p.id, m));
    return { ...p, load, free: load.reduce((s, w) => s + w.free, 0), projects: L.openCount(db, p.id) };
  }).sort((a, b) => b.free - a.free || a.projects - b.projects);
  return (
    <>
      <div className="heat-legend" aria-label="Chú thích mức độ bận">
        <span>Mức bận trong tuần:</span>
        <span className="swatch-row"><i className="h0" />Trống (0%)</span>
        <span className="swatch-row"><i className="h1" />Nhẹ (≤25%)</span>
        <span className="swatch-row"><i className="h2" />Vừa (≤50%)</span>
        <span className="swatch-row"><i className="h3" />Cao (dưới 100%)</span>
        <span className="swatch-row"><i className="h4" />Đầy / Nghỉ</span>
      </div>
      <div className="scroll" tabIndex={0} role="region" aria-label="Bảng tải công việc theo tuần">
        <table className="plan heat">
          <thead><tr><th className="name">{s.tech}</th><th>Ngày trống</th><th>Dự án</th>
            {mondays.map(m => <th key={m} className={m === thisWeek ? 'now' : ''}>Tuần<small>{dm(m)}</small></th>)}</tr></thead>
          <tbody>{rows.map(p => (
            <tr key={p.id} data-person={p.id}>
              <th className="name" scope="row">{p.name}</th>
              <td><b>{p.free}</b></td>
              <td className={isOver(s, p.projects) ? 'red' : ''}>{p.projects}{isOver(s, p.projects) ? ' !' : ''}</td>
              {p.load.map((w, i) => {
                const ratio = w.capacity ? w.used / w.capacity : 1;
                const level = w.capacity && w.used === 0 ? 0 : ratio >= 1 ? 4 : Math.min(3, Math.ceil(ratio * 4));
                return (
                  <td key={mondays[i]}>
                    <button type="button" className={'h' + level} onClick={() => onWeek(mondays[i])}
                      aria-label={`${p.name}, tuần ${dm(mondays[i])}: ${w.capacity ? `bận ${w.used} trên ${w.capacity} ngày` : 'nghỉ cả tuần'}${w.weekend ? `, thêm ${w.weekend} ngày cuối tuần` : ''}`}>
                      {w.capacity ? `${w.used}/${w.capacity}` : 'Nghỉ'}{w.weekend > 0 && <small>+{w.weekend} cuối tuần</small>}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}
