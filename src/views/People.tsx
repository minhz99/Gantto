import { useState, type FormEvent } from 'react';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import { isOver, settingsOf, unitName, unitOf, unitsOf } from '../settings';
import { leadsOf } from '../units';
import type { Person, Settings } from '../types';
import { blend } from '../changes';
import { Clash, Field, Modal, unlessClash } from '../ui';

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
        <button type="button" className="primary" onClick={() => setEdit({ id: '', name: '', short: '', ...place(s, unitsOf(s)[0].key), active: true })}>Thêm người</button>
      </div>}
      <div className="scroll" tabIndex={0} role="region" aria-label="Danh sách nhân sự">
        <table>
          <thead><tr><th>Họ tên</th><th>Bộ phận</th>{access.projects && <><th>Dự án đang phụ trách</th><th>Ngày đi trong tháng</th></>}<th>Tình trạng</th></tr></thead>
          <tbody>{db.people.map(p => {
            const n = db.projects.filter(x => L.isOpen(x) && leadsOf(x).includes(p.id)).length;
            const away = new Set(trips.filter(a => a.person === p.id).map(a => a.date)).size;
            return (
              <tr key={p.id} data-person={p.id}>
                <td className="name">{access.admin ? <button type="button" className="link" onClick={() => setEdit(p)}>{p.name}</button> : p.name}</td>
                <td>{unitName(s, p)}</td>
                {access.projects && <><td className={p.dept === 'KT' && isOver(s, n) ? 'red' : ''}>{n ? <a href={`#du-an/open/${p.id}`}>{n}</a> : n}</td>
                <td>{p.dept === 'KT' || away ? away : ''}</td></>}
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

/** Chỗ ghi bộ phận của một người. */
const place = (s: Settings, key: string): Pick<Person, 'dept' | 'team'> => { const u = unitsOf(s).find(x => x.key === key); return { dept: u?.base ?? 'KT', team: key === 'KT' || key === 'KD' ? '' : key }; };

export function PersonForm({ initial, onClose }: { initial: Person; onClose: () => void }) {
  const { db } = useStore(), s = settingsOf(db);
  const [p, setP] = useState(initial), [clash, setClash] = useState(false);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const name = p.name.trim();
    if (!name) return;
    const next = { ...p, name, short: p.short.trim() || (name.split(' ').at(-1) ?? name) };
    const saved = next.id ? unlessClash(() => blend(db.people.find(x => x.id === next.id), initial, next)) : next;
    if (!saved) return setClash(true);
    update(d => ({ ...d, people: next.id ? d.people.map(x => (x.id === next.id ? saved : x)) : [...d.people, { ...next, id: newId('n') }] }));
    onClose();
  };
  return (
    <Modal guard title={p.id ? 'Sửa thông tin' : 'Thêm người'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body grid">
          <Field label="Họ tên" wide><input required data-first={p.id ? undefined : true} value={p.name} onChange={e => setP({ ...p, name: e.target.value })} /></Field>
          <Field label="Tên gọi trên lịch"><input value={p.short} onChange={e => setP({ ...p, short: e.target.value })} /></Field>
          <Field label="Bộ phận"><select value={unitOf(s, p)} onChange={e => setP({ ...p, ...place(s, e.target.value) })}>
            {[...unitsOf(s), ...(unitsOf(s).some(u => u.key === unitOf(s, p)) ? [] : [{ key: unitOf(s, p), name: unitName(s, p) }])].map(u => <option key={u.key} value={u.key}>{u.name}</option>)}
          </select></Field>
          <label className="check wide"><input type="checkbox" checked={p.active} onChange={e => setP({ ...p, active: e.target.checked })} />Đang làm việc</label>
          <Clash on={clash} />
        </div>
        <footer><button className="primary">Lưu</button></footer>
      </form>
    </Modal>
  );
}
