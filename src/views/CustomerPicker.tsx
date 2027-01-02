import { useRef, useState } from 'react';
import { calledOf, clientsOf, findClient, plain } from '../customers';
import { useStore } from '../store';
import { Drop, useOutside } from '../ui';

/** Chọn khách hàng của dự án, tìm theo tên gọi hoặc tên công ty. `value` là tên gọi. `onAdd` mở biểu mẫu thêm khách hàng với tên vừa gõ, biểu mẫu đó phải nằm ngoài biểu mẫu dự án. */
export function CustomerPicker({ value, onChange, onAdd, disabled, first }: { value: string; onChange: (called: string) => void; onAdd: (name: string) => void; disabled?: boolean; first?: boolean }) {
  const { db } = useStore();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [q, setQ] = useState('');
  useOutside(box, open, () => setOpen(false));
  const words = plain(q.trim()), now = findClient(db, value);
  const found = clientsOf(db).filter(c => plain(`${c.name} ${c.short}`).includes(words));
  /** Danh sách sắp đóng, con trỏ về nút mở nó. Biểu mẫu thêm khách hàng mở sau đó, đóng lại thì cũng về nút này. */
  const back = () => box.current?.querySelector<HTMLElement>('.pick-open')?.focus();
  const take = (called: string) => { onChange(called); setOpen(false); setQ(''); back(); };
  return (
    <div className="field pick" ref={box}>
      <span>Khách hàng</span>
      <button type="button" className="pick-open" disabled={disabled} data-first={first || undefined} aria-expanded={open} aria-label={value ? `Khách hàng: ${value}` : 'Chọn khách hàng'} title={now?.name ?? value} onClick={() => { setQ(''); setOpen(!open); }}><span>{value || 'Chọn khách hàng'}</span></button>
      {open && <Drop className="pick-list" label="Khách hàng" wide>
        <input type="search" aria-label="Tìm khách hàng" placeholder="Tìm khách hàng" autoFocus value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (words && found.length === 1) take(calledOf(found[0])); } }} />
        <div>{found.map(c => <button type="button" key={c.id || c.name} className="pick-one" aria-pressed={c === now} onClick={() => take(calledOf(c))}><span>{calledOf(c)}</span>{c.short && <small>{c.name}</small>}</button>)}</div>
        <button type="button" onClick={() => { back(); onAdd(found.length ? '' : q.trim()); setOpen(false); setQ(''); }}>{q.trim() && !found.length ? `Thêm khách hàng “${q.trim()}”` : 'Thêm khách hàng'}</button>
      </Drop>}
    </div>
  );
}
