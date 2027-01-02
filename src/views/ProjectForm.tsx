import { useState, type FormEvent } from 'react';
import '../project.css';
import { CLOUD } from '../backend';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import { calledOf, clientOf, clientsOf, findClient, retitle, type Client } from '../customers';
import { asStage, HELPERS, hasPart, isOver, joinTypes, roleName, setStage, settingsOf, stagesOf, stepsFor, tidy, typesOf, waitName, waitsOf } from '../settings';
import type { Milestone, OwnField, Product, Project } from '../types';
import { blend } from '../changes';
import { addRow, Clash, DateInput, dmy, dropRow, Field, Modal, NOT_BLANK, tabKeys, unlessClash } from '../ui';
import { keepTrips } from '../trips';
import { canOf, leadsIn, leadsOf, stillHere, unitRows, withUnits } from '../units';
import { Rights } from './Rights';
import { LeadUnits } from './LeadUnits';
import { GroupsForm } from './GroupsForm';
import { ClientDialog, CustomerForm } from './Customers';
import { CustomerPicker } from './CustomerPicker';
import { PeoplePicker, Picker } from './PeoplePicker';
import { DataList } from './DataList';
import { ProjectFacts } from './ProjectFacts';
import { pastSteps } from '../stepcolor';
import { AfterSigned, LAST_DUE, missingSteps, openStep, pickStep, StepColor, StepDates, StepOptions } from './StepForm';

/** Ô nhập của một mục công ty tự đặt. Giá trị cũ không hợp với kiểu mới thì vẫn hiện như chữ, để không bị giấu mất. */
function OwnInput({ field, value, off, onChange }: { field: OwnField; value: string; off: boolean; onChange: (v: string) => void }) {
  if (field.kind === 'co' && ['', '1'].includes(value)) return <label className="check"><input type="checkbox" disabled={off} checked={value === '1'} onChange={e => onChange(e.target.checked ? '1' : '')} />{field.name}</label>;
  if (field.options?.length) return (
    <Field label={field.name}><select disabled={off} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">Chưa chọn</option>{[...field.options, ...(value && !field.options.includes(value) ? [value] : [])].map(o => <option key={o}>{o}</option>)}
    </select></Field>
  );
  const plain = field.kind === 'ngay' ? !/^(\d{4}-\d{2}-\d{2})?$/.test(value) : field.kind !== 'so' || !Number.isFinite(Number(value));
  return (
    <Field label={field.name}>
      {plain ? <input disabled={off} maxLength={2000} value={value} onChange={e => onChange(e.target.value)} />
        : field.kind === 'ngay' ? <DateInput disabled={off} value={value} onChange={onChange} />
          : <input disabled={off} type="number" step="any" value={value} onChange={e => onChange(e.target.value)} />}
    </Field>
  );
}

type Tab = 'chung' | 'moc' | 'khach' | 'xem';
/** Các ô về khách hàng, lấy sẵn từ dự án trước của họ. */
const CONTACT = ['industry', 'address', 'contact', 'phone'] as const;
/** Các ô thuộc quyền sửa thông tin dự án. */
const INFO = ['type', 'status', 'phase', 'waiting', 'waitingSince', 'extra', 'note', 'data'] as const;

/** Người không sửa được thì xem trang tóm tắt, không phải biểu mẫu bị khoá. */
export function ProjectForm(props: { initial: Project; onSaved?: (id: string) => void; onClose: () => void }) {
  const access = useAccess();
  return access.edit || (!!props.initial.id && access.own(props.initial)) ? <Edit {...props} /> : <ProjectFacts {...props} />;
}

