import { useEffect, useRef, useState } from 'react';
import type { Person } from '../types';

/** Chọn nhiều người trong một danh sách thả xuống, có ô tìm. */
export function PeoplePicker({ label, people, value, onChange, disabled }: {
  label: string; people: Person[]; value: string[]; onChange: (ids: string[]) => void; disabled?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector('.pick-list')?.scrollIntoView({ block: 'nearest' });
    const out = (e: Event) => {
      const at = e.target as Node, me = box.current;
      // Bấm vào nhãn thì hộp thoại chứa danh sách được trỏ tới, không phải là rời đi.
      if (!me?.contains(at) && !(e.type === 'focusin' && at.contains(me))) setOpen(false);
    };
    document.addEventListener('pointerdown', out);
    document.addEventListener('focusin', out);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('focusin', out); };
  }, [open]);
  const names = people.filter(p => value.includes(p.id)).map(p => p.name);
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
  const found = people.filter(p => plain(p.name).includes(plain(q.trim())));
  return (
    <div className="field pick" ref={box} onKeyDown={e => {
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); // không gửi cả biểu mẫu
    }}>
      <span>{label}</span>
      <button type="button" className="pick-open" disabled={disabled} aria-expanded={open} aria-label={`${label}: ${names.join(', ') || 'chưa chọn ai'}`} title={names.join(', ')} onClick={() => setOpen(!open)}>
        <span>{names.join(', ') || 'Chưa chọn ai'}</span>{names.length > 1 && <b>{names.length}</b>}
      </button>
      {open && <div className="pick-list" role="group" aria-label={label}>
        <input type="search" aria-label="Tìm người" placeholder="Tìm người" autoFocus value={q} onChange={e => setQ(e.target.value)} />
        <div>{found.map(p => (
          <label key={p.id} className="check"><input type="checkbox" checked={value.includes(p.id)}
            onChange={e => onChange(e.target.checked ? [...value, p.id] : value.filter(v => v !== p.id))} />{p.name}</label>
        ))}</div>
      </div>}
    </div>
  );
}
