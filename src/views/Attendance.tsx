import { useMemo, useState } from 'react';
import '../attendance.css';
import * as A from '../attendance';
import * as L from '../logic';
import { openMenu, type Entry } from '../menu';
import { newId, update, useAccess, useStore } from '../store';
import { settingsOf } from '../settings';
import type { Dept, Duty, Shift } from '../types';
import { dm, Stepper, useSweep, wd } from '../ui';
import { Saturday } from './Saturday';

const num = (n: number) => String(n).replace('.', ',');
const CODE = { VP: 'VP', VP1: 'VP', VP2: 'VP', CT: 'CT', NP: 'P' } as const;
const SHIFT_NAME: Record<Shift, string> = { S: 'sáng', C: 'chiều' };
const HALVES = { ngay: ['Cả ngày', ['S', 'C']], sang: ['Buổi sáng', ['S']], chieu: ['Buổi chiều', ['C']] } as const;

export function Attendance() {
  const [month, setMonth] = useState(L.today().slice(0, 7));
  const [saturday, setSaturday] = useState(false);
  return (
    <>
      <div className="tools">
        <Stepper label={`Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`} now="Tháng này"
          onPrev={() => setMonth(L.addMonths(month, -1))} onNext={() => setMonth(L.addMonths(month, 1))} onNow={() => setMonth(L.today().slice(0, 7))} />
        <div className="seg" role="group" aria-label="Lọc ngày">
          <button type="button" aria-pressed={!saturday} onClick={() => setSaturday(false)}>Cả tuần</button>
          <button type="button" aria-pressed={saturday} onClick={() => setSaturday(true)}>Thứ 7</button>
        </div>
      </div>
      {saturday ? <Saturday month={month} /> : <Month month={month} openSaturday={() => setSaturday(true)} />}
    </>
  );
}

