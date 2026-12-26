import { useState, type FormEvent } from 'react';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import { deptName, isOver, settingsOf } from '../settings';
import type { Dept, Person } from '../types';
import { Field, Modal } from '../ui';

export function People() {
  const { db } = useStore();
  const s = settingsOf(db);
  const access = useAccess();
  const [edit, setEdit] = useState<Person | null>(null);
  const month = L.today().slice(0, 7);
  const days = L.monthDays(month), all = L.withTrips(db).assignments;
  const trips = [...all, ...L.surveyWork(db.projects, all, days[0], days.at(-1)!, s)].filter(a => a.date.startsWith(month) && L.onTrip(s, a));
  return (
    <>
      {access.admin && <div className="tools">
        <button type="button" className="primary" onClick={() => setEdit({ id: '', name: '', short: '', dept: 'KT', active: true })}>Thêm người</button>
      </div>}
      <div className="scroll">
        <table>
          <thead><tr><th>Họ tên</th><th>Khối</th>{access.projects && <><th>Dự án đang phụ trách</th><th>Ngày đi trong tháng</th></>}<th>Tình trạng</th></tr></thead>
          <tbody>{db.people.map(p => {
            const n = db.projects.filter(x => L.isOpen(x) && (x.tech === p.id || x.sales === p.id)).length;
            const away = new Set(trips.filter(a => a.person === p.id).map(a => a.date)).size;
            return (
              <tr key={p.id} data-person={p.id}>
                <td className="name">{access.admin ? <button type="button" className="link" onClick={() => setEdit(p)}>{p.name}</button> : p.name}</td>
                <td>{deptName(s, p.dept)}</td>
                {access.projects && <><td className={p.dept === 'KT' && isOver(s, n) ? 'red' : ''}>{n}</td>
                <td>{p.dept === 'KT' ? away : ''}</td></>}
                <td>{p.active ? 'Đang làm' : 'Đã nghỉ việc'}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      {edit && <PersonForm key={edit.id} initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

export function PersonForm({ initial, onClose }: { initial: Person; onClose: () => void }) {
  const s = settingsOf(useStore().db);
  const [p, setP] = useState(initial);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const name = p.name.trim();
    if (!name) return;
    const next = { ...p, name, short: p.short.trim() || (name.split(' ').at(-1) ?? name) };
    update(d => ({ ...d, people: next.id ? d.people.map(x => (x.id === next.id ? next : x)) : [...d.people, { ...next, id: newId('n') }] }));
    onClose();
  };
  return (
    <Modal guard title={p.id ? 'Sửa thông tin' : 'Thêm người'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body grid">
          <Field label="Họ tên" wide><input required data-first={p.id ? undefined : true} value={p.name} onChange={e => setP({ ...p, name: e.target.value })} /></Field>
          <Field label="Tên gọi trên lịch"><input value={p.short} onChange={e => setP({ ...p, short: e.target.value })} /></Field>
          {/* Đổi khối của người đã có việc sẽ làm mất họ khỏi lịch, nên chỉ chọn khi thêm mới. */}
          <Field label="Khối"><select value={p.dept} disabled={!!p.id} onChange={e => setP({ ...p, dept: e.target.value as Dept })}><option value="KT">{s.tech}</option><option value="KD">{s.sales}</option></select></Field>
          <label className="check wide"><input type="checkbox" checked={p.active} onChange={e => setP({ ...p, active: e.target.checked })} />Đang làm việc</label>
        </div>
        <footer><button className="primary">Lưu</button></footer>
      </form>
    </Modal>
  );
}
