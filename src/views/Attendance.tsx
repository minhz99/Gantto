import { useMemo, useState, type ReactNode } from 'react';
import '../attendance.css';
import * as A from '../attendance';
import { useKept } from '../kept';
import * as L from '../logic';
import { dropMenu, type Entry } from '../menu';
import { store, useStored } from '../personal';
import { newId, tell, update, updateSaying, useAccess, useStore } from '../store';
import { holidayOn, inUnit, isOff, markAt, openMarks, settingsOf, unitsOf } from '../settings';
import type { Base, Db, Duty, Person, Settings, Shift } from '../types';
import { dm, Stepper, useNowShown, useSweep, wd } from '../ui';

const num = (n: number) => String(n).replace('.', ',');
/** Màu theo nhóm. */
export const TONE: Record<Base, string> = { lam: 'att-VP', di: 'att-CT', nghi: 'att-NP' };
/** Góc nhìn dùng lần trước, nhớ trên từng máy. */
const VIEW = 'quan-ly-du-an/cham-cong';
/** Thứ 2 đến Chủ nhật, theo số của `weekday`. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const SHIFT_NAME: Record<Shift, string> = { S: 'sáng', C: 'chiều' };

export function Attendance() {
  const [at, setAt] = useKept('cham-cong/ngay', L.today()), month = at.slice(0, 7);
  const seen = useStored(VIEW) === 'noi';
  const [only, setOnly] = useKept<number | null>('cham-cong/thu', null);
  // Luôn tắt khi mới vào trang, để không chấm nhầm cho người khác.
  const [others, setOthers] = useState(false);
  const { db } = useStore(), { seesDuty, me } = useAccess();
  // Chỉ xem được công của mình thì xếp theo nơi không có gì để xem.
  const many = db.people.some(p => p.id !== me && seesDuty(p.id)), byPlace = many && seen, week = byPlace && only === null;
  const toMonth = (n: number) => { const m = L.addMonths(month, n), now = L.today(); setAt(now.startsWith(m) ? now : `${m}-01`); };
  const from = L.monday(at), to = L.addDays(from, 6);
  const days = week ? L.range(from, to) : L.monthDays(month).filter(d => only === null || L.weekday(d) === only);
  const head = <>
    {many && <div className="seg" role="group" aria-label="Góc nhìn">
      {([['', 'Theo người'], ['noi', 'Theo nơi']] as const).map(([k, label]) => <button type="button" key={k} aria-pressed={byPlace === !!k} onClick={() => store(VIEW, k)}>{label}</button>)}
    </div>}
    {week ? <Stepper label={`${dm(from)} – ${dm(to)}`} now="Tuần này" onPrev={() => setAt(L.addDays(at, -7))} onNext={() => setAt(L.addDays(at, 7))} onNow={() => setAt(L.today())} />
      : <Stepper label={`Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`} now="Tháng này" onPrev={() => toMonth(-1)} onNext={() => toMonth(1)} onNow={() => setAt(L.today())} />}
    <select aria-label="Lọc ngày" value={only ?? ''} onChange={e => setOnly(e.target.value === '' ? null : Number(e.target.value))}>
      <option value="">Mọi ngày</option>{WEEK.map(n => <option key={n} value={n}>{n ? `Thứ ${n + 1}` : 'Chủ nhật'}</option>)}
    </select>
  </>;
  return byPlace ? <Places days={days} week={week}>{head}</Places> : <Month month={month} days={days} only={only} others={others} setOthers={setOthers}>{head}</Month>;
}

function DeptPick({ s, value, onChange }: { s: Settings; value: string; onChange: (key: string) => void }) {
  return <select aria-label="Lọc bộ phận" value={value} onChange={e => onChange(e.target.value)}>
    <option value="">Mọi bộ phận</option>{unitsOf(s).map(u => <option key={u.key} value={u.key}>{u.name}</option>)}
  </select>;
}

/** Mỗi loại công một hàng, mỗi ngày một cột, trong ô là những người ở đó. Chỉ để xem. */
function Places({ days, week, children }: { days: string[]; week: boolean; children: ReactNode }) {
  const { db } = useStore(), { edit, seesDuty, me } = useAccess(), s = settingsOf(db), now = L.today();
  const [dept, setDept] = useKept('cham-cong/khoi', '');
  const people = useMemo(() => new Map(db.people.filter(p => seesDuty(p.id) && inUnit(s, p, dept)).map(p => [p.id, p])), [db.people, seesDuty, s, dept]);
  const { rows, missing } = A.byPlace(db, [...people.values()], days);
  const scroll = useNowShown(days[0] + days.length);
  let office = 0; // các nơi làm việc khác nhau thì khác màu
  const who = (h: A.Here) => {
    const p = people.get(h.person)!;
    return <li key={p.id} className={p.id === me ? 'mine' : undefined} title={p.name + (h.shift ? `, chỉ buổi ${SHIFT_NAME[h.shift]}` : '')}>{p.short || p.name}{h.shift && <small>{h.shift === 'S' ? 'Sáng' : 'Chiều'}</small>}</li>;
  };
  const lines: { key: string; name: string; tone: string; at: Map<string, A.Here[]> }[] = rows.map(({ mark, days: at }) => ({ key: mark.key, name: mark.name, tone: mark.base === 'lam' ? `at-lam${office++ % 4}` : `at-${mark.base}`, at }));
  if (missing.size) lines.push({ key: 'chua-cham', name: 'Chưa chấm', tone: 'at-none', at: new Map([...missing].map(([d, ids]) => [d, ids.map(person => ({ person }))])) });
  // Nơi không có ai thì xuống dưới cùng, màu vẫn giữ theo thứ tự trong Cài đặt.
  lines.sort((a, b) => Number(!a.at.size) - Number(!b.at.size));
  const row = ({ key, name, tone, at }: (typeof lines)[number]) => (
    <tr key={key} className={tone}>
      <th className="name" scope="row">{name}</th>
      {days.map(d => { const list = at.get(d) ?? []; return <td key={d} className={week && isOff(s, d) ? 'off' : undefined}>{list.length > 0 && <><b>{list.length} người</b><ul>{list.map(who)}</ul></>}</td>; })}
    </tr>
  );
  return (
    <>
      <div className="tools att-tools">{children}{edit && <DeptPick s={s} value={dept} onChange={setDept} />}</div>
      <div className="scroll fit" ref={scroll} tabIndex={0} role="region" aria-label="Chấm công theo nơi">
        <table className="places">
          <thead><tr><th className="name">Nơi</th>{days.map(d => <th key={d} title={holidayOn(s, d) || undefined} className={d === now ? 'now' : undefined}>{wd(d)} {dm(d)}</th>)}</tr></thead>
          <tbody>{lines.map(row)}</tbody>
        </table>
      </div>
    </>
  );
}

