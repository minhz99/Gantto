import { useState, type FormEvent } from 'react';
import { same } from '../changes';
import { newId, update, useAccess, useStore } from '../store';
import { FIELD_KINDS, settingsError, settingsOf } from '../settings';
import type { OwnField, Settings as Values } from '../types';
import { DeleteButton, dmy, Field } from '../ui';

type Rate = 'office' | 'trip' | 'satOffice' | 'satTrip';
const RATES: [Rate, string][] = [
  ['office', 'Một ngày văn phòng'], ['trip', 'Một ngày công tác'],
  ['satOffice', 'Một buổi văn phòng thứ 7'], ['satTrip', 'Một buổi công tác thứ 7'],
];

/** Mở lại biểu mẫu mỗi khi cài đặt đổi, để không ghi đè lên bản người khác vừa lưu. */
export function Settings() {
  const { db } = useStore();
  const access = useAccess();
  const now = settingsOf(db);
  /** Bao nhiêu dự án đang có giá trị ở mục này. */
  const used = (key: string) => db.projects.filter(p => p.extra[key]).length;
  return <>{access.admin && <Form key={JSON.stringify(now)} now={now} used={used} />}<Danger /></>;
}

/** Quản trị và người quản lý dự án cùng dùng. */
function Danger() {
  const { db } = useStore();
  const [id, setId] = useState('');
  const p = db.projects.find(x => x.id === id), days = db.assignments.filter(a => a.project === id).length;
  const remove = () => {
    update(d => ({ ...d, projects: d.projects.filter(x => x.id !== id), assignments: d.assignments.filter(a => a.project !== id) }));
    setId('');
  };
  return (
    <div className="settings">
      <section className="panel danger-zone">
        <h2>Cài đặt nguy hiểm</h2>
        <div className="row">
          <Field label="Xoá dự án"><select value={p ? id : ''} onChange={e => setId(e.target.value)}>
            <option value="">Chọn dự án</option>
            {[...db.projects].sort((a, b) => a.company.localeCompare(b.company, 'vi')).map(x => <option key={x.id} value={x.id}>{[x.company, x.type, dmy(x.signed)].filter(Boolean).join(', ')}</option>)}
          </select></Field>
          {p && <DeleteButton key={id} label="Xoá" sure={`Xoá ${p.company}${days ? ` và ${days} lượt lịch` : ''}`} onDelete={remove} />}
        </div>
      </section>
    </div>
  );
}

