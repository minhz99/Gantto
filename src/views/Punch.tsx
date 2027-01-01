// Chấm công trên điện thoại: hôm nay và hôm qua, mỗi buổi một lần bấm. Mất mạng vẫn chấm được, có mạng lại tự gửi.
import { useRef, useState } from 'react';
import '../attendance.css';
import '../punch.css';
import { TWICE } from '../actions';
import * as A from '../attendance';
import * as L from '../logic';
import { dutyOpen, inUnit, isOff, markAt, openMarks, settingsOf, staffMay } from '../settings';
import { newId, update, useStore, waitingShifts } from '../store';
import type { Shift } from '../types';
import { dm, wd } from '../ui';
import { Marks, TONE } from './Attendance';
import { UnitPick, useUnit } from './UnitPick';

const SHIFT_NAME: Record<Shift, string> = { S: 'Sáng', C: 'Chiều' };
const num = (n: number) => String(n).replace('.', ',');

export function Punch() {
  const { db, user, online } = useStore();
  const boss = user?.role === 'dieuphoi';
  const [picked, setPerson] = useState('');
  const [unit, setUnit] = useUnit('cham-cong/khoi');
  const person = (db.people.some(p => p.id === picked) && picked) || user?.person || ''; // người đang chọn có thể vừa bị xoá
  if (!user || (!user.person && !boss)) return <p className="empty-note">Tài khoản này chưa gắn với ai trong Nhân sự nên chưa chấm công được. Báo người quản lý dự án.</p>;
  const now = L.today(), pending = waitingShifts(), s = settingsOf(db), from = boss ? '' : dutyOpen(s, now);
  const days = boss || staffMay(s, 'cong') ? A.phoneDays(now).filter(d => d >= from) : [];
  return (
    <div className="punch">
      {boss && <div className="punch-pick"><UnitPick value={unit} onChange={setUnit} /><label className="punch-who">Chấm cho
        <select value={person} onChange={e => setPerson(e.target.value)}>
          {!person && <option value="">Chọn người</option>}
          {db.people.filter(p => (p.active && inUnit(s, p, unit)) || p.id === person).map(p => <option key={p.id} value={p.id}>{p.name}{p.id === user.person ? ' (bạn)' : ''}</option>)}
        </select>
      </label></div>}
      {!boss && !staffMay(s, 'cong') && <p className="empty-note">Công ty chưa cho nhân viên tự chấm công.</p>}
      {person && days.map(date => <Day key={date} person={person} date={date} label={date === now ? 'Hôm nay' : 'Hôm qua'} pending={pending} />)}
      {!online && <p className="punch-hint">Đang mất mạng. Công vừa chấm được giữ trên điện thoại này và tự gửi khi có mạng.</p>}
      {person && <Month person={person} month={now.slice(0, 7)} />}
    </div>
  );
}

function Day({ person, date, label, pending }: { person: string; date: string; label: string; pending: Set<string> }) {
  const { db } = useStore();
  const s = settingsOf(db), marks = openMarks(s);
  const list = A.punched(db.duties).filter(d => d.person === person && d.date === date);
  /** Chấm buổi còn trống hoặc xoá thì có nút biến mất hay hiện ra, các hàng xê dịch, nên cú thứ hai của chạm đúp sẽ trúng nút khác, có khi là nút Xoá. */
  const shifted = useRef(0);
  const put = (shifts: Shift[], mark: string) => {
    if (Date.now() - shifted.current < TWICE) return;
    if (!mark || shifts.some(x => !list.some(d => d.shift === x))) shifted.current = Date.now();
    update(d => A.setMarks(d, [{ person, date }], shifts, mark, () => newId('d')));
  };
  const hint = markAt(s, A.suggest(db, { person, date }));
  return (
    <section className="panel punch-day" aria-label={`${label}, ${wd(date)} ${dm(date)}`}>
      <div className="panel-head"><h2>{label} <small>{wd(date)} {dm(date)}</small></h2>{isOff(s, date) && <span className="tag">Ngày nghỉ</span>}</div>
      {!list.length && !hint.off && <button type="button" className="primary punch-all" onClick={() => put(A.SHIFTS, hint.key)}>{hint.name} cả ngày</button>}
      {A.SHIFTS.map(shift => {
        const d = list.find(x => x.shift === shift), m = d && markAt(s, d.place), wait = pending.has(`${person}|${date}|${shift}`);
        return (
          <div key={shift} className="punch-shift">
            <p><b>{SHIFT_NAME[shift]}</b> {m ? <i className={TONE[m.base]}>{m.name}</i> : <span className="punch-none">Chưa chấm</span>}{wait && <span className="tag wait">Đang chờ gửi</span>}</p>
            <div className="seg" role="group" aria-label={`Chấm buổi ${SHIFT_NAME[shift].toLowerCase()}`}>
              {marks.map(x => <button type="button" key={x.key} aria-pressed={m?.key === x.key} onClick={() => put([shift], x.key)}>{x.name}</button>)}
              {d && <button type="button" onClick={() => put([shift], '')}>Xoá</button>}
            </div>
          </div>
        );
      })}
    </section>
  );
}

/** Tháng của mình: tổng công và từng ngày, chỉ để xem. */
function Month({ person, month }: { person: string; month: string }) {
  const { db } = useStore();
  const s = settingsOf(db), t = A.totals(db, month).get(person), days = L.monthDays(month);
  const by = L.groupBy(A.punched(db.duties).filter(d => d.person === person && d.date.startsWith(month)), d => d.date);
  const lead = (L.weekday(days[0]) + 6) % 7;
  return (
    <section className="panel punch-month">
      <div className="panel-head"><h2>Tháng {Number(month.slice(5))}</h2></div>
      <p className="punch-sum"><span><b>{num(t?.score ?? 0)}</b> công</span><span><b>{num(t?.away ?? 0)}</b> ngày công tác</span><span><b>{num(t?.leave ?? 0)}</b> ngày nghỉ</span></p>
      <div className="punch-cal att" role="list">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => <b key={x} aria-hidden="true">{x}</b>)}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} aria-hidden="true" />)}
        {days.map(date => (
          <div key={date} role="listitem" className={(isOff(s, date) ? 'off ' : '') + (date === L.today() ? 'now' : '')} aria-label={`${wd(date)} ${dm(date)}`}>
            <small>{Number(date.slice(8))}</small><Marks list={by.get(date) ?? []} s={s} />
          </div>
        ))}
      </div>
    </section>
  );
}