function Edit({ initial, onSaved, onClose }: { initial: Project; onSaved?: (id: string) => void; onClose: () => void }) {
  const { db } = useStore();
  const access = useAccess();
  const s = settingsOf(db), canDate = access.can(initial, 'moc'), canContact = access.can(initial, 'khach'), canInfo = access.can(initial, 'thongtin'), canDone = access.can(initial, 'xong'), canDue = access.can(initial, 'han'), canHelp = access.can(initial, 'hotro');
  const [p, setP] = useState(() => ({ ...initial, milestones: initial.id ? initial.milestones.map(m => openStep(m, s)) : initial.milestones }));
  const [first] = useState(p);
  /** Tên khách hàng đang thêm, null là không mở biểu mẫu. */
  const [adding, setAdding] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  const [groups, setGroups] = useState(false), [added, setAdded] = useState('');
  const [clash, setClash] = useState(false);
  /** Đã bấm Lưu mà chưa chọn khách hàng. */
  const [asked, setAsked] = useState(false);
  const [typedName, setTypedName] = useState('');
  const [tab, setTab] = useState<Tab>('chung');
  const work = L.withTrips(db).assignments.filter(a => a.project === initial.id).length;
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP(old => ({ ...old, [k]: v }));
  const setStep = (old: Milestone, v: Milestone) => set('milestones', p.milestones.map(m => (m === old ? v : m)));
  const setProduct = (id: string, v: Partial<Product>) => set('products', p.products.map(x => (x.id === id ? { ...x, ...v } : x)));
  const many = p.products.length > 0;
  /** Hạn đã đặt chỉ người sửa được thời hạn mới bỏ được, xem sameDue trong src/access.ts. */
  const droppable = (x: Product) => canDue || !x.deadline || (!initial.products.some(y => y.id === x.id) && x.deadline !== initial.deadline);
  const fields = s.fields.filter(f => !f.off || first.extra[f.key]);
  const kinds = typesOf(s, p.type), client = findClient(db, p.company);
  /** Dự án mới của khách cũ thì lấy sẵn thông tin liên hệ của dự án gần nhất. Chọn lại khách khác thì thay thông tin của khách trước, chỉ giữ phần tự gõ. */
  const [picked, setPicked] = useState<Client | null>(null);
  const choose = (company: string) => {
    setPicked(findClient(db, company) ?? null);
    const last = findClient(db, company)?.projects[0], before = client?.projects ?? [];
    const kept = p.id ? [] : CONTACT.filter(k => !p[k] || before.some(x => x[k] === p[k]));
    setP({ ...p, company, ...Object.fromEntries(kept.map(k => [k, last?.[k] ?? ''])) });
    setAsked(false);
  };
  const text = (k: (typeof CONTACT)[number]) =>
    <input value={p[k].replace(/\n+/g, ', ')} type={k === 'phone' ? 'tel' : 'text'} disabled={!canContact} onChange={e => set(k, e.target.value)} />;
  const lastDue = p.signed && L.addDays(p.signed, LAST_DUE);
  const date = (k: 'signed' | 'deadline' | 'waitingSince') =>
    <DateInput value={p[k]} disabled={k === 'waitingSince' ? !canInfo : !canDue} max={k === 'deadline' ? lastDue : ''} onChange={d => set(k, d)} />;
  const holders = [...unitRows(s, p).map(u => u.key), ...(hasPart(s, 'hotro') || p.helpers.length ? [HELPERS] : [])], own = Object.keys(p.rights).length > 0;
  const load = Math.max(0, ...leadsIn(s, p, 'KT').map(id => db.projects.filter(x => x.id !== p.id && L.isWorking(x, s) && leadsIn(s, x, 'KT').includes(id)).length + (L.isWorking(p, s) ? 1 : 0)));
  const lateDue = !!p.signed && !!p.deadline && p.deadline < p.signed, lateProduct = p.products.some(x => x.deadline && x.deadline < p.signed);
  const free = (chosen: string[]) => db.people.filter(x => (x.active || chosen.includes(x.id)) && !leadsOf(p).includes(x.id));
  const placed = L.withTrips(db).assignments, mine = p.id ? [...placed, ...L.surveyWork(db.projects.filter(x => x.id === p.id), placed, db.trips, '1000-01-01', '9000-01-01', s)].filter(a => a.project === p.id) : [];
  const days = db.people
    .map(x => ({ name: x.name, n: new Set(mine.filter(a => a.person === x.id).map(a => a.date)).size }))
    .filter(x => p.id && x.n);
  /** Mở thẻ có chỗ sai và đưa tới dòng báo đầu tiên, kể cả khi mốc nằm trong phần đang gập. */
  const showWrong = (form: HTMLFormElement, at: Tab) => {
    setTab(at);
    setTimeout(() => {
      const warn = form.querySelector(`[data-tab="${at}"] .warn`), fold = warn?.closest('details');
      if (fold) fold.open = true;
      warn?.scrollIntoView({ block: 'nearest' });
    });
  };
  /** Khách vừa chọn có thể được nơi khác đổi tên trong lúc biểu mẫu đang mở. */
  const calledNow = () => {
    if (!picked || findClient(db, p.company)) return p.company.trim();
    const now = picked.id ? clientsOf(db).find(c => c.id === picked.id) : picked.projects.map(x => clientOf(db, x.id)).find(c => !!c);
    return now ? calledOf(now) : p.company.trim();
  };
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Quyền có thể vừa bị rút lúc đang gõ: phần đó về như cũ, kẻo máy chủ từ chối cả lần lưu.
    const back = p.id ? [...(canContact ? [] : CONTACT), ...(canInfo ? [] : INFO)] : [];
    const gone = leadsOf(p).some(x => !stillHere(db.people, leadsOf(initial), [x]).length);
    const now = gone ? withUnits(s, p, unitRows(s, p).map(u => ({ ...u, people: stillHere(db.people, leadsOf(initial), u.people) }))) : p;
    const next = { ...now, viewers: stillHere(db.people, initial.viewers, p.viewers), ...Object.fromEntries(back.map(k => [k, initial[k]])), company: access.edit ? calledNow() : p.company, milestones: p.milestones.map(L.cleanStep), helpers: canHelp ? stillHere(db.people, initial.helpers, p.helpers).filter(x => !leadsOf(now).includes(x)) : p.helpers };
    if (!next.company) { setAsked(true); return showWrong(e.currentTarget, 'chung'); }
    if (lateDue) return showWrong(e.currentTarget, 'chung');
    if (next.products.some(x => !x.name.trim()) || lateProduct || p.milestones.some(m => L.badRange(m) || L.tooLong(m, initial.milestones.find(x => x.key === m.key)))) return showWrong(e.currentTarget, 'moc');
    const saved = next.id ? unlessClash(() => blend(db.projects.find(x => x.id === next.id), { ...initial, milestones: initial.milestones.map(L.cleanStep) }, next)) : next;
    if (!saved || L.lostProduct(saved, next)) return setClash(true);
    const was = db.projects.find(x => x.id === next.id), id = next.id || newId('p');
    update(d => ({
      ...d,
      projects: next.id ? d.projects.map(x => (x.id === next.id ? saved : x)) : [...d.projects, { ...next, id }],
      // Chuyến đi mang tên khách hàng thì đổi tên theo.
      trips: was ? retitle(access.edit ? keepTrips(d.trips, was, saved) : d.trips, new Set([was.id]), () => was.company, saved.company) : d.trips,
    }));
    onSaved?.(id);
    onClose();
  };
  const remove = () => {
    update(d => ({ ...d, projects: d.projects.filter(x => x.id !== initial.id), assignments: d.assignments.filter(a => a.project !== initial.id), trips: d.trips.filter(t => t.project !== initial.id) }));
    onClose();
  };
  /** Các mốc chung của dự án, hoặc mốc riêng của một sản phẩm. */
  const steps = (product = '') => {
    const list = p.milestones.filter(m => (m.product ?? '') === product);
    const types = missingSteps(p, s, product), past = pastSteps(db.projects, s, list);
    const add = () => set('milestones', [...p.milestones, { key: newId('m'), name: '', ...(product ? { product } : {}), plan: '', done: '' }]);
    return (
      <>
        <ul className="steps">
          {list.map(m => (
            <li key={m.key}>
              <input type="checkbox" className="tick" disabled={!canDone} checked={!!m.done} aria-label={`Đã xong ${m.name}`} title={m.done ? `Xong ngày ${dmy(m.done)}` : 'Đánh dấu đã xong'} onChange={e => setStep(m, { ...m, done: e.target.checked ? L.doneDay(m, L.today()) : '' })} />
              <Field label="Tên mốc"><input required data-name {...NOT_BLANK} value={m.name} disabled={!canDate} onChange={e => setStep(m, { ...m, name: e.target.value })} /></Field>
              <StepColor value={m} off={!canDate} onChange={v => setStep(m, v)} />
              <StepDates value={m} off={!canDate} tick={canDone} onChange={v => setStep(m, v)} />
              {canDate && <button type="button" className="danger" aria-label={`Xoá mốc ${m.name}`} title="Xoá mốc" onClick={() => dropRow(() => set('milestones', p.milestones.filter(x => x !== m)))}>✕</button>}
            </li>
          ))}
        </ul>
        {canDate && <div className="add-steps"><button type="button" data-add className="add-step" onClick={e => addRow(e.currentTarget.parentElement?.previousElementSibling, add)}>Thêm mốc</button>
          {types.length + past.length > 0 && <select aria-label="Thêm mốc có sẵn" value="" onChange={e => {
            const own = newId('m'), { key, ...m } = pickStep(e.target.value, s, past, own);
            if (m.name) set('milestones', [...p.milestones, openStep({ key: product && key !== own ? `${key}@${product}` : key, ...m, ...(product ? { product } : {}) }, s)]);
          }}><option value="">Thêm mốc có sẵn</option><StepOptions types={types} past={past} /></select>}</div>}
      </>
    );
  };
  const contacts = hasPart(s, 'lienhe') || !!(first.industry || first.address || first.contact || first.phone), asks = hasPart(s, 'solieu') || first.data.length > 0;
  const tabs = ([['chung', 'Chung'], ['moc', 'Mốc'], (contacts || asks) && ['khach', 'Khách hàng'], CLOUD && access.edit && ['xem', 'Quyền']] as const).filter(x => !!x) as [Tab, string][];
  const panel = (id: Tab) => ({ role: 'tabpanel', id: `phan-${id}`, 'aria-labelledby': `the-${id}`, 'data-tab': id, hidden: tab !== id, className: 'body grid' });
  /** Ô còn thiếu nằm ở thẻ khác hoặc trong phần đang gập thì mở ra, vì trình duyệt không báo lỗi được ở ô đang ẩn. */
  const onInvalid = (e: FormEvent<HTMLFormElement>) => {
    const el = e.target as HTMLInputElement, at = el.closest<HTMLElement>('[data-tab]');
    const fold = el.closest('details');
    if (!at?.hidden && (!fold || fold.open)) return;
    e.preventDefault();
    if (el !== e.currentTarget.querySelector(':is(input, select, textarea):invalid')) return;
    if (at) setTab(at.dataset.tab as Tab);
    if (fold) fold.open = true;
    setTimeout(() => el.reportValidity());
  };
  return (
    <>
      <Modal guard dirty={p !== first} title={p.id ? 'Sửa dự án' : 'Thêm dự án'} onClose={onClose}>
        <form className="project-form" onSubmit={save} onInvalidCapture={onInvalid}>
          <div className="tabs" role="tablist" aria-label="Các phần của dự án" onKeyDown={tabKeys}>
            {tabs.map(([id, label]) => <button type="button" key={id} role="tab" id={`the-${id}`} aria-controls={`phan-${id}`} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{label}</button>)}
          </div>
          <div {...panel('chung')}>
            <div className="wide client-row">
              <CustomerPicker value={p.company} disabled={!access.edit} first={!initial.id} onChange={choose} onAdd={setAdding} />
              {client && client.projects.some(x => x.id !== p.id) && <button type="button" onClick={() => setPast(true)}>Dự án đã làm ({client.projects.filter(x => x.id !== p.id).length})</button>}
            </div>
            {client?.short && <p className="wide hint">{client.name}</p>}
            {asked && <p className="warn wide" role="alert">Chưa chọn khách hàng.</p>}
            <Picker label="Loại hình" none="Chưa chọn" disabled={!canInfo} value={kinds} onChange={v => setP({ ...p, type: joinTypes(s, v), ...(p.id ? {} : { milestones: stepsFor(p.milestones, s, v) }) })}
              options={[...s.types.filter(t => !t.off || kinds.includes(t.name)).map(t => t.name), ...kinds.filter(k => !s.types.some(t => t.name === k))].map(name => ({ id: name, name }))} />
            <Field label="Giai đoạn"><select disabled={!canInfo} value={setStage(s, p)} onChange={e => setP({ ...p, ...asStage(s, e.target.value) })}>{[['auto', L.STATUS.auto], ...stagesOf(s, setStage(s, p))].map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Ngày ký hợp đồng">{date('signed')}</Field>
            {many ? <span className="gap" /> : <div className="due-pair"><Field label="Thời hạn">{date('deadline')}</Field><AfterSigned signed={p.signed} off={!canDue} value={p.deadline} onChange={v => set('deadline', v)} /></div>}
            {lateDue && <p className="warn wide" role="alert">Thời hạn đang sớm hơn ngày ký.</p>}
            <LeadUnits value={p} off={!access.edit} onChange={setP} />
            {(hasPart(s, 'hotro') || first.helpers.length > 0) && <fieldset className="locked wide" disabled={!canHelp}><PeoplePicker label={roleName(s, 'helpers')} people={free(p.helpers)} value={p.helpers} onChange={v => set('helpers', v)} /></fieldset>}
            {isOver(s, load) && <p className="warn wide" role="alert">Người này sẽ phụ trách {load} dự án, vượt mức {s.max}.</p>}
            {(hasPart(s, 'cho') || first.waiting) && <><Field label="Đang chờ"><select disabled={!canInfo} value={p.waiting} onChange={e => { const waiting = e.target.value as Project['waiting']; setP({ ...p, waiting, waitingSince: waiting ? p.waitingSince || L.today() : '' }); }}>
              <option value="">Không chờ ai</option>{waitsOf(s).filter(w => !w.off || w.key === p.waiting).map(w => <option key={w.key} value={w.key}>{w.name}</option>)}{p.waiting && !waitsOf(s).some(w => w.key === p.waiting) && <option value={p.waiting}>{waitName(s, p.waiting)}</option>}
            </select></Field>
            {p.waiting ? <Field label="Chờ từ ngày">{date('waitingSince')}</Field> : <span className="gap" />}</>}
            {fields.length > 0 && <h3 className="wide">Thông tin thêm</h3>}
            {fields.map(f => <OwnInput key={f.key} field={f} off={!canInfo} value={p.extra[f.key] ?? ''} onChange={v => {
              const { [f.key]: _, ...rest } = p.extra;
              set('extra', v ? { ...rest, [f.key]: v } : rest);
            }} />)}
            <Field label="Ghi chú" wide><textarea rows={3} maxLength={20000} disabled={!canInfo} value={p.note} onChange={e => set('note', e.target.value)} /></Field>
            {access.edit && initial.id && <details className="wide danger-zone"><summary>Xoá dự án</summary><div className="danger-body">
              <p className="hint">Xoá hẳn dự án này{work > 0 && ` cùng ${work} lượt lịch`}. Gõ đúng tên dự án “{initial.company}” để xác nhận.</p>
              <Field label="Tên dự án"><input value={typedName} autoComplete="off" spellCheck={false} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} onChange={e => setTypedName(e.target.value)} /></Field>
              <div><button type="button" className="solid danger" disabled={tidy(typedName) !== tidy(initial.company)} onClick={remove}>Xoá dự án</button></div>
            </div></details>}
          </div>
          <div {...panel('moc')}>
            <div className="wide product-list">{steps()}</div>
            {lateProduct && <p className="warn wide" role="alert">Thời hạn của sản phẩm đang sớm hơn ngày ký.</p>}
            {((canDate && hasPart(s, 'sanpham')) || first.products.length > 0) && <><h3 className="wide">Sản phẩm bàn giao</h3>
            <div className="wide product-list">
              {p.products.map(x => (
                <section key={x.id} className="product" aria-label={x.name || 'Sản phẩm mới'}>
                  <div className="product-head">
                    <Field label="Tên sản phẩm"><input required {...NOT_BLANK} value={x.name} disabled={!canDate} onChange={e => setProduct(x.id, { name: e.target.value })} /></Field>
                    <Field label="Thời hạn"><DateInput value={x.deadline} max={lastDue} disabled={!canDue} onChange={deadline => setProduct(x.id, { deadline })} /></Field>
                    <AfterSigned signed={p.signed} off={!canDue} value={x.deadline} onChange={deadline => setProduct(x.id, { deadline })} />
                    {canDate && droppable(x) && access.may(initial, L.removeProduct(p, x.id)) && <button type="button" className="danger" onClick={() => setP(L.removeProduct(p, x.id))}>Xoá</button>}
                  </div>
                  <details open={p.products.length <= 3 || !x.name}><summary>Các mốc</summary><div className="product-list">{steps(x.id)}</div></details>
                  {canDate && x.deadline && <div><button type="button" onClick={() => setP(L.repeatProduct(p, x.id, newId('s')))}>Thêm bản năm sau</button></div>}
                </section>
              ))}
              {canDate && access.may(initial, L.addProduct(p, () => '', s.steps)) && <div><button type="button" onClick={() => setP(old => { const next = L.addProduct(old, () => newId('s'), s.steps.filter(x => !x.off)); return { ...next, milestones: next.milestones.map(m => openStep(m, s)) }; })}>Thêm sản phẩm</button></div>}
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
            <fieldset className="locked wide product-list" disabled={!canInfo}><DataList value={p.data} onChange={v => set('data', v)} /></fieldset></>}
          </div>}
          {CLOUD && access.edit && <div {...panel('xem')}>
              <label className="check wide"><input type="checkbox" checked={!!p.shared} onChange={e => set('shared', e.target.checked)} />Mọi nhân viên đều xem được</label>
              {!p.shared && <>
                <PeoplePicker label="Thêm người xem" people={free(p.viewers).filter(x => !p.helpers.includes(x.id))} value={p.viewers} onChange={v => set('viewers', v)} />
                <div className="field"><span id="nhom">Thêm cả nhóm</span><div className="group-row">
                  <select aria-labelledby="nhom" value="" onChange={e => {
                    const g = db.groups.find(x => x.id === e.target.value);
                    if (!g) return;
                    const sees = (id: string) => p.viewers.includes(id) || p.helpers.includes(id) || leadsOf(p).includes(id);
                    setAdded(g.members.every(sees) ? g.members.length ? `Mọi người trong nhóm ${g.name} đã xem được.` : `Nhóm ${g.name} chưa có ai.` : '');
                    set('viewers', [...new Set([...p.viewers, ...g.members])]);
                  }}><option value="">Chọn nhóm</option>{db.groups.map(g => <option key={g.id} value={g.id}>{g.name} ({g.members.length})</option>)}</select>
                  <button type="button" onClick={() => setGroups(true)}>Sửa nhóm</button>
                </div>{added && <p role="status">{added}</p>}</div>
              </>}
              <h3 className="wide">Quyền sửa</h3>
              <label className="check wide"><input type="checkbox" checked={own} onChange={e => set('rights', e.target.checked ? Object.fromEntries(holders.map(k => [k, canOf(s, null, k)])) : {})} />Quyền riêng cho dự án này</label>
              <div className="wide"><Rights rows={holders.map(key => ({ key, name: roleName(s, key), can: canOf(s, p, key) }))} off={!own} onChange={(key, can) => set('rights', { ...p.rights, [key]: can })} /></div>
          </div>}
          <footer><Clash on={clash} gone={!!p.id && !db.projects.some(x => x.id === p.id)} /><button className="primary">Lưu</button></footer>
        </form>
      </Modal>
      {adding !== null && <CustomerForm initial={{ id: '', name: adding, short: '', projects: [] }} onSaved={choose} onClose={() => setAdding(null)} />}
      {past && client && <ClientDialog client={client} onClose={() => setPast(false)} />}
      {groups && <GroupsForm picked={p.viewers} onClose={() => setGroups(false)} />}
    </>
  );
}