function Form({ now, used }: { now: Values; used: (key: string) => number }) {
  const [v, setV] = useState(now);
  const [error, setError] = useState('');
  const set = (part: Partial<Values>) => { setV({ ...v, ...part }); setError(''); };
  const step = (i: number, part: Partial<Values['steps'][number]>) => set({ steps: v.steps.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const field = (i: number, part: Partial<OwnField>) => set({ fields: v.fields.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const up = <T,>(list: T[], i: number) => { const out = [...list]; out.splice(i - 1, 0, ...out.splice(i, 1)); return out; };
  const next: Values = { ...v, tech: v.tech.trim(), sales: v.sales.trim(), fields: v.fields.map(x => ({ ...x, name: x.name.trim() })), steps: v.steps.map(x => ({ ...x, name: x.name.trim() })) };
  const save = (e: FormEvent) => {
    e.preventDefault();
    const wrong = settingsError(next);
    if (wrong) return setError(wrong);
    update(d => ({ ...d, settings: [next] }));
  };
  return (
    <form className="settings" onSubmit={save}>
      <section className="panel">
        <h2>Nhân sự</h2>
        <div className="grid">
          <Field label="Khối thực hiện dự án"><input required maxLength={40} value={v.tech} onChange={e => set({ tech: e.target.value })} /></Field>
          <Field label="Khối bán hàng"><input required maxLength={40} value={v.sales} onChange={e => set({ sales: e.target.value })} /></Field>
          <label className="check"><input type="checkbox" checked={v.max > 0} onChange={e => set({ max: e.target.checked ? 6 : 0 })} />Giới hạn số dự án mỗi người</label>
          {v.max > 0 && <Field label="Số dự án tối đa"><input required type="number" min={1} max={999} step={1} value={v.max} onChange={e => set({ max: Math.max(1, Math.trunc(Number(e.target.value)) || 1) })} /></Field>}
        </div>
      </section>
      <section className="panel">
        <h2>Mốc của dự án mới</h2>
        <ul className="own-steps">{v.steps.map((x, i) => (
          <li key={x.key}>
            <input required maxLength={100} aria-label="Tên mốc" value={x.name} onChange={e => step(i, { name: e.target.value })} />
            <select aria-label={`Kiểu của mốc ${x.name}`} value={x.range ? 'range' : 'day'} onChange={e => step(i, { range: e.target.value === 'range' })}><option value="day">Một ngày</option><option value="range">Khoảng ngày</option></select>
            <button type="button" aria-label={`Đưa mốc ${x.name} lên trên`} title="Đưa lên trên" disabled={!i} onClick={() => set({ steps: up(v.steps, i) })}>↑</button>
            <button type="button" className="danger" aria-label={`Xoá mốc ${x.name}`} title="Xoá mốc" onClick={() => set({ steps: v.steps.filter(y => y !== x) })}>✕</button>
          </li>
        ))}</ul>
        <div><button type="button" disabled={v.steps.length >= 30} onClick={() => set({ steps: [...v.steps, { key: newId('m'), name: '', range: false }] })}>Thêm mốc</button></div>
      </section>
      <section className="panel">
        <h2>Số công</h2>
        <div className="grid">{RATES.map(([k, label]) => (
          <Field key={k} label={label}><Amount value={v[k]} onChange={n => set({ [k]: n })} /></Field>
        ))}</div>
      </section>
      <section className="panel">
        <h2>Thông tin thêm của dự án</h2>
        {v.fields.length > 0 && <ul className="own-steps">{v.fields.map((x, i) => {
          const n = used(x.key), drop = () => set({ fields: v.fields.filter(y => y !== x) });
          return (
            <li key={x.key}>
              <input required maxLength={100} aria-label="Tên mục" value={x.name} onChange={e => field(i, { name: e.target.value })} />
              <select aria-label={`Kiểu của mục ${x.name}`} value={x.kind} onChange={e => field(i, { kind: e.target.value as OwnField['kind'] })}>{Object.entries(FIELD_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
              <button type="button" aria-label={`Đưa mục ${x.name} lên trên`} title="Đưa lên trên" disabled={!i} onClick={() => set({ fields: up(v.fields, i) })}>↑</button>
              {n ? <DeleteButton label="✕" sure={`Bỏ mục đang có ở ${n} dự án`} onDelete={drop} />
                : <button type="button" className="danger" aria-label={`Xoá mục ${x.name}`} title="Xoá mục" onClick={drop}>✕</button>}
            </li>
          );
        })}</ul>}
        <div><button type="button" disabled={v.fields.length >= 50} onClick={() => set({ fields: [...v.fields, { key: newId('t'), name: '', kind: 'chu' }] })}>Thêm mục</button></div>
      </section>
      {error && <p className="warn" role="alert">{error}</p>}
      <div className="save-row"><button className="primary" disabled={same(next, now)}>Lưu cài đặt</button></div>
    </form>
  );
}

/** Nhận cả dấu phẩy và dấu chấm. */
function Amount({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value).replace('.', ','));
  return <input required inputMode="decimal" pattern="\d{1,2}([.,]\d{1,3})?" value={text} onChange={e => {
    setText(e.target.value);
    const n = Number(e.target.value.trim().replace(',', '.'));
    if (e.target.value.trim() && Number.isFinite(n)) onChange(n);
  }} />;
}
