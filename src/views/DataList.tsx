import { DATA_ITEMS } from '../logic';
import type { DataItem } from '../types';

const STATES: Record<DataItem['state'], string> = { thieu: 'Thiếu', co: 'Đã có', khong: 'Không áp dụng' };

/** Danh sách số liệu xin khách hàng, đánh dấu từng mục. */
export function DataList({ value, can, onChange }: { value: DataItem[]; can: boolean; onChange: (v: DataItem[]) => void }) {
  const set = (i: number, v: Partial<DataItem>) => onChange(value.map((x, j) => (j === i ? { ...x, ...v } : x)));
  const missing = DATA_ITEMS.filter(name => !value.some(x => x.name === name));
  return (
    <>
      {value.length > 0 && <ul className="data-list">{value.map((x, i) => (
        <li key={i}>
          <input required aria-label="Tên số liệu" value={x.name} onChange={e => set(i, { name: e.target.value })} />
          <select aria-label={`Tình trạng ${x.name}`} className={x.state} value={x.state} onChange={e => set(i, { state: e.target.value as DataItem['state'] })}>
            {Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button type="button" className="danger" aria-label={`Xoá ${x.name}`} title="Xoá" onClick={() => onChange(value.filter((_, j) => j !== i))}>✕</button>
        </li>
      ))}</ul>}
      {can && <div className="row-actions">
        {missing.length > 0 && <button type="button" onClick={() => onChange([...value, ...missing.map(name => ({ name, state: 'thieu' as const }))])}>{value.length ? 'Thêm mục còn thiếu của danh sách mẫu' : 'Dùng danh sách mẫu'}</button>}
        <button type="button" onClick={() => onChange([...value, { name: '', state: 'thieu' }])}>Thêm số liệu</button>
      </div>}
    </>
  );
}
