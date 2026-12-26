import '../trips.css';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { same } from '../changes';
import { newId, update, useAccess, useStore } from '../store';
import { BASES, COLORS, FIELD_KINDS, jobsOf, markAt, markOfJob, markOfStep, markOfWorks, marksOf, openMarks, retype, settingsError, settingsOf, settle, stepLook, typesOf, worksOf } from '../settings';
import type { Base, Job, Mark, OwnField, ProjectType, Settings as Values, Work } from '../types';
import { DeleteButton, Field } from '../ui';

/** Mở lại biểu mẫu mỗi khi cài đặt đổi, để không ghi đè lên bản người khác vừa lưu. */
export function Settings() {
  const { db } = useStore();
  const access = useAccess();
  const now = settingsOf(db);
  /** Bao nhiêu dự án đang có giá trị ở mục này. */
  const used = (key: string) => db.projects.filter(p => p.extra[key]).length;
  const places = useMemo(() => new Set(db.duties.map(d => d.place)), [db.duties]);
  /** Bao nhiêu dự án thuộc loại hình này. */
  const typed = (name: string) => db.projects.filter(p => typesOf(now, p.type).includes(name)).length;
  return access.admin && <Form key={JSON.stringify(now)} now={now} used={used} typed={typed} places={places} />;
}

