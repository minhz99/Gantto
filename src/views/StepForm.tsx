import { useState, type FormEvent } from 'react';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import { isOff, settingsOf } from '../settings';
import type { Milestone, Project, Settings } from '../types';
import { swapProject } from '../trips';
import { blend } from '../changes';
import { Clash, DateInput, dm, Field, Modal, unlessClash } from '../ui';

/** Chỉ giữ `from` khi mốc kéo dài nhiều ngày. */
export const cleanStep = ({ from, ...m }: Milestone): Milestone => (from && from !== m.plan ? { ...m, from } : m);

/** Loại mốc thường kéo dài mà chưa có ngày thì để trống sẵn ngày bắt đầu. */
export const openStep = (m: Milestone, s: Settings): Milestone => (L.isRanged(m, s) && !m.plan && !m.done ? { from: '', ...m } : m);

/** Đặt thời hạn bằng cách đếm từ ngày ký, như cách hợp đồng hay ghi. Sửa ngày trực tiếp thì con số tự đổi theo. */
export function AfterSigned({ signed, value, off, onChange }: { signed: string; value: string; off?: boolean; onChange: (d: string) => void }) {
  const s = settingsOf(useStore().db);
  const [unit, setUnit] = useState<L.Unit>('ngay');
  const [typed, setTyped] = useState('');
  const at = (n: string, u: L.Unit) => (signed && /^\d{1,4}$/.test(n) ? L.addSpan(signed, Number(n), u, d => isOff(s, d)) : '');
  const shown = typed && at(typed, unit) === value ? typed : unit === 'ngay' && signed && value && value >= signed ? String(L.diffDays(signed, value)) : '';
  const apply = (n: string, u: L.Unit) => { setTyped(n); setUnit(u); const d = at(n, u); if (d) onChange(d); };
  return (
    <div className="field"><span>Sau ngày ký</span><div className="after">
      <input type="number" min={0} max={9999} step={1} aria-label="Số, tính từ ngày ký" disabled={!signed || off} value={shown} onChange={e => apply(e.target.value, unit)} />
      <select aria-label="Đơn vị" disabled={!signed || off} value={unit} onChange={e => apply(shown, e.target.value as L.Unit)}>
        {Object.entries(L.UNITS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </div></div>
  );
}

/** Đến ngày đi theo Từ ngày cho tới khi người dùng sửa nó khác đi. Mốc đã xong thì ngày xong theo ngày cuối, trừ khi đã ghi là xong trễ. */
export function StepDates({ value: m, off, tick, onChange }: { value: Milestone; off?: boolean; /** Được đổi cả ngày xong. */ tick: boolean; onChange: (m: Milestone) => void }) {
  const [many, setMany] = useState(() => !!m.from && m.from !== m.plan);
  const start = m.from || m.plan;
  const put = (part: { from?: string; plan: string }) => onChange({ ...m, ...part, ...(tick && m.done && part.plan && !(m.plan && m.done > m.plan) ? { done: L.doneDay({ plan: part.plan }, L.today()) } : {}) });
  const setStart = (from: string) => put({ from, plan: !many || (m.plan && from && m.plan < from) ? from : m.plan });
  return (
    <>
      <Field label="Từ ngày"><DateInput value={start} disabled={off} onChange={setStart} /></Field>
      <Field label="Đến ngày"><DateInput value={m.plan} disabled={off} onChange={plan => { setMany(true); put({ plan }); }} /></Field>
      {L.badRange(m) && <p className="warn wide">Ngày cuối phải từ ngày đầu trở đi.</p>}
      {L.tooLong(m) && <p className="warn wide">{L.LONG_STEP}</p>}
    </>
  );
}

export function StepForm({ project, step, onClose }: { project: string; step: L.Step; onClose: () => void }) {
  const { db } = useStore();
  const access = useAccess();
  const p = db.projects.find(x => x.id === project);
  // Chỉ ghi ngày người dùng nhập, không chép ngày suy ra từ lịch vào mốc.
  const [m, setM] = useState<Milestone>(() => openStep(p?.milestones.find(x => x.key === step.key) ?? { key: step.key, name: step.name, plan: '', done: '' }, settingsOf(db)));
  const [was] = useState(() => cleanStep(m)), [clash, setClash] = useState(false);
  const save = (next: Milestone) => {
    if (L.badRange(next) || L.tooLong(cleanStep(next), was)) return;
    const done = unlessClash(() => blend(p?.milestones.find(o => o.key === step.key), was, cleanStep(next)));
    if (!done || L.badRange(done)) return setClash(true);
    update(d => swapProject(d, project, x => ({ ...x, milestones: x.milestones.map(o => (o.key === step.key ? done : o)) }), access.edit));
    onClose();
  };
  const dates = !!p && access.can(p, 'moc'), tick = !!p && access.can(p, 'xong'), can = dates || tick;
  return (
    <Modal guard title={step.name} onClose={onClose}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); save(m); }}>
        <fieldset className="locked" disabled={!can}><div className="body grid">
          <p className="wide">{p?.company}</p>
          <StepDates value={m} off={!dates} tick={tick} onChange={setM} />
          <label className="check wide"><input type="checkbox" checked={!!m.done} disabled={!tick} onChange={e => setM({ ...m, done: e.target.checked ? L.doneDay(m, L.today()) : '' })} />Đã xong</label>
          {m.done && <Field label="Ngày xong"><DateInput required disabled={!tick} value={m.done} onChange={done => done && setM({ ...m, done })} /></Field>}
          <Clash on={clash} />
        </div></fieldset>
        {can && <footer>
          {tick && !m.done && <button type="button" onClick={() => save({ ...m, done: L.doneDay(m, L.today()) })}>Đã xong ngày {dm(L.doneDay(m, L.today()))}</button>}
          <button className="primary">Lưu</button>
        </footer>}
      </form>
    </Modal>
  );
}