function Month({ month, openSaturday }: { month: string; openSaturday: () => void }) {
  const { db } = useStore();
  const s = settingsOf(db);
  const { edit, sees } = useAccess();
  const [mark, setMark] = useState<A.Mark | ''>('VP');
  const [half, setHalf] = useState<keyof typeof HALVES>('ngay');
  const [dept, setDept] = useState<'' | Dept>('');
  const now = L.today();
  const days = L.monthDays(month);
  const totals = useMemo(() => A.totals(db, month), [db, month]);
  const cells = useMemo(() => L.groupBy(db.duties.filter(d => d.date.startsWith(month)), d => d.person + d.date), [db.duties, month]);
  const bad = useMemo(() => new Set(L.conflicts(db).map(c => c.person + c.date)), [db]);
  const people = db.people.filter(p => (p.active || totals.has(p.id)) && sees(p.id) && (!dept || p.dept === dept));
  const paint = (list: A.Cell[]) => update(d => A.setMarks(d, list, [...HALVES[half][1]], mark, () => newId('d')));
  const put = (c: A.Cell, shifts: Shift[], m: A.Mark | '') => update(d => A.setMarks(d, [c], shifts, m, () => newId('d')));
  const cellMenu = (c: A.Cell, has: boolean): Entry[] => {
    if (A.isSaturday(c.date)) return [{ label: 'Mở bảng thứ 7', run: openSaturday }];
    const marks = Object.entries(A.MARKS) as [A.Mark, string][];
    const part = (label: string, shifts: Shift[]): Entry => ({ label, items: [...marks.map(([m, name]): Entry => ({ label: name, run: () => put(c, shifts, m) })), '-', { label: 'Để trống', run: () => put(c, shifts, '') }] });
    return edit ? [...marks.map(([m, name]): Entry => ({ label: name, run: () => put(c, A.SHIFTS, m) })), '-', part('Chỉ buổi sáng', ['S']), part('Chỉ buổi chiều', ['C']), '-',
      has && { label: 'Xoá công ngày này', danger: true, run: () => put(c, A.SHIFTS, '') }] : [];
  };
  // Quét chuột qua nhiều ô để chấm một lượt cho cả vùng.
  const area = (a: string, b: string) => {
    const [r1, c1] = a.split('|').map(Number), [r2, c2] = b.split('|').map(Number);
    return { top: Math.min(r1, r2), bottom: Math.max(r1, r2), left: Math.min(c1, c2), right: Math.max(c1, c2) };
  };
  const { span, start, over } = useSweep((a, b) => {
    const { top, bottom, left, right } = area(a, b);
    paint(people.slice(top, bottom + 1).flatMap(p => days.slice(left, right + 1).map(date => ({ person: p.id, date }))));
  });
  const box = span && area(...span);
  const canFill = `${month}-01` <= now;
  return (
    <>
      {edit && (
        <div className="tools">
          <div className="seg" role="group" aria-label="Loại công sẽ ghi">
            {(Object.entries(A.MARKS) as [A.Mark, string][]).map(([k, label]) => (
              <button type="button" key={k} aria-pressed={mark === k} onClick={() => setMark(k)}>{label}</button>
            ))}
            <button type="button" aria-pressed={mark === ''} onClick={() => setMark('')}>Xoá</button>
          </div>
          <select aria-label="Ghi cho buổi nào" value={half} onChange={e => setHalf(e.target.value as keyof typeof HALVES)}>
            {Object.entries(HALVES).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <button type="button" disabled={!canFill} onClick={() => update(d => A.fillFromSchedule(d, month, now, () => newId('d')))}>Điền ngày trống theo lịch</button>
        </div>
      )}
      <div className="tools">
        <select aria-label="Lọc khối" value={dept} onChange={e => setDept(e.target.value as '' | Dept)}>
          <option value="">Mọi khối</option><option value="KT">{s.tech}</option><option value="KD">{s.sales}</option>
        </select>
        <ul className="att-key">
          <li><i className="att-VP">VP</i>Văn phòng</li><li><i className="att-CT">CT</i>Công tác</li><li><i className="att-NP">P</i>Nghỉ phép</li>
        </ul>
      </div>
      <div className="scroll" tabIndex={0} role="region" aria-label="Bảng chấm công">
        <table className="att">
          <thead><tr>
            <th className="name">Họ tên</th>
            <th className="sum">Công</th><th className="sum">Ngày công tác</th><th className="sum">Ngày phép</th>
            {days.map(d => {
              const sat = A.isSaturday(d), text = <>{wd(d)}<small>{Number(d.slice(8))}</small></>;
              return (
                <th key={d} className={d === now ? 'now' : L.weekday(d) % 6 === 0 ? 'off' : ''}>
                  {edit && !sat ? <button type="button" aria-label={`Ghi cho mọi người ngày ${dm(d)}`} onClick={() => paint(people.filter(p => p.active).map(p => ({ person: p.id, date: d })))}>{text}</button> : <span>{text}</span>}
                </th>
              );
            })}
          </tr></thead>
          <tbody>{people.map((p, row) => {
            const t = totals.get(p.id);
            return (
              <tr key={p.id}>
                <th className="name" scope="row" data-person={p.id}>{p.name}</th>
                <td className="sum"><b>{num(t?.score ?? 0)}</b></td><td className="sum">{num(t?.away ?? 0)}</td><td className="sum">{num(t?.leave ?? 0)}</td>
                {days.map((date, col) => {
                  const list = cells.get(p.id + date) ?? [], sat = A.isSaturday(date);
                  const cls = (L.weekday(date) % 6 === 0 ? 'off' : '') + (bad.has(p.id + date) ? ' clash' : '')
                    + (box && !sat && row >= box.top && row <= box.bottom && col >= box.left && col <= box.right ? ' swept' : '');
                  const label = `${p.name}, ${wd(date)} ${dm(date)}: ${describe(list)}`;
                  return (
                    <td key={date} className={cls} onPointerEnter={() => over(`${row}|${col}`)} onContextMenu={e => openMenu(e, `${p.name}, ${wd(date)} ${dm(date)}`, cellMenu({ person: p.id, date }, list.length > 0))}>
                      {sat || edit
                        ? <button type="button" aria-label={label} title={describe(list)} onPointerDown={e => { if (edit) start(e, `${row}|${col}`); }}
                          onClick={() => (sat ? openSaturday() : paint([{ person: p.id, date }]))}><Marks list={list} /></button>
                        : <span title={describe(list)}><Marks list={list} /></span>}
                    </td>
                  );
                })}
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </>
  );
}

const describe = (list: Duty[]) => A.SHIFTS.flatMap(s => list.filter(d => d.shift === s)
  .map(d => `${SHIFT_NAME[s]} ${L.PLACES[d.place].toLowerCase()}`)).join(', ') || 'chưa chấm';

/** Hai buổi giống nhau thì một nhãn, khác nhau thì nửa trên là sáng, nửa dưới là chiều. */
function Marks({ list }: { list: Duty[] }) {
  const [s, c] = A.SHIFTS.map(x => list.find(d => d.shift === x)?.place);
  if (!s && !c) return null;
  if (s && c && CODE[s] === CODE[c]) return <i className={`att-${CODE[s] === 'P' ? 'NP' : CODE[s]}`}>{CODE[s]}</i>;
  return <>{[s, c].map((x, i) => <i key={i} className={x ? `half att-${CODE[x] === 'P' ? 'NP' : CODE[x]}` : 'half'}>{x ? CODE[x] : '–'}</i>)}</>;
}
