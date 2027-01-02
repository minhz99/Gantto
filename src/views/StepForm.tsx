import { useState, type FormEvent } from 'react';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import { isOff, nameKey, paintStep, settingsOf, stepColor } from '../settings';
import { pastSteps } from '../stepcolor';
import type { Milestone, Project, Settings } from '../types';
import { swapProject } from '../trips';
import { blend } from '../changes';
import { Clash, ColorPick, DateInput, dm, Field, Modal, NOT_BLANK, unlessClash, useEnd } from '../ui';

/** Loại mốc thường kéo dài mà chưa có ngày thì để trống sẵn ngày bắt đầu. */
export const openStep = (m: Milestone, s: Settings): Milestone => (L.isRanged(m, s) && !m.plan && !m.done ? { from: '', ...m } : m);

/** Thời hạn xa nhất, tính bằng ngày từ ngày ký. Gõ nhầm năm thì lỗi hiện ở ô ngày. */
export const LAST_DUE = 9999;
/** Đặt thời hạn bằng cách đếm từ ngày ký, như cách hợp đồng hay ghi. Sửa ngày trực tiếp thì con số tự đổi theo. */
export function AfterSigned({ signed, value, off, onChange }: { signed: string; value: string; off?: boolean; onChange: (d: string) => void }) {
  const s = settingsOf(useStore().db);
  const [unit, setUnit] = useState<L.Unit>('ngay');
  const [typed, setTyped] = useState<string | null>(null);
  const at = (n: string, u: L.Unit) => (signed && /^\d{1,4}$/.test(n) ? L.addSpan(signed, Number(n), u, d => isOff(s, d)) : '');
  // Đang xoá để gõ lại thì để trống, rời ô mới hiện lại số tính từ thời hạn.
  const shown = typed !== null && (!typed || at(typed, unit) === value) ? typed : unit === 'ngay' && signed && value && value >= signed ? String(L.diffDays(signed, value)) : '';
  const apply = (n: string, u: L.Unit) => { setTyped(n); setUnit(u); const d = at(n, u); if (d) onChange(d); };
  return (
    <div className="field"><span>Sau ngày ký</span><div className="after">
      <input type="number" min={0} max={LAST_DUE} step={1} aria-label="Số, tính từ ngày ký" disabled={!signed || off} value={shown} onChange={e => apply(e.target.value, unit)} onBlur={() => { if (!typed) setTyped(null); }} />
      <select aria-label="Đơn vị" disabled={!signed || off} value={unit} onChange={e => apply(shown, e.target.value as L.Unit)}>
        {Object.entries(L.UNITS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </div></div>
  );
}

/** Đến ngày đi theo Từ ngày cho tới khi người dùng sửa nó khác đi. Mốc đã xong thì ngày xong theo ngày cuối, trừ khi đã ghi là xong trễ. */
export function StepDates({ value: m, off, tick, onChange }: { value: Milestone; off?: boolean; /** Được đổi cả ngày xong. */ tick: boolean; onChange: (m: Milestone) => void }) {
  const [many, setMany] = useState(() => !!m.from && m.from !== m.plan);
  /** Xoá trống Đến ngày để gõ lại thì vẫn nhớ là mốc đã xong trễ. Mốc xong từ trước mà chưa có ngày dự kiến thì cũng giữ ngày xong. */
  const [was, setWas] = useState(() => !m.plan && !!m.done);
  /** Vừa xoá trống Từ ngày của mốc nhiều ngày để gõ lại: để trống, không điền Đến ngày vào. */
  const [blank, setBlank] = useState(false);
  const start = m.from || (blank ? '' : m.plan), late = m.plan ? !!m.done && m.done > m.plan : was;
  const put = (part: { from?: string; plan: string }) => { setWas(late); onChange({ ...m, ...part, ...(tick && m.done && part.plan && !late ? { done: L.doneDay({ plan: part.plan }, L.today()) } : {}) }); };
  const push = useEnd(m.plan);
  const setStart = (from: string) => { setBlank(many && !from); put({ from, plan: many ? push(from) : from }); };
  return (
    <>
      <Field label="Từ ngày"><DateInput value={start} disabled={off} onChange={setStart} /></Field>
      <Field label="Đến ngày"><DateInput value={m.plan} disabled={off} onChange={plan => { setMany(true); put(!many && start && plan > start ? { from: start, plan } : { plan }); }} /></Field>
      {L.badRange(m) && <p className="warn wide" role="alert">Ngày cuối phải từ ngày đầu trở đi.</p>}
      {L.tooLong(m) && <p className="warn wide" role="alert">{L.LONG_STEP}</p>}
    </>
  );
}

/** Ô chọn màu của mốc, kèm tên cột. */
export function StepColor({ value: m, off, onChange }: { value: Milestone; off?: boolean; onChange: (m: Milestone) => void }) {
  const s = settingsOf(useStore().db);
  return <div className="field step-color"><span>Màu</span><ColorPick label={`Màu của mốc ${m.name}`.trim()} disabled={off} value={stepColor(s, m)} onChange={n => onChange(paintStep(s, m, n))} /></div>;
}

/** Danh sách chọn mốc: các loại mốc trong Cài đặt, rồi tới các mốc đã tạo ở những dự án khác. */
export const StepOptions = ({ types, past }: { types: Settings['steps']; past: { name: string }[] }) => <>
  {types.length > 0 && <optgroup label="Loại mốc">{types.map(x => <option key={x.key} value={`loai ${x.key}`}>{x.name}</option>)}</optgroup>}
  {past.length > 0 && <optgroup label="Đã tạo">{past.map(x => <option key={x.name} value={`cu ${x.name}`}>{x.name}</option>)}</optgroup>}
</>;
/** Mốc mới từ một mục của StepOptions, chưa có ngày. */
export function pickStep(value: string, s: Settings, past: { name: string; color: number }[], own: string): Milestone {
  const type = s.steps.find(x => value === `loai ${x.key}`), old = past.find(x => value === `cu ${x.name}`);
  const m: Milestone = { key: type?.key ?? own, name: type?.name ?? old?.name ?? '', plan: '', done: '' };
  return old ? paintStep(s, m, old.color) : m;
}

export function StepForm({ project, step, onClose }: { project: string; step: L.Step; onClose: () => void }) {
  const { db } = useStore();
  const access = useAccess();
  const p = db.projects.find(x => x.id === project);
  const gone = !p?.milestones.some(x => x.key === step.key);
  // Chỉ ghi ngày người dùng nhập, không chép ngày suy ra từ lịch vào mốc.
  const [m, setM] = useState<Milestone>(() => openStep(p?.milestones.find(x => x.key === step.key) ?? { key: step.key, name: step.name, plan: '', done: '' }, settingsOf(db)));
  const [first] = useState(m), [was] = useState(() => L.cleanStep(m)), [clash, setClash] = useState(false);
  const save = (next: Milestone) => {
    if (L.badRange(next) || L.tooLong(L.cleanStep(next), was)) return;
    const done = unlessClash(() => blend(p?.milestones.find(o => o.key === step.key), was, L.cleanStep(next)));
    if (!done || L.badRange(done)) return setClash(true);
    update(d => swapProject(d, project, x => ({ ...x, milestones: x.milestones.map(o => (o.key === step.key ? done : o)) }), access.edit));
    onClose();
  };
  // Mốc đã lỡ ghi xong ở ngày sau hôm nay thì vẫn sửa được phần khác.
  const latest = first.done > L.today() ? first.done : L.today();
  const dates = !!p && access.can(p, 'moc'), tick = !!p && access.can(p, 'xong'), can = dates || tick;
  return (
    <Modal guard dirty={m !== first} title={step.name} onClose={onClose}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); save(m); }}>
        <fieldset className="locked" disabled={!can}><div className="body grid">
          <p className="wide">{p?.company}</p>
          <StepDates value={m} off={!dates} tick={tick} onChange={setM} />
          <div className="wide step-name"><StepColor value={m} off={!dates} onChange={setM} /></div>
          <label className="check wide"><input type="checkbox" checked={!!m.done} disabled={!tick} onChange={e => setM({ ...m, done: e.target.checked ? L.doneDay(m, L.today()) : '' })} />Đã xong</label>
          {m.done && <Field label="Ngày xong"><DateInput required max={latest} disabled={!tick} value={m.done} onChange={done => done && setM({ ...m, done })} /></Field>}
          <Clash on={clash} gone={gone} />
        </div></fieldset>
        {can && <footer>
          {tick && !m.done && <button type="button" onClick={e => { if (e.currentTarget.form!.reportValidity()) save({ ...m, done: L.doneDay(m, L.today()) }); }}>Đã xong ngày {dm(L.doneDay(m, L.today()))}</button>}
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
  const { db } = useStore(), p = db.projects.find(x => x.id === project), s = settingsOf(db), types = missingSteps(p, s);
  const past = pastSteps(db.projects, s, p?.milestones.filter(x => !x.product) ?? []);
  const [own] = useState(() => newId('m'));
  const [m, setM] = useState<Milestone>(() => ({ key: own, name: '', plan: day, done: '' })), [first] = useState(m);
  const again = past.find(x => nameKey(x.name) === nameKey(m.name)), chosen = m.key !== own ? `loai ${m.key}` : again ? `cu ${again.name}` : '';
  const save = (e: FormEvent) => {
    e.preventDefault();
    const name = m.name.trim();
    if (!p || !name || L.badRange(m) || L.tooLong(m)) return;
    // Người khác vừa thêm đúng loại mốc này thì mốc của mình lấy khoá riêng: database không nhận hai mốc trùng khoá.
    const free = (x: Project) => (x.milestones.some(o => o.key === m.key) ? own : m.key);
    update(d => ({ ...d, projects: d.projects.map(x => (x.id === project ? { ...x, milestones: [...x.milestones, L.cleanStep({ ...m, key: free(x), name })] } : x)) }));
    onClose();
  };
  return (
    <Modal guard dirty={m !== first} title="Thêm mốc" onClose={onClose}>
      <form onSubmit={save}>
        <div className="body grid">
          <p className="wide">{p?.company}</p>
          {types.length + past.length > 0 && <Field label="Mốc có sẵn" wide><select value={chosen} onChange={e => { const { from, plan, done } = m; setM({ ...pickStep(e.target.value, s, past, own), ...(from === undefined ? {} : { from }), plan, done }); }}><option value="">Mốc mới</option><StepOptions types={types} past={past} /></select></Field>}
          <div className="wide step-name">
            <Field label="Tên mốc"><input required {...NOT_BLANK} data-first value={m.name} onChange={e => setM({ ...m, name: e.target.value })} /></Field>
            <StepColor value={m} onChange={setM} />
          </div>
          <StepDates value={m} tick onChange={setM} />
          <Clash on={false} gone={!p} />
        </div>
        <footer><button className="primary">Lưu</button></footer>
      </form>
    </Modal>
  );
}
