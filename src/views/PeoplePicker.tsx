import { useEffect, useRef, useState, type RefObject } from 'react';
import { plain } from '../customers';

/** Chọn nhiều người trong một danh sách thả xuống, có ô tìm. */
export const PeoplePicker = ({ people, ...rest }: Omit<Parameters<typeof Picker>[0], 'options' | 'none' | 'find'> & { people: Option[] }) => <Picker {...rest} options={people} none="Chưa chọn ai" find="Tìm người" />;

/** Bấm hoặc chuyển sang chỗ khác thì đóng danh sách đang thả xuống. */
export function useOutside(box: RefObject<HTMLDivElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector('.pick-list')?.scrollIntoView({ block: 'nearest' });
    const out = (e: Event) => {
      const at = e.target as Node, me = box.current;
      // Bấm vào nhãn thì hộp thoại chứa danh sách được trỏ tới, không phải là rời đi.
      if (!me?.contains(at) && !(e.type === 'focusin' && at.contains(me))) close();
    };
    document.addEventListener('pointerdown', out);
    document.addEventListener('focusin', out);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('focusin', out); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}

interface Option { id: string; name: string }
/** Chọn nhiều mục. Không có `find` thì không hiện ô tìm. */
export function Picker({ label, options, value, onChange, disabled, none, find }: {
  label: string; options: Option[]; value: string[]; onChange: (ids: string[]) => void; disabled?: boolean; none: string; find?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  useOutside(box, open, () => setOpen(false));
  const names = options.filter(p => value.includes(p.id)).map(p => p.name);
  const found = options.filter(p => plain(p.name).includes(plain(q.trim())));
  return (
    <div className="field pick" ref={box} onKeyDown={e => {
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); // không gửi cả biểu mẫu
    }}>
      <span>{label}</span>
      <button type="button" className="pick-open" disabled={disabled} aria-expanded={open} aria-label={`${label}: ${names.join(', ') || none.toLowerCase()}`} title={names.join(', ')} onClick={() => setOpen(!open)}>
        <span>{names.join(', ') || none}</span>{names.length > 1 && <b>{names.length}</b>}
      </button>
      {open && <div className="pick-list" role="group" aria-label={label}>
        {find && <input type="search" aria-label={find} placeholder={find} autoFocus value={q} onChange={e => setQ(e.target.value)} />}
        <div>{found.map(p => (
          <label key={p.id} className="check"><input type="checkbox" checked={value.includes(p.id)}
            onChange={e => onChange(e.target.checked ? [...value, p.id] : value.filter(v => v !== p.id))} />{p.name}</label>
        ))}</div>
      </div>}
    </div>
  );
}