/** `places` là các loại chấm công đang có trong bảng chấm công. */
function Form({ now, used, typed, places }: { now: Values; used: (key: string) => number; typed: (name: string) => number; places: Set<string> }) {
  const [v, setV] = useState(now);
  const [error, setError] = useState('');
  const set = (part: Partial<Values>) => { setV({ ...v, ...part }); setError(''); };
  const step = (i: number, part: Partial<Values['steps'][number]>) => set({ steps: v.steps.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const works = worksOf(v), setWorks = (list: Work[]) => set({ works: list });
  const marks = marksOf(v), live = openMarks(v), setMark = (m: Mark, part: Partial<Mark>) => set({ marks: marks.map(x => (x === m ? { ...m, ...part } : x)) });
  const marked = useMemo(() => new Set([...places].map(p => markAt(now, p).key)), [places, now]);
  const setType = (t: ProjectType, part: Partial<ProjectType>) => set({ types: v.types.map(x => (x === t ? { ...t, ...part } : x)) });
  const jobs = jobsOf(v), setJob = (j: Job, part: Partial<Job>) => set({ jobs: jobs.map(x => (x === j ? { ...j, ...part } : x)) });
  /** Bỏ hoặc ngừng một loại thì mốc và việc đang gán loại đó chuyển sang loại cùng nhóm. */
  const retire = (m: Mark, next: Mark[]) => {
    const spare = next.find(x => x.base === m.base && !x.off && x.key !== m.key)?.key;
    const link = <T extends { mark?: string }>(x: T): T => { if (x.mark !== m.key) return x; const { mark: _, ...rest } = x; return (spare ? { ...rest, mark: spare } : rest) as T; };
    set({ marks: next, steps: v.steps.map(link), works: v.works.map(link), jobs: v.jobs.map(link) });
  };
  const field = (i: number, part: Partial<OwnField>) => set({ fields: v.fields.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const up = <T,>(list: T[], i: number) => { const out = [...list]; out.splice(i - 1, 0, ...out.splice(i, 1)); return out; };
  const next: Values = { ...v, types: v.types.map(x => ({ ...x, name: x.name.replace(/\s+/g, ' ').trim() })), marks: v.marks.map(x => ({ ...x, name: x.name.trim(), short: x.short.trim() })), jobs: v.jobs.map(x => ({ ...x, name: x.name.trim() })), tech: v.tech.trim(), sales: v.sales.trim(), works: v.works.map(x => ({ ...x, name: x.name.trim() })), fields: v.fields.map(x => ({ ...x, name: x.name.trim() })), steps: v.steps.map(x => ({ ...x, name: x.name.trim() })) };
  const save = (e: FormEvent) => {
    e.preventDefault();
    const wrong = settingsError(next);
    if (wrong) return setError(wrong);
    update(d => ({ ...d, settings: [settle(next, now, places)], projects: retype(d.projects, now, next) }));
  };
  return (
    <form className="settings" data-unsaved={!same(next, now) || undefined} onSubmit={save}>
      <section className="panel">
        <h2>Nhân sự</h2>
        <div className="grid">
          <Field label="Khối thực hiện dự án"><input required maxLength={40} value={v.tech} onChange={e => set({ tech: e.target.value })} /></Field>
          <Field label="Khối bán hàng"><input required maxLength={40} value={v.sales} onChange={e => set({ sales: e.target.value })} /></Field>
          <label className="check"><input type="checkbox" checked={v.max > 0} onChange={e => set({ max: e.target.checked ? 6 : 0 })} />Giới hạn số dự án mỗi người</label>
          {v.max > 0 && <Field label="Số dự án tối đa"><input required type="number" min={1} max={999} step={1} value={v.max} onChange={e => set({ max: Math.max(1, Math.trunc(Number(e.target.value)) || 1) })} /></Field>}
        </div>
      </section>
      <section className="panel wide">
        <h2>Loại chấm công</h2>
        <List className="marks" heads={['Tên', 'Ký hiệu', 'Nhóm', 'Công một ngày', 'Công một buổi thứ 7']}>{marks.map((m, i) => (
          <li key={m.key} className={m.off ? 'off' : ''}>
            <input required maxLength={40} aria-label="Tên loại chấm công" value={m.name} onChange={e => setMark(m, { name: e.target.value })} />
            <input required maxLength={4} aria-label={`Ký hiệu của ${m.name}`} value={m.short} onChange={e => setMark(m, { short: e.target.value })} />
            <select aria-label={`Nhóm của ${m.name}`} value={m.base} onChange={e => setMark(m, { base: e.target.value as Base })}>{Object.entries(BASES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
            <Amount label={`Công một ngày ${m.name}`} value={m.day} onChange={day => setMark(m, { day })} />
            <Amount label={`Công một buổi thứ 7 ${m.name}`} value={m.sat} onChange={sat => setMark(m, { sat })} />
            <button type="button" aria-label={`Đưa ${m.name} lên trên`} title="Đưa lên trên" disabled={!i} onClick={() => set({ marks: up(marks, i) })}>↑</button>
            {marked.has(m.key) || m.off ? <button type="button" className="toggle" onClick={() => (m.off ? setMark(m, { off: false }) : retire(m, marks.map(x => (x === m ? { ...m, off: true } : x))))}>{m.off ? 'Dùng lại' : 'Ngừng dùng'}</button>
              : <button type="button" className="danger" aria-label={`Xoá loại chấm công ${m.name}`} title="Xoá loại chấm công" onClick={() => retire(m, marks.filter(x => x !== m))}>✕</button>}
          </li>
        ))}</List>
        <div><button type="button" disabled={marks.length >= 30} onClick={() => { const like = live.find(m => m.base === 'lam'); set({ marks: [...marks, { key: newId('l'), name: '', short: '', base: 'lam', day: like?.day ?? 1, sat: like?.sat ?? 0.5 }] }); }}>Thêm loại chấm công</button></div>
      </section>
      <section className="panel">
        <h2>Loại hình dự án</h2>
        {v.types.length > 0 && <ul className="own-steps kinds">{v.types.map((x, i) => {
          const old = now.types.find(t => t.key === x.key), n = old ? typed(old.name) : 0;
          return (
            <li key={x.key} className={x.off ? 'off' : ''}>
              <input required maxLength={60} pattern="[^+]*" aria-label="Tên loại hình" value={x.name} onChange={e => setType(x, { name: e.target.value })} />
              <span className="count">{n > 0 && `${n} dự án`}</span>
              <button type="button" aria-label={`Đưa ${x.name} lên trên`} title="Đưa lên trên" disabled={!i} onClick={() => set({ types: up(v.types, i) })}>↑</button>
              {n || x.off ? <button type="button" className="toggle" onClick={() => setType(x, { off: !x.off })}>{x.off ? 'Dùng lại' : 'Ngừng dùng'}</button>
                : <button type="button" className="danger" aria-label={`Xoá loại hình ${x.name}`} title="Xoá loại hình" onClick={() => set({ types: v.types.filter(y => y !== x) })}>✕</button>}
            </li>
          );
        })}</ul>}
        <div><button type="button" disabled={v.types.length >= 50} onClick={() => set({ types: [...v.types, { key: newId('h'), name: '' }] })}>Thêm loại hình</button></div>
      </section>
      <section className="panel wide">
        <h2>Loại mốc của dự án</h2>
        <List className="types" heads={['Tên', 'Kiểu', 'Chấm công', 'Màu']}>{v.steps.map((x, i) => (
          <li key={x.key}>
            <input required maxLength={100} aria-label="Tên mốc" value={x.name} onChange={e => step(i, { name: e.target.value })} />
            <select aria-label={`Kiểu của mốc ${x.name}`} value={x.range ? 'range' : 'day'} onChange={e => step(i, { range: e.target.value === 'range' })}><option value="day">Một ngày</option><option value="range">Nhiều ngày</option></select>
            <MarkSelect label={`Chấm công của mốc ${x.name}`} list={live} value={markOfStep(v, x)?.key ?? ''} none="Không lên lịch" onChange={mark => step(i, { mark })} />
            <Color label={`Màu của mốc ${x.name}`} value={stepLook(v, x).color} onChange={color => step(i, { color })} />
            <button type="button" aria-label={`Đưa mốc ${x.name} lên trên`} title="Đưa lên trên" disabled={!i} onClick={() => set({ steps: up(v.steps, i) })}>↑</button>
            <button type="button" className="danger" aria-label={`Xoá mốc ${x.name}`} title="Xoá mốc" onClick={() => set({ steps: v.steps.filter(y => y !== x) })}>✕</button>
          </li>
        ))}</List>
        <div><button type="button" disabled={v.steps.length >= 30} onClick={() => set({ steps: [...v.steps, { key: newId('m'), name: '', range: false, mark: '', color: v.steps.length % COLORS.length + 1 }] })}>Thêm loại mốc</button></div>
      </section>
      <section className="panel">
        <h2>Loại việc của chuyến đi</h2>
        <List className="works" heads={['Tên', 'Chấm công', 'Màu']}>{works.map((x, i) => (
          <li key={x.key}>
            <input required maxLength={60} aria-label="Tên loại việc" value={x.name} onChange={e => setWorks(works.map(y => (y === x ? { ...x, name: e.target.value } : y)))} />
            <MarkSelect label={`Chấm công của ${x.name}`} list={live} value={markOfWorks({ ...v, works }, [x.key]).key} onChange={mark => setWorks(works.map(y => (y === x ? { ...x, mark } : y)))} />
            <Color label={`Màu của ${x.name}`} value={x.color} onChange={color => setWorks(works.map(y => (y === x ? { ...x, color } : y)))} />
            <button type="button" aria-label={`Đưa ${x.name} lên trên`} title="Đưa lên trên" disabled={!i} onClick={() => setWorks(up(works, i))}>↑</button>
            <button type="button" className="danger" aria-label={`Xoá loại việc ${x.name}`} title="Xoá loại việc" disabled={works.length < 2} onClick={() => setWorks(works.filter(y => y !== x))}>✕</button>
          </li>
        ))}</List>
        <div><button type="button" disabled={works.length >= 20} onClick={() => setWorks([...works, { key: newId('v'), name: '', color: works.length % COLORS.length + 1 }])}>Thêm loại việc</button></div>
      </section>
      <section className="panel">
        <h2>Việc xếp theo ngày</h2>
        <List className="jobs" heads={['Tên', 'Chấm công']}>{jobs.map(j => (
          <li key={j.key} className={j.off ? 'off' : ''}>
            <input required maxLength={60} aria-label="Tên việc" value={j.name} onChange={e => setJob(j, { name: e.target.value })} />
            <MarkSelect label={`Chấm công của ${j.name}`} list={live} off={j.key === 'nghi'} value={markOfJob(v, j.key).key} onChange={mark => setJob(j, { mark })} />
            <button type="button" className="toggle" onClick={() => setJob(j, { off: !j.off })}>{j.off ? 'Dùng lại' : 'Ngừng dùng'}</button>
          </li>
        ))}</List>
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

/** Danh sách có tên cột ở trên cùng. */
const List = ({ className, heads, children }: { className: string; heads: string[]; children: ReactNode }) =>
  <ul className={`own-steps ${className}`}><li className="heads" aria-hidden="true">{heads.map(h => <span key={h}>{h}</span>)}</li>{children}</ul>;

/** `off` là chọn trong các loại nghỉ, không thì trong các loại đi làm. */
const MarkSelect = ({ label, list, value, none, off = false, onChange }: { label: string; list: Mark[]; value: string; none?: string; off?: boolean; onChange: (key: string) => void }) => (
  <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
    {none && <option value="">{none}</option>}{list.filter(m => (m.base === 'nghi') === off).map(m => <option key={m.key} value={m.key}>{m.name || '…'}</option>)}
  </select>
);
const Color = ({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) => (
  <span className="color-pick"><i className={`dot w-${value}`} /><select aria-label={label} value={value} onChange={e => onChange(Number(e.target.value))}>
    {!value && <option value={0}>Xám</option>}{COLORS.map((c, k) => <option key={c} value={k + 1}>{c}</option>)}
  </select></span>
);

/** Nhận cả dấu phẩy và dấu chấm. */
function Amount({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value).replace('.', ','));
  return <input required aria-label={label} inputMode="decimal" pattern="\d{1,2}([.,]\d{1,3})?" value={text} onChange={e => {
    setText(e.target.value);
    const n = Number(e.target.value.trim().replace(',', '.'));
    if (e.target.value.trim() && Number.isFinite(n)) onChange(n);
  }} />;
}
