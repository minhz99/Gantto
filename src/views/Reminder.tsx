import { useEffect, useRef, useState } from 'react';
import type { User } from '../access';
import { DESKTOP } from '../backend';
import { notifyDesktop } from '../desktop';
import { today } from '../logic';
import { dueFor, type Due } from '../notices';
import { store, useStored } from '../personal';
import { MAX_DAYS, message, prefsKey, readPrefs, shownKey, type Prefs } from '../reminders';
import { useAccess, useStore } from '../store';
import { urgency } from '../track';
import { dmy, Field, leftText, swallowSecond } from '../ui';

export function DueItem({ due: { project, step }, now, onOpen }: { due: Due; now: string; onOpen: (id: string) => void }) {
  return (
    <li>
      <div className="due-line"><button type="button" className="link" onClick={() => onOpen(project.id)}>{project.company}</button><span className={`tag ${urgency(step.plan, now)}`}>{leftText(step.plan, now)}</span></div>
      <div>{step.name}, {dmy(step.plan)}</div>
    </li>
  );
}

/** Thẻ hiện ở góc màn hình, ở lại tới khi người dùng đóng. */
export function DuePopup({ due, onOpen, onAll, onClose }: { due: Due[]; onOpen: (id: string) => void; onAll: () => void; onClose: () => void }) {
  const now = today(), first = due.slice(0, 3);
  const card = useRef<HTMLDivElement>(null), [up, setUp] = useState(false);
  useEffect(() => swallowSecond, []);
  // Con trỏ bàn phím đi vào đúng chỗ thẻ đang che thì thẻ sang đầu kia của màn hình. Chờ một nhịp cho trang cuộn xong.
  useEffect(() => {
    const look = ({ target: el }: FocusEvent) => requestAnimationFrame(() => {
      const at = card.current?.getBoundingClientRect();
      if (!at || !(el instanceof Element) || el.closest('.due-pop, dialog')) return;
      const b = el.getBoundingClientRect(), near = 12;
      if (b.left > at.left - near && b.right < at.right + near && b.top > at.top - near && b.bottom < at.bottom + near) setUp(x => !x);
    });
    addEventListener('focusin', look);
    return () => removeEventListener('focusin', look);
  }, []);
  return (
    <div ref={card} className={up ? 'due-pop up' : 'due-pop'} role="alert">
      <h2>{message(due, now).title}</h2>
      <ul>{first.map(d => <DueItem key={d.project.id + d.step.key} due={d} now={now} onOpen={onOpen} />)}</ul>
      <div className="row"><button type="button" className="primary" onClick={onAll}>Xem tất cả</button><button type="button" onClick={onClose}>Đóng</button></div>
    </div>
  );
}

/** Giờ trong ngày, "08:00". Ô giờ của trình duyệt theo ngôn ngữ của Windows nên máy tiếng Anh hiện AM, PM. Nhận cả 8, 830, 8h30. */
export const timeOf = (text: string) => {
  const m = /^(\d{1,2})(?:\s*[:h.]\s*(\d{2})?|(\d{2}))?$/i.exec(text.trim()), h = Number(m?.[1]), n = Number(m?.[2] ?? m?.[3] ?? 0);
  return m && h < 24 && n < 60 ? `${String(h).padStart(2, '0')}:${String(n).padStart(2, '0')}` : '';
};
function TimeInput({ value, disabled, onChange }: { value: string; disabled?: boolean; onChange: (time: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null), bad = typed !== null && !timeOf(typed);
  const done = () => { const time = typed === null ? '' : timeOf(typed); if (time && time !== value) onChange(time); setTyped(null); };
  return <input inputMode="numeric" autoComplete="off" placeholder="08:00" maxLength={6} disabled={disabled} aria-invalid={bad || undefined} value={typed ?? value} onChange={e => {
    setTyped(e.target.value);
    if (/^\d{2}:\d{2}$/.test(e.target.value) && timeOf(e.target.value)) onChange(e.target.value);
  }} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') done(); }} />;
}

/** Cách nhắc của một người trên máy này. */
export function useReminders(user: User) {
  const { db } = useStore();
  const access = useAccess();
  const prefs = readPrefs(useStored(prefsKey(user.id)));
  return { prefs, dueNow: () => dueFor(db, user.person, today(), { ...prefs, all: prefs.all && access.edit }), canAll: access.edit };
}

export function ReminderForm({ user }: { user: User }) {
  const { prefs: v, canAll, dueNow } = useReminders(user);
  const [days, setDays] = useState(String(v.days)), [before, setBefore] = useState(v.days);
  const good = /^\d+$/.test(days) && Number(days) <= MAX_DAYS;
  const set = (part: Partial<Prefs>) => {
    store(prefsKey(user.id), JSON.stringify({ ...v, ...part }));
    store(shownKey(user.id), null); // vừa chỉnh thì báo lại theo cách mới
  };
  return (
    <div className="reminder">
      <label className="check"><input type="checkbox" checked={v.on} onChange={e => set({ on: e.target.checked })} /> Thông báo trên màn hình</label>
      <div className="row">
        <Field label="Báo trước (ngày)"><input type="number" min={0} max={MAX_DAYS} value={days} aria-invalid={!good} onFocus={() => setBefore(good ? Number(days) : v.days)} onChange={e => {
          setDays(e.target.value);
          const n = e.target.valueAsNumber;
          if (Number.isInteger(n) && n >= 0 && n <= MAX_DAYS) set({ days: n }); else set({ days: before }); // số đang sai thì giữ số cũ, không lấy phần gõ dở
        }} /></Field>
        <Field label="Giờ báo hằng ngày"><TimeInput disabled={!v.on} value={v.time} onChange={time => set({ time })} /></Field>
      </div>
      {!good && <p className="warn" role="alert">Số ngày báo trước từ 0 đến {MAX_DAYS}</p>}
      <label className="check"><input type="checkbox" checked={v.late} onChange={e => set({ late: e.target.checked })} /> Báo cả việc đã trễ</label>
      {canAll && <label className="check"><input type="checkbox" checked={v.all} onChange={e => set({ all: e.target.checked })} /> Báo cho mọi dự án</label>}
      {DESKTOP && <div className="row"><button type="button" onClick={() => void notifyDesktop(message(dueNow(), today()))}>Báo thử</button></div>}
    </div>
  );
}
