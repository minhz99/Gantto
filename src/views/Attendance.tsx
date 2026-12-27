import { useMemo, useState, type ReactNode } from 'react';
import '../attendance.css';
import * as A from '../attendance';
import { useKept } from '../kept';
import * as L from '../logic';
import { openMenu, type Entry } from '../menu';
import { newId, update, useAccess, useStore } from '../store';
import { holidayOn, inUnit, isOff, markAt, openMarks, settingsOf, teamsOf } from '../settings';
import type { Base, Duty, Settings, Shift } from '../types';
import { dm, Stepper, useSweep, wd } from '../ui';

const num = (n: number) => String(n).replace('.', ',');
/** Màu theo nhóm. */
export const TONE: Record<Base, string> = { lam: 'att-VP', di: 'att-CT', nghi: 'att-NP' };
/** Thứ 2 đến Chủ nhật, theo số của `weekday`. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const SHIFT_NAME: Record<Shift, string> = { S: 'sáng', C: 'chiều' };
const HALVES = { ngay: ['Cả ngày', ['S', 'C']], sang: ['Buổi sáng', ['S']], chieu: ['Buổi chiều', ['C']] } as const;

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
  const [picked, setMark] = useState<string | null>(null);
  const mark = picked === '' || marks.some(m => m.key === picked) ? picked! : marks.find(m => m.base === 'lam')?.key ?? '';
  const [half, setHalf] = useState<keyof typeof HALVES>('ngay');
  /** Khối hoặc bộ phận. */
  const [dept, setDept] = useKept('cham-cong/khoi', '');
  const now = L.today();
  const days = L.monthDays(month).filter(d => only === null || L.weekday(d) === only);
  const totals = useMemo(() => A.totals(db, month), [db, month]);
  const cells = useMemo(() => L.groupBy(db.duties.filter(d => d.date.startsWith(month)), d => d.person + d.date), [db.duties, month]);
  const bad = useMemo(() => new Set(L.conflicts(db).map(c => c.person + c.date)), [db]);
  const people = db.people.filter(p => (p.active || totals.has(p.id)) && seesDuty(p.id) && inUnit(s, p, dept)).sort((a, b) => Number(b.id === me) - Number(a.id === me));
  /** Nút chọn loại công đã là chú giải. Dưới đó chỉ còn loại đã ngừng nhưng còn trong tháng này, hoặc mọi loại nếu không có nút. */
  const paints = people.some(p => duty(p.id));
  const key = [...(paints ? [] : marks), ...[...new Map([...cells.values()].flat().map(d => markAt(s, d.place)).map(m => [m.key, m])).values()].filter(m => m.off)];
  const paint = (list: A.Cell[]) => update(d => A.setMarks(d, list, [...HALVES[half][1]], mark, () => newId('d')));
  const put = (c: A.Cell, shifts: Shift[], m: string) => update(d => A.setMarks(d, [c], shifts, m, () => newId('d')));
  const cellMenu = (c: A.Cell, has: boolean): Entry[] => {
    const part = (label: string, shifts: Shift[]): Entry => ({ label, items: [...marks.map((m): Entry => ({ label: m.name, run: () => put(c, shifts, m.key) })), '-', { label: 'Để trống', run: () => put(c, shifts, '') }] });
    return duty(c.person, c.date) ? [...marks.map((m): Entry => ({ label: m.name, run: () => put(c, A.SHIFTS, m.key) })), '-', part('Chỉ buổi sáng', ['S']), part('Chỉ buổi chiều', ['C']), '-',
      has && { label: 'Xoá công ngày này', danger: true, run: () => put(c, A.SHIFTS, '') }] : [];
  };
  // Quét chuột qua nhiều ô để chấm một lượt cho cả vùng.
  const area = (a: string, b: string) => {
    const [r1, c1] = a.split('|').map(Number), [r2, c2] = b.split('|').map(Number);
    return { top: Math.min(r1, r2), bottom: Math.max(r1, r2), left: Math.min(c1, c2), right: Math.max(c1, c2) };
  };
  const { span, start, over } = useSweep((a, b) => {
    const { top, bottom, left, right } = area(a, b);
    paint(people.slice(top, bottom + 1).flatMap(p => days.slice(left, right + 1).filter(date => duty(p.id, date)).map(date => ({ person: p.id, date }))));
  });
  const box = span && area(...span);
  const canFill = `${month}-01` <= now;
  return (
    <>
        <div className={all ? 'tools att-tools on' : 'tools att-tools'}>
          {children}
          {edit && <select aria-label="Lọc khối" value={dept} onChange={e => setDept(e.target.value)}>
          <option value="">Mọi khối</option>{(['KT', 'KD'] as const).flatMap(d => [<option key={d} value={d}>{d === 'KT' ? s.tech : s.sales}</option>, ...teamsOf(s).filter(t => t.base === d).map(t => <option key={t.key} value={t.key}>{t.name}</option>)])}
        </select>}
          {paints && <><div className="seg" role="group" aria-label="Loại công sẽ ghi">
            {marks.map(m => (
              <button type="button" key={m.key} aria-pressed={mark === m.key} onClick={() => setMark(m.key)}><i className={TONE[m.base]}>{m.short}</i>{m.name}</button>
            ))}
            <button type="button" aria-pressed={mark === ''} onClick={() => setMark('')}>Xoá</button>
          </div>
          <select aria-label="Ghi cho buổi nào" value={half} onChange={e => setHalf(e.target.value as keyof typeof HALVES)}>
            {Object.entries(HALVES).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
          </select></>}
          {edit && <button type="button" role="switch" aria-checked={others} className="switch" onClick={() => setOthers(!others)}><i />Chấm cho người khác</button>}
          {all && <button type="button" disabled={!canFill} onClick={() => update(d => A.fillFromSchedule(d, month, now, () => newId('d')))}>Điền ngày trống theo lịch</button>}
        </div>
      {key.length > 0 && <ul className="att-key">
          {key.map(m => <li key={m.key}><i className={TONE[m.base]}>{m.short}</i>{m.name}</li>)}
      </ul>}
      <div className="scroll" tabIndex={0} role="region" aria-label="Bảng chấm công">
        <table className="att">
          <thead><tr>
            <th className="name">Họ tên</th>
            <th className="sum">Công tháng</th><th className="sum">Ngày công tác</th><th className="sum">Ngày nghỉ</th>
            {days.map(d => {
              const text = <>{wd(d)}<small>{Number(d.slice(8))}</small></>;
              return (
                <th key={d} title={holidayOn(s, d) || undefined} className={d === now ? 'now' : only === null && isOff(s, d) ? 'off' : ''}>
                  {all ? <button type="button" aria-label={`Ghi cho mọi người ngày ${dm(d)}`} onClick={() => paint(people.filter(p => p.active).map(p => ({ person: p.id, date: d })))}>{text}</button> : <span>{text}</span>}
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
                    + (box && row >= box.top && row <= box.bottom && col >= box.left && col <= box.right ? ' swept' : '');
                  const label = `${p.name}, ${wd(date)} ${dm(date)}: ${describe(list, s)}`;
                  return (
                    <td key={date} className={cls} onPointerEnter={() => over(`${row}|${col}`)} onContextMenu={e => openMenu(e, `${p.name}, ${wd(date)} ${dm(date)}`, cellMenu({ person: p.id, date }, list.length > 0))}>
                      {duty(p.id, date)
                        ? <button type="button" aria-label={label} title={describe(list, s)} onPointerDown={e => start(e, `${row}|${col}`)}
                          onClick={() => paint([{ person: p.id, date }])}><Marks list={list} s={s} /></button>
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
