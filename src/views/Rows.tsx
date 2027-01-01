// Các phần dùng chung của danh sách sửa được trong Cài đặt: tên cột, tay nắm kéo thả, nút bớt, nút thêm.
import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { dropRow } from '../ui';

/** Danh sách có tên cột ở trên cùng. */
export const List = ({ className, heads, children }: { className: string; heads?: string[]; children: ReactNode }) =>
  <ul className={`own-steps ${className}`}>{heads && <li className="heads" aria-hidden="true">{heads.map((h, i) => <span key={h || i}>{h}</span>)}</li>}{children}</ul>;

/** Ô có tên cột đi kèm, hiện khi cửa sổ hẹp không còn dòng tên cột. */
export const Cell = ({ name, children }: { name: string; children: ReactNode }) => <div className="cell"><small aria-hidden="true">{name}</small>{children}</div>;

/** Kéo để đổi thứ tự, hoặc dùng phím mũi tên. Các dòng đổi chỗ được mang `data-key`. */
export function Grip({ name, onMove }: { name: string; onMove: (to: string) => void }) {
  const move = useRef(onMove), stop = useRef<() => void>(undefined);
  useEffect(() => { move.current = onMove; });
  useEffect(() => () => stop.current?.(), []);
  const grab = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button) return;
    const row = e.currentTarget.closest<HTMLElement>('li[data-key]'), id = e.pointerId;
    if (!row?.parentElement) return;
    const list = row.parentElement;
    row.classList.add('moving');
    // Nghe ở document vì dòng đang kéo đổi chỗ trong trang.
    const drag = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return;
      const rows = [...list.querySelectorAll<HTMLElement>(':scope > li[data-key]')], at = rows.indexOf(row);
      // Kéo nhanh ra ngoài danh sách thì tính là dòng đầu hoặc dòng cuối.
      const inside = rows.findIndex(r => { const b = r.getBoundingClientRect(); return ev.clientY >= b.top && ev.clientY <= b.bottom; });
      const over = ev.clientY < rows[0].getBoundingClientRect().top ? 0 : ev.clientY > rows.at(-1)!.getBoundingClientRect().bottom ? rows.length - 1 : inside;
      if (over < 0 || over === at) return;
      // Qua nửa dòng kia mới đổi, để hai dòng cao thấp khác nhau không nhảy qua lại.
      const b = rows[over].getBoundingClientRect(), middle = b.top + b.height / 2;
      if (over > at ? ev.clientY > middle : ev.clientY < middle) move.current(rows[over].dataset.key!);
    };
    const end = () => { row.classList.remove('moving'); document.removeEventListener('pointermove', drag); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); stop.current = undefined; };
    document.addEventListener('pointermove', drag);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
    stop.current = end;
  };
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const button = e.currentTarget, row = button.closest<HTMLElement>('li[data-key]');
    const next = (e.key === 'ArrowUp' ? row?.previousElementSibling : row?.nextElementSibling) as HTMLElement | null | undefined;
    if (!next?.dataset.key) return;
    onMove(next.dataset.key);
    requestAnimationFrame(() => button.focus());
  };
  return <button type="button" className="grip" aria-label={`Đổi thứ tự ${name}`} title="Kéo để đổi thứ tự" onPointerDown={grab} onKeyDown={key}>
    <svg viewBox="0 0 10 16" aria-hidden="true"><path d="M3 3h.01M7 3h.01M3 8h.01M7 8h.01M3 13h.01M7 13h.01" /></svg>
  </button>;
}

/** Bớt một dòng: `keep` là dữ liệu cũ đang dùng, nên chỉ ngừng dùng và thêm lại được. */
export const Drop = ({ name, what, keep, disabled, onOff, onDrop }: { name: string; what: string; keep: boolean; disabled?: boolean; onOff: () => void; onDrop: () => void }) =>
  <button type="button" className="danger" aria-label={`${keep ? 'Ngừng dùng' : 'Xoá'} ${what} ${name}`} title={keep ? 'Ngừng dùng' : `Xoá ${what}`} disabled={disabled} onClick={() => dropRow(keep ? onOff : onDrop)}>✕</button>;

/** Nút thêm dòng, kèm danh sách những dòng đã ngừng dùng để thêm lại. */
export function AddRow({ label, disabled, onAdd, off = [], onBack }: { label: string; disabled?: boolean; onAdd: () => void; off?: { key: string; name: string }[]; onBack?: (key: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const add = () => {
    onAdd();
    // Dòng mới là dòng chưa có tên, con trỏ vào sẵn đó để gõ luôn.
    requestAnimationFrame(() => [...box.current?.parentElement?.querySelectorAll<HTMLInputElement>('li[data-key] input[data-name]') ?? []].filter(x => !x.value).at(-1)?.focus());
  };
  return (
    <div className="add-row" ref={box}>
      <button type="button" data-add disabled={disabled} onClick={add}>{label}</button>
      {off.length > 0 && onBack && <select aria-label="Dùng lại mục đã ngừng" value="" onChange={e => onBack(e.target.value)}>
        <option value="">Dùng lại ({off.length})</option>{off.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}
      </select>}
    </div>
  );
}