/** Các loại mốc trong Cài đặt mà dự án, hoặc sản phẩm này của dự án, chưa có. */
export const missingSteps = (p: Pick<Project, 'milestones'> | undefined, s: Settings, product = '') =>
  s.steps.filter(x => !x.off && !p?.milestones.some(m => (m.product ?? '') === product && L.kindOf(m) === x.key));

/** Thêm một mốc có sẵn trong Cài đặt hoặc tự đặt tên, `day` là ngày dự kiến điền sẵn. */
export function AddStep({ project, day, onClose }: { project: string; day: string; onClose: () => void }) {
  const { db } = useStore(), p = db.projects.find(x => x.id === project), types = missingSteps(p, settingsOf(db));
  const [own] = useState(() => newId('m'));
  const [m, setM] = useState<Milestone>(() => ({ key: own, name: '', plan: day, done: '' }));
  const save = (e: FormEvent) => {
    e.preventDefault();
    const name = m.name.trim();
    if (!name || L.badRange(m) || L.tooLong(m)) return;
    // Người khác vừa thêm đúng loại mốc này thì mốc của mình lấy khoá riêng: database không nhận hai mốc trùng khoá.
    const free = (x: Project) => (x.milestones.some(o => o.key === m.key) ? own : m.key);
    update(d => ({ ...d, projects: d.projects.map(x => (x.id === project ? { ...x, milestones: [...x.milestones, cleanStep({ ...m, key: free(x), name })] } : x)) }));
    onClose();
  };
  return (
    <Modal guard title="Thêm mốc" onClose={onClose}>
      <form onSubmit={save}>
        <div className="body grid">
          <p className="wide">{p?.company}</p>
          {types.length > 0 && <Field label="Loại mốc" wide><select value={m.key === own ? '' : m.key} onChange={e => { const t = types.find(x => x.key === e.target.value); setM({ ...m, key: t?.key ?? own, name: t?.name ?? '' }); }}><option value="">Mốc khác</option>{types.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}</select></Field>}
          <Field label="Tên mốc" wide><input required data-first value={m.name} onChange={e => setM({ ...m, name: e.target.value })} /></Field>
          <StepDates value={m} tick onChange={setM} />
        </div>
        <footer><button className="primary">Lưu</button></footer>
      </form>
    </Modal>
  );
}
