import { useEffect, useId, useRef, type ReactNode } from 'react';
import { diffDays, weekday } from './logic';

export const dm = (d: string) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : '');
export const dmy = (d: string) => (d ? `${dm(d)}/${d.slice(0, 4)}` : '');
export const wd = (d: string) => ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][weekday(d)];

export const leftText = (d: string, now: string) => {
  const n = diffDays(now, d);
  return n < 0 ? `Trễ ${-n} ngày` : n === 0 ? 'Hôm nay' : `Còn ${n} ngày`;
};

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose(); }}>
      <header>
        <h2 id={id}>{title}</h2>
        <button type="button" className="ghost" onClick={onClose}>Đóng</button>
      </header>
      {children}
    </dialog>
  );
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={wide ? 'field wide' : 'field'}><span>{label}</span>{children}</label>;
}

export function Stepper({ label, onPrev, onNow, onNext, now }: {
  label: string; onPrev: () => void; onNow: () => void; onNext: () => void; now: string;
}) {
  return (
    <div className="stepper">
      <button type="button" onClick={onPrev} aria-label="Lùi">‹</button>
      <strong>{label}</strong>
      <button type="button" onClick={onNext} aria-label="Tiến">›</button>
      <button type="button" onClick={onNow}>{now}</button>
    </div>
  );
}
