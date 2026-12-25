import { useState, type FormEvent } from 'react';
import { same } from '../changes';
import { newId, update, useAccess, useStore } from '../store';
import { COLORS, FIELD_KINDS, settingsError, settingsOf, worksOf } from '../settings';
import type { OwnField, Settings as Values, Work } from '../types';
import { DeleteButton, Field } from '../ui';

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
  return access.admin && <Form key={JSON.stringify(now)} now={now} used={used} />;
}

function Form({ now, used }: { now: Values; used: (key: string) => number }) {
  const [v, setV] = useState(now);
  const [error, setError] = useState('');
  const set = (part: Partial<Values>) => { setV({ ...v, ...part }); setError(''); };
  const step = (i: number, part: Partial<Values['steps'][number]>) => set({ steps: v.steps.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const works = worksOf(v), setWorks = (list: Work[]) => set({ works: list });
  const field = (i: number, part: Partial<OwnField>) => set({ fields: v.fields.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const up = <T,>(list: T[], i: number) => { const out = [...list]; out.splice(i - 1, 0, ...out.splice(i, 1)); return out; };
  const next: Values = { ...v, tech: v.tech.trim(), sales: v.sales.trim(), works: v.works.map(x => ({ ...x, name: x.name.trim() })), fields: v.fields.map(x => ({ ...x, name: x.name.trim() })), steps: v.steps.map(x => ({ ...x, name: x.name.trim() })) };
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
            <select aria-label={`Kiểu của mốc ${x.name}`} value={x.range ? 'range' : 'day'} onChange={e => step(i, { range: e.target.value === 'range' })}><option value="day">Một ngày</option><option value="range">Nhiều ngày</option></select>
            <button type="button" aria-label={`Đưa mốc ${x.name} lên trên`} title="Đưa lên trên" disabled={!i} onClick={() => set({ steps: up(v.steps, i) })}>↑</button>
            <button type="button" className="danger" aria-label={`Xoá mốc ${x.name}`} title="Xoá mốc" onClick={() => set({ steps: v.steps.filter(y => y !== x) })}>✕</button>
          </li>
        ))}</ul>
        <div><button type="button" disabled={v.steps.length >= 30} onClick={() => set({ steps: [...v.steps, { key: newId('m'), name: '', range: false }] })}>Thêm mốc</button></div>
      </section>
      <section className="panel">
        <h2>Loại việc của chuyến đi</h2>
        <ul className="own-steps">{works.map((x, i) => (
          <li key={x.key}>
            <input required maxLength={60} aria-label="Tên loại việc" value={x.name} onChange={e => setWorks(works.map(y => (y === x ? { ...x, name: e.target.value } : y)))} />
            <select aria-label={`Màu của ${x.name}`} value={x.color} onChange={e => setWorks(works.map(y => (y === x ? { ...x, color: Number(e.target.value) } : y)))}>{COLORS.map((c, k) => <option key={c} value={k + 1}>{c}</option>)}</select>
            <button type="button" aria-label={`Đưa ${x.name} lên trên`} title="Đưa lên trên" disabled={!i} onClick={() => setWorks(up(works, i))}>↑</button>
            <button type="button" className="danger" aria-label={`Xoá loại việc ${x.name}`} title="Xoá loại việc" disabled={works.length < 2} onClick={() => setWorks(works.filter(y => y !== x))}>✕</button>
          </li>
        ))}</ul>
        <div><button type="button" disabled={works.length >= 20} onClick={() => setWorks([...works, { key: newId('v'), name: '', color: works.length % COLORS.length + 1 }])}>Thêm loại việc</button></div>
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
