import { useState, type FormEvent } from 'react';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import { settingsOf } from '../settings';
import type { Milestone, Settings } from '../types';
import { Field, Modal } from '../ui';

/** Bỏ `from` khi để trống, vì có `from` nghĩa là một khoảng. */
export const cleanStep = ({ from, ...m }: Milestone): Milestone => (from ? { ...m, from } : m);

/** Loại mốc thường kéo dài mà chưa có ngày thì chọn sẵn kiểu khoảng. */
export const openStep = (m: Milestone, s: Settings): Milestone => (L.isRanged(m, s) && !m.plan && !m.done ? { from: '', ...m } : m);

/** Đặt ngày bằng cách đếm từ ngày ký, như cách hợp đồng hay ghi. Sửa ngày trực tiếp thì con số tự đổi theo. */
export function AfterSigned({ signed, value, onChange }: { signed: string; value: string; onChange: (d: string) => void }) {
  const [unit, setUnit] = useState<L.Unit>('ngay');
  const [typed, setTyped] = useState('');
  const at = (n: string, u: L.Unit) => (signed && /^\d{1,4}$/.test(n) ? L.addSpan(signed, Number(n), u) : '');
  const shown = typed && at(typed, unit) === value ? typed : unit === 'ngay' && signed && value && value >= signed ? String(L.diffDays(signed, value)) : '';
  const apply = (n: string, u: L.Unit) => { setTyped(n); setUnit(u); const d = at(n, u); if (d) onChange(d); };
  return (
    <div className="field"><span>Sau ngày ký</span><div className="after">
      <input type="number" min={0} max={9999} step={1} aria-label="Số, tính từ ngày ký" disabled={!signed} value={shown} onChange={e => apply(e.target.value, unit)} />
      <select aria-label="Đơn vị" disabled={!signed} value={unit} onChange={e => apply(shown, e.target.value as L.Unit)}>
        {Object.entries(L.UNITS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </div></div>
  );
}

/** Mốc là một ngày hoặc một khoảng. `from` là chuỗi rỗng khi vừa chọn "Khoảng" mà chưa nhập ngày. */
export function StepDates({ value: m, signed, onChange }: { value: Milestone; signed: string; onChange: (m: Milestone) => void }) {
  const isRange = m.from !== undefined;
  return (
    <>
      <Field label="Kiểu"><select value={isRange ? 'range' : 'day'} onChange={e => {
        const { from: _, ...day } = m;
        onChange(e.target.value === 'range' ? { ...m, from: m.plan } : day);
      }}><option value="day">Một ngày</option><option value="range">Khoảng ngày</option></select></Field>
      {isRange ? <Field label="Từ ngày"><input type="date" value={m.from} onChange={e => onChange({ ...m, from: e.target.value })} /></Field> : <AfterSigned signed={signed} value={m.plan} onChange={plan => onChange({ ...m, plan })} />}
      <Field label={isRange ? 'Đến ngày' : 'Dự kiến'}><input type="date" value={m.plan} onChange={e => onChange({ ...m, plan: e.target.value })} /></Field>
      <Field label="Ngày xong"><input type="date" value={m.done} onChange={e => onChange({ ...m, done: e.target.value })} /></Field>
      {L.badRange(m) && <p className="warn wide">Ngày cuối phải từ ngày đầu trở đi.</p>}
    </>
  );
}

export function StepForm({ project, step, onClose }: { project: string; step: L.Step; onClose: () => void }) {
  const { db } = useStore();
  const access = useAccess();
  const p = db.projects.find(x => x.id === project);
  // Chỉ ghi ngày người dùng nhập, không chép ngày suy ra từ lịch vào mốc.
  const [m, setM] = useState<Milestone>(() => openStep(p?.milestones.find(x => x.key === step.key) ?? { key: step.key, name: step.name, plan: '', done: '' }, settingsOf(db)));
  const save = (next: Milestone) => {
    if (L.badRange(next)) return;
    update(d => ({
      ...d,
      projects: d.projects.map(x => (x.id !== project ? x : { ...x, milestones: x.milestones.map(o => (o.key === step.key ? cleanStep(next) : o)) })),
    }));
    onClose();
  };
  const can = !!p && access.own(p);
  return (
    <Modal title={step.name} onClose={onClose}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); save(m); }}>
        <fieldset className="locked" disabled={!can}><div className="body grid">
          <p className="wide">{p?.company}</p>
          <StepDates value={m} signed={p?.signed ?? ''} onChange={setM} />
        </div></fieldset>
        {can && <footer>
          {!m.done && <button type="button" onClick={() => save({ ...m, done: L.today() })}>Xong hôm nay</button>}
          <button className="primary">Lưu</button>
        </footer>}
      </form>
    </Modal>
  );
}

/** Thêm một mốc tự đặt tên, `day` là ngày dự kiến điền sẵn. */
export function AddStep({ project, day, onClose }: { project: string; day: string; onClose: () => void }) {
  const p = useStore().db.projects.find(x => x.id === project);
  const [m, setM] = useState<Milestone>(() => ({ key: newId('m'), name: '', plan: day, done: '' }));
  const save = (e: FormEvent) => {
    e.preventDefault();
    const name = m.name.trim();
    if (!name || L.badRange(m)) return;
    update(d => ({ ...d, projects: d.projects.map(x => (x.id === project ? { ...x, milestones: [...x.milestones, cleanStep({ ...m, name })] } : x)) }));
    onClose();
  };
  return (
    <Modal title="Thêm mốc" onClose={onClose}>
      <form onSubmit={save}>
        <div className="body grid">
          <p className="wide">{p?.company}</p>
          <Field label="Tên mốc" wide><input required autoFocus value={m.name} onChange={e => setM({ ...m, name: e.target.value })} /></Field>
          <StepDates value={m} signed={p?.signed ?? ''} onChange={setM} />
        </div>
        <footer><button className="primary">Lưu</button></footer>
      </form>
    </Modal>
  );
}
