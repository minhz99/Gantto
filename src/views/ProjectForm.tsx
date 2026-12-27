import { useState, type FormEvent, type KeyboardEvent } from 'react';
import '../project.css';
import { CLOUD } from '../backend';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import { findClient, retitle } from '../customers';
import { hasPart, inText, isOver, joinTypes, roleName, roleOr, settingsOf, stagesOf, stepsFor, typesOf, waitName, waitsOf } from '../settings';
import type { Milestone, OwnField, Product, Project, Status } from '../types';
import { dmy, DateInput, Field, Modal } from '../ui';
import { GroupsForm } from './GroupsForm';
import { ClientDialog, CustomerForm } from './Customers';
import { CustomerPicker } from './CustomerPicker';
import { PeoplePicker, Picker } from './PeoplePicker';
import { DataList } from './DataList';
import { ProjectFacts } from './ProjectFacts';
import { AfterSigned, cleanStep, missingSteps, openStep, StepDates } from './StepForm';

/** Ô nhập của một mục công ty tự đặt. Giá trị cũ không hợp với kiểu mới thì vẫn hiện như chữ, để không bị giấu mất. */
function OwnInput({ field, value, onChange }: { field: OwnField; value: string; onChange: (v: string) => void }) {
  if (field.kind === 'co' && ['', '1'].includes(value)) return <label className="check"><input type="checkbox" checked={value === '1'} onChange={e => onChange(e.target.checked ? '1' : '')} />{field.name}</label>;
  if (field.options?.length) return (
    <Field label={field.name}><select value={value} onChange={e => onChange(e.target.value)}>
      <option value="">Chưa chọn</option>{[...field.options, ...(value && !field.options.includes(value) ? [value] : [])].map(o => <option key={o}>{o}</option>)}
    </select></Field>
  );
  const plain = field.kind === 'ngay' ? !/^(\d{4}-\d{2}-\d{2})?$/.test(value) : field.kind !== 'so' || !Number.isFinite(Number(value));
  return (
    <Field label={field.name}>
      {plain ? <input maxLength={2000} value={value} onChange={e => onChange(e.target.value)} />
        : field.kind === 'ngay' ? <DateInput value={value} onChange={onChange} />
          : <input type="number" step="any" value={value} onChange={e => onChange(e.target.value)} />}
    </Field>
  );
}

type Tab = 'chung' | 'moc' | 'khach' | 'xem';

/** Người không sửa được thì xem trang tóm tắt, không phải biểu mẫu bị khoá. */
export function ProjectForm(props: { initial: Project; onClose: () => void }) {
  const access = useAccess();
  return access.edit || (!!props.initial.id && access.own(props.initial)) ? <Edit {...props} /> : <ProjectFacts {...props} />;
}

