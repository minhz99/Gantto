import { useKept } from '../kept';
import { settingsOf, unitName, unitOf } from '../settings';
import { useStore } from '../store';

/** Các bộ phận đang có người. */
function useUnits(): [string, string][] {
  const { db } = useStore(), s = settingsOf(db);
  return [...new Map(db.people.map(p => [unitOf(s, p), unitName(s, p)]))];
}
/** Bộ phận đang lọc, nhớ theo từng trang. Bộ phận vừa bị xoá hoặc hết người thì coi như không lọc. */
export function useUnit(key: string | null): [string, (unit: string) => void] {
  const [unit, setUnit] = useKept(key, ''), units = useUnits();
  return [units.some(u => u[0] === unit) ? unit : '', setUnit];
}
/** Ô lọc theo bộ phận. Công ty chỉ có một bộ phận thì không cần. */
export function UnitPick({ value, onChange }: { value: string; onChange: (unit: string) => void }) {
  const units = useUnits();
  if (units.length < 2) return null;
  return <select aria-label="Lọc bộ phận" value={value} onChange={e => onChange(e.target.value)}>
    <option value="">Mọi bộ phận</option>{units.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
  </select>;
}
