import { useState } from 'react';
import * as L from '../logic';
import { newId, update, useStore } from '../store';
import type { Duty, Place, Shift } from '../types';
import { dm, Stepper } from '../ui';

const PLACES = Object.entries(L.PLACES) as [Place, string][];
const SHIFTS: [Shift, string][] = [['S', 'Sáng'], ['C', 'Chiều']];
const num = (n: number) => String(n).replace('.', ',');

export function Saturday() {
  const { db } = useStore();
  const [month, setMonth] = useState(L.today().slice(0, 7));
  const dates = L.saturdays(month);
  const bad = new Set(L.conflicts(db).map(c => c.person + c.date));
  const person = (id: string) => db.people.find(p => p.id === id);
  const score = L.dutyScore(db, month);
  const staff = db.people.filter(p => p.dept === 'KT' && p.active);
  const add = (duty: Omit<Duty, 'id'>) => update(d => ({ ...d, duties: [...d.duties, { ...duty, id: newId('d') }] }));
  const remove = (id: string) => update(d => ({ ...d, duties: d.duties.filter(x => x.id !== id) }));
  return (
    <>
      <div className="tools">
        <Stepper label={`Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`} now="Tháng này"
          onPrev={() => setMonth(L.addMonths(month, -1))} onNext={() => setMonth(L.addMonths(month, 1))} onNow={() => setMonth(L.today().slice(0, 7))} />
      </div>
      <p className="hint">Chọn tên để thêm người trực, bấm vào tên để bỏ. Tên màu đỏ là đang vướng lịch khác.</p>
      <div className="scroll" tabIndex={0} role="region" aria-label="Bảng phân công trực thứ 7">
        <table className="duty">
          <thead><tr><th className="name">Nơi trực</th>{dates.map(d => <th key={d}>Thứ 7, {dm(d)}</th>)}</tr></thead>
          <tbody>{PLACES.flatMap(([place, label]) => SHIFTS.map(([shift, shiftLabel]) => (
            <tr key={place + shift} className={shift === 'S' ? 'first' : ''}>
              <th className="name" scope="row">{label}<small>{shiftLabel}</small></th>
              {dates.map(date => {
                const here = db.duties.filter(d => d.date === date && d.place === place && d.shift === shift);
                return (
                  <td key={date}>
                    {here.map(d => (
                      <button type="button" key={d.id} className={bad.has(d.person + date) ? 'pill bad' : 'pill'}
                        aria-label={`Bỏ ${person(d.person)?.name} khỏi ca này`} onClick={() => remove(d.id)}>{person(d.person)?.short} ×</button>
                    ))}
                    <select aria-label={`Thêm người, ${label}, ${shiftLabel}, ${dm(date)}`} value=""
                      onChange={e => add({ date, place, shift, person: e.target.value })}>
                      <option value="">Thêm</option>
                      {staff.filter(p => !here.some(d => d.person === p.id)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </td>
                );
              })}
            </tr>
          )))}</tbody>
        </table>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2>Công trực trong tháng</h2>
          <span className="count-pill">Định mức: {num(dates.length / 2)} công</span>
        </div>
        <p className="hint">Mỗi ca công tác tính 1 công, mỗi ca văn phòng 0,5 công. Vạch đứng là mức tối thiểu cần đạt.</p>
        <ul className="scores">{score.map(s => {
          const maxScore = Math.max(s.need * 1.6, ...score.map(x => x.score), 1);
          const pct = Math.min(100, (s.score / maxScore) * 100);
          const needPct = Math.min(100, (s.need / maxScore) * 100);
          return (
            <li key={s.person} className={`score-card ${s.ok ? 'ok' : 'short'}`}>
              <div className="score-top">
                <span>{person(s.person)?.name}</span>
                <b>{num(s.score)}</b>
              </div>
              <div className="score-track" role="img" aria-label={`${person(s.person)?.name}: ${num(s.score)} trên định mức ${num(s.need)} công`}>
                <i style={{ width: `${pct}%` }} />
                <em style={{ left: `${needPct}%` }} />
              </div>
              <div className="score-meta">
                <span className={s.ok ? 'state-ok' : ''}>{s.ok ? 'Đủ công' : `Thiếu ${num(s.need - s.score)} công`}</span>
                <span>Mục tiêu {num(s.need)}</span>
              </div>
            </li>
          );
        })}</ul>
      </section>
    </>
  );
}
