import { inUnit, settingsOf, unitLabel, unitsOf } from '../settings';
import { useStore } from '../store';
import type { Project, Unit } from '../types';
import { rowRole, unitRows, withUnits } from '../units';

const MOST = 20;
/** Các bộ phận phụ trách dự án: mỗi dòng một bộ phận, mỗi ô một người. */
export function LeadUnits({ value: p, off, onChange }: { value: Project; off: boolean; onChange: (p: Project) => void }) {
  const { db } = useStore(), s = settingsOf(db), rows = unitRows(s, p), all = unitsOf(s);
  const put = (list: Unit[]) => onChange(withUnits(s, p, list));
  const edit = (u: Unit, part: Partial<Unit>) => put(rows.map(x => (x === u ? { ...u, ...part } : x)));
  const left = all.filter(u => !rows.some(r => r.key === u.key));
  const taken = new Set(rows.flatMap(u => u.people));
  return (
    <div className="field wide" role="group" aria-label="Bộ phận phụ trách">
      <span>Bộ phận phụ trách</span>
      <ul className="lead-units">{rows.map(u => {
        const label = unitLabel(s, u.key), role = rowRole(s, rows, u), slots = Math.max(u.n, u.people.length);
        const options = (id: string) => {
          const free = db.people.filter(x => x.id === id || (x.active && !taken.has(x.id)));
          const own = free.filter(x => inUnit(s, x, u.key)), rest = free.filter(x => !own.includes(x));
          return <>{own.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            {rest.length > 0 && <optgroup label="Bộ phận khác">{rest.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}</>;
        };
        return (
          <li key={u.key}>
            <select aria-label="Bộ phận" value={u.key} disabled={off} onChange={e => edit(u, { key: e.target.value })}>
              <option value={u.key}>{label}</option>{left.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}
            </select>
            <div className="slots">{role && <small>{role}</small>}{Array.from({ length: slots }, (_, i) => {
              const id = u.people[i] ?? '';
              return (
                <select key={i} aria-label={slots > 1 ? `${label}, người ${i + 1}` : `Người của ${label}`} value={id} disabled={off} onChange={e => edit(u, { people: Object.assign([...u.people], { [Math.min(i, u.people.length)]: e.target.value }) })}>
                  <option value="">Chưa phân công</option>{options(id)}
                </select>
              );
            })}
              {!off && slots > 1 && u.people.length < slots && <button type="button" onClick={() => edit(u, { n: slots - 1 })}>Bớt</button>}
              {!off && slots < MOST && <button type="button" onClick={() => edit(u, { n: slots + 1 })}>Thêm người</button>}
            </div>
            {!off && <button type="button" className="danger" aria-label={`Bỏ bộ phận ${label}`} title="Bỏ bộ phận" disabled={rows.length < 2} onClick={() => put(rows.filter(x => x !== u))}>✕</button>}
          </li>
        );
      })}</ul>
      {!off && left.length > 0 && <div><button type="button" onClick={() => put([...rows, { key: left[0].key, n: 1, people: [] }])}>Thêm bộ phận</button></div>}
    </div>
  );
}
