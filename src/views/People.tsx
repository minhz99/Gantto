import { useDeferredValue, useEffect, useState, type FormEvent } from 'react';
import '../people.css';
import { useKept } from '../kept';
import * as L from '../logic';
import { pickPeople, type PersonKey, type PersonSort } from '../people';
import { newId, say, update, useAccess, useStore } from '../store';
import { isOver, nameKey, settingsOf, tidy, unitName, unitOf, unitsOf } from '../settings';
import { leadsOf } from '../units';
import type { Person, Settings } from '../types';
import { blend } from '../changes';
import { Clash, Field, Modal, NOT_BLANK, unlessClash } from '../ui';

export function People() {
  const { db } = useStore();
  const s = settingsOf(db);
  const access = useAccess();
  const [edit, setEdit] = useState<Person | null>(null);
  const month = L.today().slice(0, 7);
  const days = L.monthDays(month), all = L.withTrips(db).assignments;
  const trips = [...all, ...L.surveyWork(db.projects, all, db.trips, days[0], days.at(-1)!, s)].filter(a => a.date.startsWith(month) && L.onTrip(s, a));
  const [q, setQ] = useKept('nhan-su/tim', ''), [unit, setUnit] = useKept('nhan-su/bo-phan', ''), [sort, setSort] = useKept<PersonSort>('nhan-su/xep', null);
  const words = useDeferredValue(q);
  const list = db.people.map(p => ({
    p, unit: unitOf(s, p), unitName: unitName(s, p),
    // Nhân viên chỉ tải về dự án và lịch của mình, số của người khác đếm ra sẽ thiếu nên để trống.
    open: access.sees(p.id) ? db.projects.filter(x => L.isOpen(x) && leadsOf(x).includes(p.id)).length : 0,
    away: access.sees(p.id) ? new Set(trips.filter(a => a.person === p.id).map(a => a.date)).size : 0,
  }));
  const units = [...new Map(list.map(r => [r.unit, r.unitName]))];
  // Bộ phận đang lọc có thể vừa bị xoá hoặc hết người.
  const at = units.some(u => u[0] === unit) ? unit : '';
  const rows = pickPeople(list, words, at, sort);
  const [just, setJust] = useState<{ id: string; isNew: boolean } | null>(null), hidden = just && !rows.some(r => r.p.id === just.id) && db.people.find(p => p.id === just.id);
  useEffect(() => {
    if (!just) return;
    setJust(null);
    if (!hidden) return;
    if (just.isNew) { setQ(''); setUnit(''); } else say(`Đã lưu ${hidden.name}`);
  }, [just, hidden, setQ, setUnit]);
  const head = (by: PersonKey, label: string, n?: boolean) => {
    const on = sort?.by === by;
    return <th className={n ? 'n' : undefined} aria-sort={on ? (sort.down ? 'descending' : 'ascending') : undefined}>
      <button type="button" className="sort" onClick={() => setSort({ by, down: on && !sort.down })}>{label}<i aria-hidden="true">{on ? (sort.down ? '↓' : '↑') : ''}</i></button></th>;
  };
  return (
    <>
      <div className="tools">
        <input type="search" aria-label="Tìm người" placeholder="Tìm người" value={q} onChange={e => setQ(e.target.value)} />
        {units.length > 1 && <select aria-label="Bộ phận" value={at} onChange={e => setUnit(e.target.value)}>
          <option value="">Mọi bộ phận</option>
          {units.map(([key, name]) => <option key={key} value={key}>{name} ({list.filter(r => r.unit === key).length})</option>)}
        </select>}
        {access.admin && <button type="button" className="primary" onClick={() => setEdit({ id: '', name: '', short: '', ...place(s, (unitsOf(s).find(u => u.key === at) ?? unitsOf(s)[0]).key), active: true })}>Thêm người</button>}
      </div>
      {rows.length > 0 ? <div className="scroll" tabIndex={0} role="region" aria-label="Danh sách nhân sự">
        <table className="people">
          <thead><tr>{head('name', 'Họ tên')}{head('unit', 'Bộ phận')}{access.projects && <>{head('open', 'Dự án đang phụ trách', true)}{head('away', 'Ngày đi trong tháng', true)}</>}<th>Tình trạng</th></tr></thead>
          <tbody>{rows.map(({ p, open: n, away }) => {
            return (
              <tr key={p.id} data-person={p.id} className={p.active ? undefined : 'gone'}>
                <td className="name">{access.admin ? <button type="button" className="link" onClick={() => setEdit(p)}>{p.name}</button> : p.name}</td>
                <td>{unitName(s, p)}</td>
                {access.projects && (access.sees(p.id) ? <><td className={p.dept === 'KT' && isOver(s, L.openCount(db, p.id)) ? 'n red' : 'n'}>{n ? <a href={`#du-an/phu-trach/${p.id}`}>{n}</a> : n}</td>
                <td className="n">{p.dept === 'KT' || away ? away : ''}</td></> : <><td className="n" /><td className="n" /></>)}
                <td>{p.active ? 'Đang làm' : 'Đã nghỉ việc'}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div> : <p className="empty-note people-none">{q || at ? 'Không có ai khớp' : 'Chưa có ai'}
        {(q || at) && <button type="button" onClick={() => { setQ(''); setUnit(''); }}>Xoá lọc</button>}</p>}
      {edit && <PersonForm key={edit.id} initial={edit} onSaved={id => setJust({ id, isNew: !edit.id })} onClose={() => setEdit(null)} />}
    </>
  );
}

/** Chỗ ghi bộ phận của một người. */
const place = (s: Settings, key: string): Pick<Person, 'dept' | 'team'> => { const u = unitsOf(s).find(x => x.key === key); return { dept: u?.base ?? 'KT', team: key === 'KT' || key === 'KD' ? '' : key }; };

export function PersonForm({ initial, onSaved, onClose }: { initial: Person; onSaved?: (id: string) => void; onClose: () => void }) {
  const { db } = useStore(), s = settingsOf(db);
  const [p, setP] = useState(initial), [clash, setClash] = useState(false);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const name = tidy(p.name);
    if (!name) return;
    const called = (x: string) => x.split(' ').at(-1) ?? x, short = tidy(p.short);
    // Tên gọi do phần mềm tự đặt thì đổi theo họ tên.
    const own = p.id && short === initial.short && short === called(tidy(initial.name));
    const next = { ...p, name, short: own ? called(name) : short || called(name) };
    const saved = next.id ? unlessClash(() => blend(db.people.find(x => x.id === next.id), initial, next)) : next;
    if (!saved) return setClash(true);
    const id = next.id || newId('n');
    update(d => ({ ...d, people: next.id ? d.people.map(x => (x.id === id ? saved : x)) : [...d.people, { ...next, id }] }));
    onSaved?.(id);
    onClose();
  };
  return (
    <Modal guard title={p.id ? 'Sửa thông tin' : 'Thêm người'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body grid">
          <Field label="Họ tên" wide><input required {...NOT_BLANK} data-first={p.id ? undefined : true} value={p.name} onChange={e => setP({ ...p, name: e.target.value })} /></Field>
          <Field label="Tên gọi trên lịch"><input value={p.short} onChange={e => setP({ ...p, short: e.target.value })} /></Field>
          <Field label="Bộ phận"><select value={unitOf(s, p)} onChange={e => setP({ ...p, ...place(s, e.target.value) })}>
            {[...unitsOf(s), ...(unitsOf(s).some(u => u.key === unitOf(s, p)) ? [] : [{ key: unitOf(s, p), name: unitName(s, p) }])].map(u => <option key={u.key} value={u.key}>{u.name}</option>)}
          </select></Field>
          <label className="check wide"><input type="checkbox" checked={p.active} onChange={e => setP({ ...p, active: e.target.checked })} />Đang làm việc</label>
          {!!p.name.trim() && db.people.some(x => x.id !== p.id && nameKey(x.name) === nameKey(p.name)) && <p className="warn wide" role="alert">Nhân sự đã có người tên {p.name.trim()}.</p>}
          <Clash on={clash} gone={!!p.id && !db.people.some(x => x.id === p.id)} />
        </div>
        <footer><button className="primary">Lưu</button></footer>
      </form>
    </Modal>
  );
}
