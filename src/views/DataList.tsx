import type { DataItem } from '../types';
import { addRow, dropRow, NOT_BLANK } from '../ui';

const STATES: Record<DataItem['state'], string> = { thieu: 'Thiếu', co: 'Đã có', khong: 'Không áp dụng' };

/** Danh sách số liệu xin khách hàng, đánh dấu từng mục. */
export function DataList({ value, onChange }: { value: DataItem[]; onChange: (v: DataItem[]) => void }) {
  const set = (i: number, v: Partial<DataItem>) => onChange(value.map((x, j) => (j === i ? { ...x, ...v } : x)));
  return (
    <>
      {value.length > 0 && <ul className="data-list">{value.map((x, i) => (
        <li key={i}>
          <input required data-name {...NOT_BLANK} aria-label="Tên số liệu" value={x.name} onChange={e => set(i, { name: e.target.value })} />
          <select aria-label={`Tình trạng ${x.name}`} className={x.state} value={x.state} onChange={e => set(i, { state: e.target.value as DataItem['state'] })}>
            {Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button type="button" className="danger" aria-label={`Xoá ${x.name}`} title="Xoá" onClick={() => dropRow(() => onChange(value.filter((_, j) => j !== i)))}>✕</button>
        </li>
      ))}</ul>}
      <div className="row-actions">
        <button type="button" data-add onClick={e => addRow(e.currentTarget.parentElement?.parentElement, () => onChange([...value, { name: '', state: 'thieu' }]))}>Thêm số liệu</button>
      </div>
    </>
  );
}
