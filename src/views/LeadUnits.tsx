import { inUnit, leadRoles, roleAt, roleName, roleUnit, settingsOf, unitsOf } from '../settings';
import { useStore } from '../store';
import type { Project, Unit } from '../types';
import { dropRow } from '../ui';
import { unitRows, withUnits } from '../units';

const MOST = 20;
/** Những người phụ trách dự án: mỗi dòng một vai trò, mỗi ô một người. */
export function LeadUnits({ value: p, off, onChange }: { value: Project; off: boolean; onChange: (p: Project) => void }) {
  const { db } = useStore(), s = settingsOf(db), rows = unitRows(s, p), roles = leadRoles(s);
  const put = (list: Unit[]) => onChange(withUnits(s, p, list));
  const edit = (u: Unit, part: Partial<Unit>) => put(rows.map(x => (x === u ? { ...u, ...part } : x)));
  // Bộ phận chưa có vai trò nào thì vẫn chọn thẳng được.
  const left = [...roles.map(r => ({ key: r.key, n: r.n })), ...unitsOf(s).filter(u => !roles.some(r => roleUnit(s, r.key) === u.key) && !roleAt(s, u.key).off).map(u => ({ key: u.key, n: 1 }))]
    .filter(x => !rows.some(r => r.key === x.key));
  const taken = new Set(rows.flatMap(u => u.people));
  return (
    <div className="field wide" role="group" aria-label="Người phụ trách">
      <span>Người phụ trách</span>
      <ul className="lead-units">{rows.map(u => {
        const label = roleName(s, u.key), unit = roleUnit(s, u.key), slots = Math.max(u.n, u.people.length);
        const options = (id: string) => {
          const free = db.people.filter(x => x.id === id || (x.active && !taken.has(x.id)));
          const own = free.filter(x => inUnit(s, x, unit)), rest = free.filter(x => !own.includes(x));
          return <>{own.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            {rest.length > 0 && <optgroup label="Bộ phận khác">{rest.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}</>;
        };
        return (
          <li key={u.key}>
            <select aria-label="Vai trò" value={u.key} disabled={off} onChange={e => edit(u, { key: e.target.value })}>
              <option value={u.key}>{label}</option>{left.map(x => <option key={x.key} value={x.key}>{roleName(s, x.key)}</option>)}
            </select>
            <div className="slots">{Array.from({ length: slots }, (_, i) => {
              const id = u.people[i] ?? '';
              return (
                <select key={i} aria-label={slots > 1 ? `${label}, người ${i + 1}` : label} value={id} disabled={off} onChange={e => edit(u, { people: Object.assign([...u.people], { [Math.min(i, u.people.length)]: e.target.value }) })}>
                  <option value="">Chưa phân công</option>{options(id)}
                </select>
              );
            })}
              {!off && slots > 1 && u.people.length < slots && <button type="button" onClick={() => edit(u, { n: slots - 1 })}>Bớt</button>}
              {!off && slots < MOST && <button type="button" onClick={() => edit(u, { n: slots + 1 })}>Thêm người</button>}
            </div>
            {!off && <button type="button" className="danger" aria-label={`Bỏ ${label}`} title="Bỏ vai trò" disabled={rows.length < 2} onClick={() => dropRow(() => put(rows.filter(x => x !== u)))}>✕</button>}
          </li>
        );
      })}</ul>
      {!off && left.length > 0 && <div><button type="button" data-add onClick={() => put([...rows, { ...left[0], people: [] }])}>Thêm vai trò</button></div>}
    </div>
  );
}
