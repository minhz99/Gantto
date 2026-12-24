import { useState, type FormEvent } from 'react';
import * as L from '../logic';
import { update, useAccess, useStore } from '../store';
import type { Milestone } from '../types';
import { Field, Modal } from '../ui';

/** Bỏ `from` khi để trống, vì có `from` nghĩa là một khoảng. */
export const cleanStep = ({ from, ...m }: Milestone): Milestone => (from ? { ...m, from } : m);

/** Loại mốc thường kéo dài mà chưa có ngày thì chọn sẵn kiểu khoảng. */
export const openStep = (m: Milestone): Milestone => (L.isRanged(m) && !m.plan && !m.done ? { from: '', ...m } : m);

/** Mốc là một ngày hoặc một khoảng. `from` là chuỗi rỗng khi vừa chọn "Khoảng" mà chưa nhập ngày. */
export function StepDates({ value: m, onChange }: { value: Milestone; onChange: (m: Milestone) => void }) {
  const isRange = m.from !== undefined;
  return (
    <>
      <Field label="Kiểu"><select value={isRange ? 'range' : 'day'} onChange={e => {
        const { from: _, ...day } = m;
        onChange(e.target.value === 'range' ? { ...m, from: m.plan } : day);
      }}><option value="day">Một ngày</option><option value="range">Khoảng thời gian</option></select></Field>
      {isRange ? <Field label="Từ ngày"><input type="date" value={m.from} onChange={e => onChange({ ...m, from: e.target.value })} /></Field> : <span className="gap" />}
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
  const [m, setM] = useState<Milestone>(() => openStep(p?.milestones.find(x => x.key === step.key) ?? { key: step.key, name: step.name, plan: '', done: '' }));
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
          <StepDates value={m} onChange={setM} />
        </div></fieldset>
        {can && <footer>
          {!m.done && <button type="button" onClick={() => save({ ...m, done: L.today() })}>Xong hôm nay</button>}
          <button className="primary">Lưu</button>
        </footer>}
      </form>
    </Modal>
  );
}
