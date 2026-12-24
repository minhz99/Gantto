import { useState, type FormEvent } from 'react';
import * as L from '../logic';
import { update, useAccess, useStore } from '../store';
import { dm, dmy, Field, leftText, Modal } from '../ui';
import type { Row } from './Projects';

export function Milestones({ rows, open }: { rows: Row[]; open: (id: string) => void }) {
  const { db } = useStore();
  const [edit, setEdit] = useState<{ project: string; step: L.Step } | null>(null);
  const now = L.today();
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? 'Chưa phân công';
  const note = (s: L.Step) => {
    if (s.done) return s.plan && s.done > s.plan ? `Xong ${dm(s.done)}, trễ ${L.diffDays(s.plan, s.done)} ngày` : dm(s.done);
    return s.plan ? dm(s.plan) : 'Chưa đặt ngày';
  };
  return (
    <>
      <p className="hint">Việc gấp nhất ở trên. Chấm đặc là đã xong, chấm rỗng là chưa, màu đỏ là trễ. Bấm một mốc để ghi ngày.</p>
      <ul className="tracks">{rows.map(p => {
        // Không tính ngày ký và thời hạn, để khớp số mốc ở biểu đồ Theo dự án.
        const mid = p.steps.filter(s => s.key !== 'ky' && s.key !== 'han');
        const doneCount = mid.filter(s => s.state === 'done').length;
        const pct = mid.length ? Math.round((doneCount / mid.length) * 100) : 0;
        return (
          <li key={p.id}>
            <div className="who">
              <button type="button" className="link" onClick={() => open(p.id)}>{p.company}</button>
              <small>{name(p.tech)}</small>
              <div className="who-tags">
                <span className={'tag s-' + p.stage}>{L.STAGE[p.stage]}</span>
                <span className="progress-mini" title={`Hoàn thành ${doneCount}/${mid.length} mốc (${pct}%)`}>
                  <span className="progress-mini-bar"><i style={{ width: `${pct}%` }} /></span>
                  {doneCount}/{mid.length} mốc
                </span>
              </div>
            </div>
            <ol style={{ gridTemplateColumns: `repeat(${p.steps.length}, minmax(0, 1fr))` }}>{p.steps.map(s => {
              const isNext = s.key === p.next?.key && p.stage !== 'xong' && p.stage !== 'tamdung';
              return (
                <li key={s.key} className={s.state + (isNext ? ' next' : '')}>
                  <button type="button" onClick={() => (s.key === 'ky' || s.key === 'han' ? open(p.id) : setEdit({ project: p.id, step: s }))}>
                    <i /><b>{s.name}</b><span>{note(s)}</span>
                    {(isNext || (s.state === 'late' && p.stage !== 'tamdung')) && s.plan && <em>{leftText(s.plan, now)}</em>}
                  </button>
                </li>
              );
            })}</ol>
          </li>
        );
      })}</ul>
      {edit && <StepForm {...edit} onClose={() => setEdit(null)} />}
    </>
  );
}

export function StepForm({ project, step, onClose }: { project: string; step: L.Step; onClose: () => void }) {
  const { db } = useStore();
  const access = useAccess();
  const p = db.projects.find(x => x.id === project);
  // Chỉ ghi ngày người dùng nhập, không chép ngày suy ra từ lịch vào mốc.
  const saved = p?.milestones.find(m => m.key === step.key);
  const [plan, setPlan] = useState(saved?.plan ?? '');
  const [done, setDone] = useState(saved?.done ?? '');
  const save = (doneDate: string) => {
    update(d => ({
      ...d,
      projects: d.projects.map(x => (x.id !== project ? x
        : { ...x, milestones: x.milestones.map(m => (m.key === step.key ? { ...m, plan, done: doneDate } : m)) })),
    }));
    onClose();
  };
  const can = !!p && access.steps(p);
  const fromSchedule = !saved?.done && step.done;
  return (
    <Modal title={step.name} onClose={onClose}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); save(done); }}>
        <fieldset className="locked" disabled={!can}><div className="body grid">
          <p className="wide">{p?.company}</p>
          <Field label="Dự kiến"><input type="date" value={plan} onChange={e => setPlan(e.target.value)} /></Field>
          <Field label="Ngày xong"><input type="date" value={done} onChange={e => setDone(e.target.value)} /></Field>
          {fromSchedule && <p className="wide hint">Đang tính là xong ngày {dmy(step.done)} theo lịch điều phối.</p>}
        </div></fieldset>
        {can && <footer>
          {!done && <button type="button" onClick={() => save(L.today())}>Xong hôm nay</button>}
          <button className="primary">Lưu</button>
        </footer>}
      </form>
    </Modal>
  );
}
