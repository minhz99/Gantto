import { useState } from 'react';
import * as L from '../logic';
import type { Project } from '../types';
import { dmy, Field } from '../ui';

/** Tính một ngày từ cách ghi trong hợp đồng hoặc công văn ("75 ngày làm việc kể từ ngày ký"), rồi điền vào thời hạn hoặc mốc được chọn. */
export function SpanCalc({ project: p, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const [target, setTarget] = useState('');
  const [n, setN] = useState('');
  const [unit, setUnit] = useState<L.Unit>('ngay');
  const [start, setStart] = useState('');
  const product = (id?: string) => p.products.find(x => x.id === id)?.name ?? '';
  const targets = [
    ...(p.products.length ? p.products.map(x => [`han@${x.id}`, `Thời hạn ${x.name}`]) : [['han', 'Thời hạn']]),
    ...p.milestones.map(m => [m.key, `${m.name} ${product(m.product)}`.trim()]),
  ];
  const goal = targets.some(t => t[0] === target) ? target : targets[0][0];
  const from = start || p.signed, amount = Number(n);
  const result = from && Number.isInteger(amount) && amount > 0 && amount <= 5000 ? L.addSpan(from, amount, unit) : '';
  const fill = () => {
    const id = goal.split('@')[1];
    if (goal === 'han') onChange({ ...p, deadline: result });
    else if (goal.startsWith('han@')) onChange({ ...p, products: p.products.map(x => (x.id === id ? { ...x, deadline: result } : x)) });
    else onChange({ ...p, milestones: p.milestones.map(m => (m.key === goal ? { ...m, ...(m.from === undefined ? {} : { from }), plan: result } : m)) });
  };
  return (
    <details className="wide"><summary>Tính ngày</summary>
      <div className="calc">
        <Field label="Điền vào"><select value={goal} onChange={e => setTarget(e.target.value)}>{targets.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Số"><input type="number" min={1} max={5000} step={1} value={n} onChange={e => setN(e.target.value)} /></Field>
        <Field label="Đơn vị"><select value={unit} onChange={e => setUnit(e.target.value as L.Unit)}>{Object.entries(L.UNITS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Kể từ"><input type="date" value={from} onChange={e => setStart(e.target.value)} /></Field>
        <button type="button" disabled={!result} onClick={fill}>{result ? `Điền ${dmy(result)}` : 'Điền'}</button>
      </div>
    </details>
  );
}
