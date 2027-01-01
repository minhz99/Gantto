import { useState, type FormEvent } from 'react';
import { labelOf } from '../customers';
import { update, useStore } from '../store';
import { Modal } from '../ui';

/** Chuyển nhiều dự án đang hạn chế người xem sang công khai một lượt. */
export function OpenUp({ onClose }: { onClose: () => void }) {
  const { db } = useStore();
  const [chosen, setChosen] = useState<string[]>([]);
  const list = db.projects.filter(p => !p.shared).sort((a, b) => a.company.localeCompare(b.company, 'vi'));
  const picked = list.filter(p => chosen.includes(p.id));
  const name = (id: string) => db.people.find(p => p.id === id)?.name;
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!picked.length) return;
    update(d => ({ ...d, projects: d.projects.map(p => (chosen.includes(p.id) ? { ...p, shared: true } : p)) }));
    onClose();
  };
  return (
    <Modal guard dirty={chosen.length > 0} title="Dự án đang hạn chế người xem" onClose={onClose}>
      <form onSubmit={save}>
        <div className="body">
          <label className="check"><input type="checkbox" checked={list.length > 0 && picked.length === list.length} onChange={e => setChosen(e.target.checked ? list.map(p => p.id) : [])} /><b>Chọn tất cả ({list.length})</b></label>
          {list.map(p => (
            <label key={p.id} className="check"><input type="checkbox" checked={chosen.includes(p.id)} onChange={e => setChosen(e.target.checked ? [...chosen, p.id] : chosen.filter(x => x !== p.id))} />
              <span>{labelOf(db, p)}{p.viewers.length > 0 && <small>Cho xem: {p.viewers.map(name).filter(Boolean).join(', ')}</small>}</span></label>
          ))}
        </div>
        <footer><button className="primary" disabled={!picked.length}>Cho mọi nhân viên xem{picked.length > 0 && ` (${picked.length})`}</button></footer>
      </form>
    </Modal>
  );
}