function Edit({ initial, onClose }: { initial: Project; onClose: () => void }) {
  const { db } = useStore();
  const access = useAccess();
  const s = settingsOf(db), canDate = access.dates(initial), canContact = access.contact(initial);
  const [p, setP] = useState(() => ({ ...initial, milestones: initial.id ? initial.milestones.map(m => openStep(m, s)) : initial.milestones }));
  const [first] = useState(p);
  /** Tên khách hàng đang thêm, null là không mở biểu mẫu. */
  const [adding, setAdding] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  const [groups, setGroups] = useState(false);
  /** Đã bấm Lưu mà chưa chọn khách hàng. */
  const [asked, setAsked] = useState(false);
  const [typedName, setTypedName] = useState('');
  const [tab, setTab] = useState<Tab>('chung');
  const work = L.withTrips(db).assignments.filter(a => a.project === initial.id).length;
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP(old => ({ ...old, [k]: v }));
  const setStep = (old: Milestone, v: Milestone) => set('milestones', p.milestones.map(m => (m === old ? v : m)));
  const setProduct = (id: string, v: Partial<Product>) => set('products', p.products.map(x => (x.id === id ? { ...x, ...v } : x)));
  const many = p.products.length > 0;
  /** Hạn đã đặt chỉ người quản lý dự án bỏ được, xem sameDue trong src/access.ts. */
  const droppable = (x: Product) => access.edit || !x.deadline || (!initial.products.some(y => y.id === x.id) && x.deadline !== initial.deadline);
  const kinds = typesOf(s, p.type), client = findClient(db, p.company);
  /** Dự án mới của khách cũ thì lấy sẵn thông tin liên hệ của dự án gần nhất. */
  const choose = (company: string) => {
    const last = findClient(db, company)?.projects.find(x => x.id !== p.id);
    setP({ ...p, company, ...(last && !p.id ? { industry: last.industry, address: last.address, contact: last.contact, phone: last.phone } : {}) });
    setAsked(false);
  };
  const text = (k: 'industry' | 'address' | 'contact' | 'phone') =>
    <input value={p[k].replace(/\n+/g, ', ')} type={k === 'phone' ? 'tel' : 'text'} disabled={!canContact} onChange={e => set(k, e.target.value)} />;
  const date = (k: 'signed' | 'deadline' | 'waitingSince') =>
    <DateInput value={p[k]} disabled={k !== 'waitingSince' && !access.edit} onChange={d => set(k, d)} />;
  const who = (k: 'tech' | 'sales', dept: 'KT' | 'KD') => (
    <select disabled={!access.edit} value={p[k]} onChange={e => set(k, e.target.value)}>
      <option value="">Chưa phân công</option>
      {db.people.filter(x => x.dept === dept && (x.active || x.id === p[k])).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
  const load = p.tech ? db.projects.filter(x => x.id !== p.id && L.isWorking(x, s) && x.tech === p.tech).length + (L.isWorking(p, s) ? 1 : 0) : 0;
  const lateSign = p.signed && p.deadline && p.deadline < p.signed || p.products.some(x => x.deadline && x.deadline < p.signed);
  const free = (chosen: string[]) => db.people.filter(x => (x.active || chosen.includes(x.id)) && x.id !== p.tech && x.id !== p.sales);
  const days = db.people
    .map(x => ({ name: x.name, n: new Set(L.withTrips(db).assignments.filter(a => a.project === p.id && a.person === x.id).map(a => a.date)).size }))
    .filter(x => p.id && x.n);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const next = { ...p, company: access.edit ? p.company.trim() : p.company, milestones: p.milestones.map(cleanStep), helpers: p.helpers.filter(x => x !== p.tech && x !== p.sales) };
    if (!next.company) { setTab('chung'); return setAsked(true); }
    if (next.products.some(x => !x.name.trim()) || lateSign || p.milestones.some(L.badRange)) return setTab('moc');
    update(d => ({
      ...d,
      projects: next.id ? d.projects.map(x => (x.id === next.id ? next : x)) : [...d.projects, { ...next, id: newId('p') }],
      // Chuyến đi mang tên khách hàng thì đổi tên theo.
      trips: next.id ? retitle(d.trips, new Set([next.id]), () => initial.company, next.company) : d.trips,
    }));
    onClose();
  };
  const remove = () => {
    update(d => ({ ...d, projects: d.projects.filter(x => x.id !== initial.id), assignments: d.assignments.filter(a => a.project !== initial.id), trips: d.trips.filter(t => t.project !== initial.id) }));
    onClose();
  };
  /** Các mốc chung của dự án, hoặc mốc riêng của một sản phẩm. */
  const steps = (product = '') => {
    const list = p.milestones.filter(m => (m.product ?? '') === product);
    const types = missingSteps(p, s, product);
    const add = () => set('milestones', [...p.milestones, { key: newId('m'), name: '', ...(product ? { product } : {}), plan: '', done: '' }]);
    return (
      <>
        <ul className="steps">
          {list.map(m => (
            <li key={m.key}>
              <input type="checkbox" className="tick" checked={!!m.done} aria-label={`Đã xong ${m.name}`} title={m.done ? `Xong ngày ${dmy(m.done)}` : 'Đánh dấu đã xong'} onChange={e => setStep(m, { ...m, done: e.target.checked ? L.doneDay(m, L.today()) : '' })} />
              <Field label="Tên mốc"><input required value={m.name} disabled={!canDate} onChange={e => setStep(m, { ...m, name: e.target.value })} /></Field>
              <StepDates value={m} off={!canDate} onChange={v => setStep(m, v)} />
              {canDate && <button type="button" className="danger" aria-label={`Xoá mốc ${m.name}`} title="Xoá mốc" onClick={() => set('milestones', p.milestones.filter(x => x !== m))}>✕</button>}
            </li>
          ))}
        </ul>
        {canDate && <div className="add-steps"><button type="button" className="add-step" onClick={add}>Thêm mốc</button>
          {types.length > 0 && <select aria-label="Thêm mốc có sẵn" value="" onChange={e => {
            const t = types.find(x => x.key === e.target.value);
            if (t) set('milestones', [...p.milestones, openStep(L.newStep({ kind: t.key, name: t.name }, product), s)]);
          }}><option value="">Thêm mốc có sẵn</option>{types.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}</select>}</div>}
      </>
    );
  };
  const contacts = hasPart(s, 'lienhe') || !!(first.industry || first.address || first.contact || first.phone), asks = hasPart(s, 'solieu') || first.data.length > 0;
  const tabs = ([['chung', 'Chung'], ['moc', 'Mốc'], (contacts || asks) && ['khach', 'Khách hàng'], CLOUD && access.edit && ['xem', 'Quyền xem']] as const).filter(x => !!x) as [Tab, string][];
  const onTab = (e: KeyboardEvent) => {
    const at = tabs.findIndex(t => t[0] === tab), to = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at - 1 : -1;
    if (!tabs[to]) return;
    e.preventDefault();
    setTab(tabs[to][0]);
    document.getElementById(`the-${tabs[to][0]}`)?.focus();
  };
  const panel = (id: Tab) => ({ role: 'tabpanel', id: `phan-${id}`, 'aria-labelledby': `the-${id}`, 'data-tab': id, hidden: tab !== id, className: 'body grid' });
  /** Ô còn thiếu nằm ở thẻ khác thì mở thẻ đó, vì trình duyệt không báo lỗi được ở ô đang ẩn. */
  const onInvalid = (e: FormEvent<HTMLFormElement>) => {
    const el = e.target as HTMLInputElement, at = el.closest<HTMLElement>('[data-tab]');
    if (!at?.hidden) return;
    e.preventDefault();
    if (el !== e.currentTarget.querySelector(':is(input, select, textarea):invalid')) return;
    setTab(at.dataset.tab as Tab);
    setTimeout(() => el.reportValidity());
  };
  return (
    <>
      <Modal guard dirty={p !== first} title={p.id ? 'Sửa dự án' : 'Thêm dự án'} onClose={onClose}>
        <form className="project-form" onSubmit={save} onInvalidCapture={onInvalid}>
          <div className="tabs" role="tablist" aria-label="Các phần của dự án" onKeyDown={onTab}>
            {tabs.map(([id, label]) => <button type="button" key={id} role="tab" id={`the-${id}`} aria-controls={`phan-${id}`} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{label}</button>)}
          </div>
          <div {...panel('chung')}>
            <div className="wide client-row">
              <CustomerPicker value={p.company} disabled={!access.edit} first={!initial.id} onChange={choose} onAdd={setAdding} />
              {client && client.projects.some(x => x.id !== p.id) && <button type="button" onClick={() => setPast(true)}>Dự án đã làm ({client.projects.filter(x => x.id !== p.id).length})</button>}
            </div>
            {client?.short && <p className="wide hint">{client.name}</p>}
            {asked && <p className="warn wide" role="alert">Chưa chọn khách hàng.</p>}
            <Picker label="Loại hình" none="Chưa chọn" value={kinds} onChange={v => setP({ ...p, type: joinTypes(s, v), ...(p.id ? {} : { milestones: stepsFor(p.milestones, s, v) }) })}
              options={[...s.types.filter(t => !t.off || kinds.includes(t.name)).map(t => t.name), ...kinds.filter(k => !s.types.some(t => t.name === k))].map(name => ({ id: name, name }))} />
            <Field label="Giai đoạn"><select value={p.status} onChange={e => set('status', e.target.value as Status)}>{([['auto', L.STATUS.auto], ...stagesOf(s, p.status)] as [Status, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label={roleName(s, 'tech')}>{who('tech', 'KT')}</Field>
            {(hasPart(s, 'banhang') || first.sales) && <Field label={roleName(s, 'sales')}>{who('sales', 'KD')}</Field>}
            {(hasPart(s, 'hotro') || first.helpers.length > 0) && <div className="wide"><PeoplePicker label={roleName(s, 'helpers')} people={free(p.helpers)} value={p.helpers} onChange={v => set('helpers', v)} /></div>}
            {isOver(s, load) && <p className="warn wide">Người này sẽ phụ trách {load} dự án, vượt mức {s.max}.</p>}
            {(hasPart(s, 'cho') || first.waiting) && <><Field label="Đang chờ"><select value={p.waiting} onChange={e => { const waiting = e.target.value as Project['waiting']; setP({ ...p, waiting, waitingSince: waiting ? p.waitingSince || L.today() : '' }); }}>
              <option value="">Không chờ ai</option>{waitsOf(s).filter(w => !w.off || w.key === p.waiting).map(w => <option key={w.key} value={w.key}>{w.name}</option>)}{p.waiting && !waitsOf(s).some(w => w.key === p.waiting) && <option value={p.waiting}>{waitName(s, p.waiting)}</option>}
            </select></Field>
            {p.waiting ? <Field label="Chờ từ ngày">{date('waitingSince')}</Field> : <span className="gap" />}</>}
            {s.fields.length > 0 && <h3 className="wide">Thông tin thêm</h3>}
            {s.fields.map(f => <OwnInput key={f.key} field={f} value={p.extra[f.key] ?? ''} onChange={v => {
              const { [f.key]: _, ...rest } = p.extra;
              set('extra', v ? { ...rest, [f.key]: v } : rest);
            }} />)}
            <Field label="Ghi chú" wide><textarea rows={3} value={p.note} onChange={e => set('note', e.target.value)} /></Field>
            {access.edit && initial.id && <details className="wide danger-zone"><summary>Xoá dự án</summary><div className="danger-body">
              <p className="hint">Xoá hẳn dự án này{work > 0 && ` cùng ${work} lượt lịch`}. Gõ đúng tên dự án “{initial.company}” để xác nhận.</p>
              <Field label="Tên dự án"><input value={typedName} autoComplete="off" spellCheck={false} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} onChange={e => setTypedName(e.target.value)} /></Field>
              <div><button type="button" className="solid danger" disabled={typedName.trim() !== initial.company.trim()} onClick={remove}>Xoá dự án</button></div>
            </div></details>}
          </div>
          <div {...panel('moc')}>
            <Field label="Ngày ký hợp đồng">{date('signed')}</Field>
            {many ? <span className="gap" /> : <div className="due-pair"><Field label="Thời hạn">{date('deadline')}</Field><AfterSigned signed={p.signed} off={!access.edit} value={p.deadline} onChange={v => set('deadline', v)} /></div>}
            {lateSign && <p className="warn wide">Thời hạn đang sớm hơn ngày ký.</p>}
            <div className="wide product-list">{steps()}</div>
            {((canDate && hasPart(s, 'sanpham')) || first.products.length > 0) && <><h3 className="wide">Sản phẩm bàn giao</h3>
            <div className="wide product-list">
              {p.products.map(x => (
                <section key={x.id} className="product" aria-label={x.name || 'Sản phẩm mới'}>
                  <div className="product-head">
                    <Field label="Tên sản phẩm"><input required value={x.name} disabled={!canDate} onChange={e => setProduct(x.id, { name: e.target.value })} /></Field>
                    <Field label="Thời hạn"><DateInput value={x.deadline} disabled={!access.edit} onChange={deadline => setProduct(x.id, { deadline })} /></Field>
                    <AfterSigned signed={p.signed} off={!access.edit} value={x.deadline} onChange={deadline => setProduct(x.id, { deadline })} />
                    {canDate && droppable(x) && <button type="button" className="danger" onClick={() => setP(L.removeProduct(p, x.id))}>Xoá</button>}
                  </div>
                  <details open={p.products.length <= 3 || !x.name}><summary>Các mốc</summary>{steps(x.id)}</details>
                  {canDate && x.deadline && <div><button type="button" onClick={() => setP(L.repeatProduct(p, x.id, newId('s')))}>Thêm bản năm sau</button></div>}
                </section>
              ))}
              {canDate && <div><button type="button" onClick={() => setP(old => { const next = L.addProduct(old, () => newId('s'), s.steps); return { ...next, milestones: next.milestones.map(m => openStep(m, s)) }; })}>Thêm sản phẩm</button></div>}
            </div></>}
            {days.length > 0 && <p className="wide hint">Số ngày trong lịch: {days.map(x => `${x.name} ${x.n}`).join(', ')}</p>}
          </div>
          {(contacts || asks) && <div {...panel('khach')}>
            {contacts && <>
            <Field label="Ngành nghề">{text('industry')}</Field>
            <Field label="Địa chỉ" wide>{text('address')}</Field>
            <Field label="Người liên hệ">{text('contact')}</Field>
            <Field label="Số điện thoại">{text('phone')}</Field></>}
            {asks && <><h3 className="wide">Số liệu cần xin{p.data.length > 0 && ` (có ${p.data.filter(x => x.state === 'co').length}/${p.data.filter(x => x.state !== 'khong').length})`}</h3>
            <div className="wide product-list"><DataList value={p.data} onChange={v => set('data', v)} /></div></>}
          </div>}
          {CLOUD && access.edit && <div {...panel('xem')}>
              <p className="wide hint">{roleOr(s, 'tech', 'Người phụ trách')} và {inText(roleName(s, 'helpers'))} luôn xem được dự án.</p>
              <label className="check wide"><input type="checkbox" checked={!!p.shared} onChange={e => set('shared', e.target.checked)} />Mọi nhân viên đều xem được</label>
              {!p.shared && <>
                <PeoplePicker label="Thêm người xem" people={free(p.viewers).filter(x => !p.helpers.includes(x.id))} value={p.viewers} onChange={v => set('viewers', v)} />
                <div className="field"><span id="nhom">Thêm cả nhóm</span><div className="group-row">
                  <select aria-labelledby="nhom" value="" onChange={e => {
                    const g = db.groups.find(x => x.id === e.target.value);
                    if (g) set('viewers', [...new Set([...p.viewers, ...g.members])]);
                  }}><option value="">Chọn nhóm</option>{db.groups.map(g => <option key={g.id} value={g.id}>{g.name} ({g.members.length})</option>)}</select>
                  <button type="button" onClick={() => setGroups(true)}>Sửa nhóm</button>
                </div></div>
              </>}
          </div>}
          <footer><button className="primary">Lưu</button></footer>
        </form>
      </Modal>
      {adding !== null && <CustomerForm initial={{ id: '', name: adding, short: '', projects: [] }} onSaved={choose} onClose={() => setAdding(null)} />}
      {past && client && <ClientDialog client={client} onClose={() => setPast(false)} />}
      {groups && <GroupsForm picked={p.viewers} onClose={() => setGroups(false)} />}
    </>
  );
}
