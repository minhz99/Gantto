import { today } from '../logic';
import { change, labelOf, move, spanOf, UNITS, type Period, type Unit } from '../period';
import { swallowSecond } from '../ui';

/** Chọn khoảng thời gian. `compact` thu các lựa chọn vào một ô xổ xuống. `none` là nhãn của lựa chọn "không lọc", không truyền thì luôn phải có một khoảng. */
export function PeriodPicker({ value, units, onChange, none, compact }: { value: Period | null; units: Unit[]; onChange: (p: Period | null) => void; none?: string; compact?: boolean }) {
  const step = (by: number) => value && onChange(move(value, by));
  const now = today(), span = value && spanOf(value), away = !!span && (now < span.start || now > span.end);
  return (
    <div className="period" role="group" aria-label="Khoảng thời gian">
      {compact && <select aria-label="Đơn vị thời gian" value={value?.unit ?? ''} onChange={e => { const u = e.target.value as Unit | ''; onChange(!u ? null : value ? change(value, u) : { unit: u, at: now }); }}>
        {none && <option value="">{none}</option>}{units.map(u => <option key={u} value={u}>{UNITS[u]}</option>)}
      </select>}
      {!compact && (units.length > 1 || none) && <div className="seg">
        {none && <button type="button" aria-pressed={!value} onClick={() => onChange(null)}>{none}</button>}
        {units.map(u => <button type="button" key={u} aria-pressed={value?.unit === u} onClick={() => {
          if (!value) swallowSecond(); // cụm Lùi, Tiến sắp hiện ra, có thể đúng chỗ đang bấm đúp
          onChange(value ? change(value, u) : { unit: u, at: today() });
        }}>{UNITS[u]}</button>)}
      </div>}
      {value && <div className="period-at">
        <button type="button" onClick={() => step(-1)} aria-label="Lùi">‹</button>
        <button type="button" className="period-now" title="Về hiện tại" onClick={() => onChange({ ...value, at: today() })}>{labelOf(value)}</button>
        <button type="button" onClick={() => step(1)} aria-label="Tiến">›</button>
      </div>}
      {/* Luôn giữ chỗ: hiện ra rồi mới có chỗ thì đẩy cụm Lùi, Tiến đi, cú bấm Tiến kế tiếp trúng nút này. */}
      {value && <button type="button" disabled={!away} onClick={() => onChange({ ...value, at: now })}>Hiện tại</button>}
    </div>
  );
}
