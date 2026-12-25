import { useEffect, useState, type FormEvent } from 'react';
import { DESKTOP } from '../backend';
import { inBackground, notifyDesktop, setBackground } from '../desktop';
import { today } from '../logic';
import type { Due } from '../notices';
import { MAX_DAYS, message, type Prefs } from '../reminders';
import { dmy, Field, leftText } from '../ui';

export function DueItem({ due: { project, step }, now, onOpen }: { due: Due; now: string; onOpen: (id: string) => void }) {
  return (
    <li>
      <button type="button" className="link" onClick={() => onOpen(project.id)}>{project.company}</button>
      <div>{step.name}, {dmy(step.plan)} <span className={`tag${step.plan < now ? ' bad' : ''}`}>{leftText(step.plan, now)}</span></div>
    </li>
  );
}

/** Thẻ hiện ở góc màn hình, ở lại tới khi người dùng đóng. */
export function DuePopup({ due, onOpen, onAll, onClose }: { due: Due[]; onOpen: (id: string) => void; onAll: () => void; onClose: () => void }) {
  const now = today(), first = due.slice(0, 3);
  return (
    <div className="due-pop" role="alert">
      <h2>{message(due, now).title}</h2>
      <ul>{first.map(d => <DueItem key={d.project.id + d.step.key} due={d} now={now} onOpen={onOpen} />)}</ul>
      <div className="row"><button type="button" className="primary" onClick={onAll}>Xem tất cả</button><button type="button" onClick={onClose}>Đóng</button></div>
    </div>
  );
}

export function ReminderForm({ prefs, canAll, sample, onSave }: { prefs: Prefs; canAll: boolean; sample: (p: Prefs) => Due[]; onSave: (p: Prefs) => void }) {
  const [v, setV] = useState(prefs);
  const [back, setBack] = useState(DESKTOP && inBackground());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<Prefs>) => setV(x => ({ ...x, ...part }));
  useEffect(() => { setError(''); }, [v, back]);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!Number.isInteger(v.days) || v.days < 0 || v.days > MAX_DAYS) return setError(`Số ngày báo trước từ 0 đến ${MAX_DAYS}`);
    setBusy(true);
    try {
      if (DESKTOP && back !== inBackground()) await setBackground(back);
      onSave(v);
    } catch { setError('Máy này không cho chạy nền'); }
    setBusy(false);
  };
  return (
    <form className="body reminder" onSubmit={e => void save(e)}>
      <label className="check"><input type="checkbox" checked={v.on} onChange={e => set({ on: e.target.checked })} /> Thông báo trên màn hình</label>
      <div className="row">
        <Field label="Báo trước (ngày)"><input type="number" min={0} max={MAX_DAYS} required value={Number.isNaN(v.days) ? '' : v.days} onChange={e => set({ days: e.target.valueAsNumber })} /></Field>
        <Field label="Giờ báo hằng ngày"><input type="time" required disabled={!v.on} value={v.time} onChange={e => set({ time: e.target.value })} /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={v.late} onChange={e => set({ late: e.target.checked })} /> Báo cả việc đã trễ</label>
      {canAll && <label className="check"><input type="checkbox" checked={v.all} onChange={e => set({ all: e.target.checked })} /> Báo cho mọi dự án</label>}
      {DESKTOP && <label className="check"><input type="checkbox" checked={back} onChange={e => setBack(e.target.checked)} /> Vẫn báo khi đã đóng cửa sổ, mở cùng Windows</label>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button type="submit" className="primary" disabled={busy}>Lưu</button>
        {DESKTOP && <button type="button" onClick={() => void notifyDesktop(message(sample(v), today()))}>Báo thử</button>}
      </div>
    </form>
  );
}
