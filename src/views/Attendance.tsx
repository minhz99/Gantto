import { useMemo, useState, type ReactNode } from 'react';
import '../attendance.css';
import * as A from '../attendance';
import { useKept } from '../kept';
import * as L from '../logic';
import { dropMenu, type Entry } from '../menu';
import { newId, update, useAccess, useStore } from '../store';
import { holidayOn, inUnit, isOff, markAt, openMarks, settingsOf, unitsOf } from '../settings';
import type { Base, Duty, Settings, Shift } from '../types';
import { dm, Stepper, useNowShown, useSweep, wd } from '../ui';

const num = (n: number) => String(n).replace('.', ',');
/** Màu theo nhóm. */
export const TONE: Record<Base, string> = { lam: 'att-VP', di: 'att-CT', nghi: 'att-NP' };
/** Thứ 2 đến Chủ nhật, theo số của `weekday`. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const SHIFT_NAME: Record<Shift, string> = { S: 'sáng', C: 'chiều' };

export function Attendance() {
  const [month, setMonth] = useKept('cham-cong/thang', L.today().slice(0, 7));
  const [only, setOnly] = useKept<number | null>('cham-cong/thu', null);
  // Luôn tắt khi mới vào trang, để không chấm nhầm cho người khác.
  const [others, setOthers] = useState(false);
  return <Month month={month} only={only} others={others} setOthers={setOthers}>
    <Stepper label={`Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`} now="Tháng này"
      onPrev={() => setMonth(L.addMonths(month, -1))} onNext={() => setMonth(L.addMonths(month, 1))} onNow={() => setMonth(L.today().slice(0, 7))} />
    <select aria-label="Lọc ngày" value={only ?? ''} onChange={e => setOnly(e.target.value === '' ? null : Number(e.target.value))}>
      <option value="">Mọi ngày</option>{WEEK.map(n => <option key={n} value={n}>{n ? `Thứ ${n + 1}` : 'Chủ nhật'}</option>)}
    </select>
  </Month>;
}

/** `children` là phần chọn tháng, chọn thứ, nằm đầu hàng nút. */
function Month({ month, only, others, setOthers, children }: { month: string; only: number | null; others: boolean; setOthers: (on: boolean) => void; children: ReactNode }) {
  const { db, user } = useStore();
  const s = settingsOf(db);
  const access = useAccess(), { edit, seesDuty, me } = access, all = edit && others;
  const duty = (person: string, date?: string) => access.duty(person, date) && (all || person === user?.person);
  const marks = openMarks(s);
  /** Các ô đang chọn, chờ chọn loại công. */
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  /** Bộ phận đang lọc. */
  const [dept, setDept] = useKept('cham-cong/khoi', '');
  const now = L.today();
  const days = L.monthDays(month).filter(d => only === null || L.weekday(d) === only);
  const totals = useMemo(() => A.totals(db, month), [db, month]);
  const cells = useMemo(() => L.groupBy(A.punched(db.duties).filter(d => d.date.startsWith(month)), d => d.person + d.date), [db.duties, month]);
  const bad = useMemo(() => new Set(L.conflicts(db).map(c => c.person + c.date)), [db]);
  const people = db.people.filter(p => (p.active || totals.has(p.id)) && seesDuty(p.id) && inUnit(s, p, dept)).sort((a, b) => Number(b.id === me) - Number(a.id === me));
  /** Chú giải: loại đang dùng, và loại đã ngừng nhưng còn trong tháng này. */
  const key = [...marks, ...[...new Map([...cells.values()].flat().map(d => markAt(s, d.place)).map(m => [m.key, m])).values()].filter(m => m.off)];
  /** Mở danh sách loại công ngay tại ô vừa bấm. Bấm tên loại là ghi cả ngày, bấm Sáng hoặc Chiều là chỉ ghi buổi đó. */
  const ask = (at: HTMLElement, who: string, list: A.Cell[]) => {
    if (!list.length) return;
    const put = (shifts: Shift[], mark: string) => update(d => A.setMarks(d, list, shifts, mark, () => newId('d')));
    const all = (mark: string, shifts: Shift[]) => A.allMarked(db, list, shifts, mark);
    const dates = list.map(c => c.date).sort(), [from, to] = [dates[0], dates.at(-1)!];
    setPicked(new Set(list.map(c => c.person + c.date)));
    dropMenu({ currentTarget: at, preventDefault: () => {} }, `${who}, ${wd(from)} ${dm(from)}${to === from ? '' : ` đến ${wd(to)} ${dm(to)}`}`, [
      ...marks.map((m): Entry => ({
        label: m.name, icon: <i className={TONE[m.base]}>{m.short}</i>, checked: all(m.key, A.SHIFTS), run: () => put(A.SHIFTS, m.key),
        parts: A.SHIFTS.map(x => ({ label: x === 'S' ? 'Sáng' : 'Chiều', name: `${m.name}, chỉ buổi ${SHIFT_NAME[x]}`, checked: all(m.key, [x]), run: () => put([x], m.key) })),
      })),
      '-', list.some(c => cells.has(c.person + c.date)) && { label: 'Xoá công', danger: true, run: () => put(A.SHIFTS, '') },
    ], () => setPicked(new Set()));
  };
  // Quét chuột qua nhiều ô để chọn loại công một lần cho cả vùng.
  const area = (a: string, b: string) => {
    const [r1, c1] = a.split('|').map(Number), [r2, c2] = b.split('|').map(Number);
    return { top: Math.min(r1, r2), bottom: Math.max(r1, r2), left: Math.min(c1, c2), right: Math.max(c1, c2) };
  };
  const { span, start, over } = useSweep((a, b) => {
    const { top, bottom, left, right } = area(a, b);
    const list = people.slice(top, bottom + 1).flatMap(p => days.slice(left, right + 1).filter(date => duty(p.id, date)).map(date => ({ person: p.id, date })));
    const who = [...new Set(list.map(c => c.person))], at = scroll.current?.querySelector<HTMLElement>(`[data-cell="${b}"]`);
    if (at) ask(at, who.length === 1 ? people.find(p => p.id === who[0])!.name : `${who.length} người`, list);
  });
  const box = span && area(...span);
  const scroll = useNowShown(`${month} ${only}`);
  const canFill = `${month}-01` <= now;
  return (
    <>
        <div className={all ? 'tools att-tools on' : 'tools att-tools'}>
          {children}
          {edit && <select aria-label="Lọc bộ phận" value={dept} onChange={e => setDept(e.target.value)}>
          <option value="">Mọi bộ phận</option>{unitsOf(s).map(u => <option key={u.key} value={u.key}>{u.name}</option>)}
        </select>}
          {edit && <button type="button" role="switch" aria-checked={others} className="switch" onClick={() => setOthers(!others)}><i />Chấm cho người khác</button>}
          {all && <button type="button" disabled={!canFill} onClick={() => update(d => A.fillFromSchedule(d, month, now, () => newId('d')))}>Điền ngày trống theo lịch</button>}
        </div>
      {key.length > 0 && <ul className="att-key">
          {key.map(m => <li key={m.key}><i className={TONE[m.base]}>{m.short}</i>{m.name}</li>)}
      </ul>}
      <div className="scroll" ref={scroll} tabIndex={0} role="region" aria-label="Bảng chấm công">
        <table className="att">
          <thead><tr>
            <th className="name">Họ tên</th>
            <th className="sum">Công tháng</th><th className="sum">Ngày công tác</th><th className="sum">Ngày nghỉ</th>
            {days.map(d => {
              const text = <>{wd(d)}<small>{Number(d.slice(8))}</small></>;
              return (
                <th key={d} title={holidayOn(s, d) || undefined} className={d === now ? 'now' : only === null && isOff(s, d) ? 'off' : ''}>
                  {all ? <button type="button" aria-label={`Ghi cho mọi người ngày ${dm(d)}`} aria-haspopup="menu" onClick={e => ask(e.currentTarget, 'Mọi người', people.filter(p => p.active).map(p => ({ person: p.id, date: d })))}>{text}</button> : <span>{text}</span>}
                </th>
              );
            })}
          </tr></thead>
          <tbody>{people.map((p, row) => {
            const t = totals.get(p.id);
            return (
              <tr key={p.id} className={duty(p.id) ? 'mine' : ''}>
                <th className="name" scope="row" data-person={p.id}>{p.name}</th>
                <td className="sum"><b>{num(t?.score ?? 0)}</b></td><td className="sum">{num(t?.away ?? 0)}</td><td className="sum">{num(t?.leave ?? 0)}</td>
                {days.map((date, col) => {
                  const list = cells.get(p.id + date) ?? [];
                  const cls = (only === null && isOff(s, date) ? 'off' : '') + (bad.has(p.id + date) ? ' clash' : '')
                    + ((box && row >= box.top && row <= box.bottom && col >= box.left && col <= box.right) || picked.has(p.id + date) ? ' swept' : '');
                  const label = `${p.name}, ${wd(date)} ${dm(date)}: ${describe(list, s)}`;
                  return (
                    <td key={date} className={cls} onPointerEnter={() => over(`${row}|${col}`)} data-cell={`${row}|${col}`} onContextMenu={e => { e.preventDefault(); if (duty(p.id, date)) ask(e.currentTarget, p.name, [{ person: p.id, date }]); }}>
                      {duty(p.id, date)
                        ? <button type="button" aria-label={label} title={describe(list, s)} onPointerDown={e => start(e, `${row}|${col}`)}
                          aria-haspopup="menu" onClick={e => ask(e.currentTarget, p.name, [{ person: p.id, date }])}><Marks list={list} s={s} /></button>
                        : <span title={describe(list, s)}><Marks list={list} s={s} /></span>}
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

const describe = (list: Duty[], s: Settings) => A.SHIFTS.flatMap(x => list.filter(d => d.shift === x)
  .map(d => `${SHIFT_NAME[x]}: ${markAt(s, d.place).name}`)).join(', ') || 'chưa chấm';

/** Hai buổi giống nhau thì một nhãn, khác nhau thì nửa trên là sáng, nửa dưới là chiều. */
export function Marks({ list, s: set }: { list: Duty[]; s: Settings }) {
  const [s, c] = A.SHIFTS.map(x => list.find(d => d.shift === x)).map(d => d && markAt(set, d.place));
  if (!s && !c) return null;
  if (s && s.key === c?.key) return <i className={TONE[s.base]}>{s.short}</i>;
  return <>{[s, c].map((x, i) => <i key={i} className={x ? `half ${TONE[x.base]}` : 'half'}>{x ? x.short : '–'}</i>)}</>;
}