/** `children` là phần chọn tháng, chọn thứ, nằm đầu hàng nút. */
function Month({ month, days, only, others, setOthers, children }: { month: string; days: string[]; only: number | null; others: boolean; setOthers: (on: boolean) => void; children: ReactNode }) {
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
    const list = people.slice(top, bottom + 1).filter(p => p.active || top === bottom).flatMap(p => days.slice(left, right + 1).filter(date => duty(p.id, date)).map(date => ({ person: p.id, date })));
    const who = [...new Set(list.map(c => c.person))], at = scroll.current?.querySelector<HTMLElement>(`[data-cell="${b}"]`);
    if (at) ask(at, who.length === 1 ? people.find(p => p.id === who[0])!.name : `${who.length} người`, list);
  });
  const box = span && area(...span);
  const scroll = useNowShown(`${month} ${only}`);
  const canFill = `${month}-01` <= now;
  const fill = () => {
    const shown = (p: Person, date: string) => inUnit(s, p, dept) && days.includes(date);
    const run = (d: Db) => A.fillFromSchedule(d, month, now, () => newId('d'), shown), marked = (d: Db) => new Set(A.punched(d.duties).map(x => x.person + x.date)).size;
    const n = marked(run(db)) - marked(db);
    const early = A.tooEarly(db, month, now, shown), who = early.length === 1 ? db.people.find(p => p.id === early[0])!.name : `${early.length} người`;
    const but = early.length ? `, không tính những ngày trước khi thêm ${who} vào Nhân sự` : '';
    if (n) updateSaying(`Đã điền ${n} ngày công${but}`, run); else tell(`Không còn ngày trống nào để điền${but}.`);
  };
  return (
    <>
        <div className={all ? 'tools att-tools on' : 'tools att-tools'}>
          {children}
          {edit && <DeptPick s={s} value={dept} onChange={setDept} />}
          {edit && <button type="button" role="switch" aria-checked={others} className="switch" onClick={() => setOthers(!others)}><i />Chấm cho người khác</button>}
          {all && <button type="button" disabled={!canFill} onClick={fill}>Điền ngày trống theo lịch</button>}
        </div>
      {key.length > 0 && <ul className="att-key">
          {key.map(m => <li key={m.key}><i className={TONE[m.base]}>{m.short}</i>{m.name}</li>)}
      </ul>}
      <div className="scroll fit" ref={scroll} tabIndex={0} role="region" aria-label="Bảng chấm công">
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
      {!people.length && <p className="empty-note">{dept ? 'Không có ai khớp' : 'Chưa có ai'}</p>}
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
