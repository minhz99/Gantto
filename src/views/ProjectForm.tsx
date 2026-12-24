import { useState, type FormEvent } from 'react';
import { CLOUD } from '../backend';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import type { Milestone, Product, Project, Status } from '../types';
import { Field, Modal } from '../ui';
import { GroupsForm } from './GroupsForm';
import { PeoplePicker } from './PeoplePicker';
import { DataList } from './DataList';
import { SpanCalc } from './SpanCalc';
import { cleanStep, openStep, StepDates } from './StepForm';

const STATUSES = Object.entries(L.STATUS) as [Status, string][];

const count = (v: string) => Math.max(0, Math.trunc(Number(v)) || 0);

export function ProjectForm({ initial, onClose }: { initial: Project; onClose: () => void }) {
  const { db } = useStore();
  const access = useAccess();
  const can = access.edit || (!!initial.id && access.own(initial));
  const [p, setP] = useState(() => ({ ...initial, milestones: initial.milestones.map(openStep) }));
  const [groups, setGroups] = useState(false);
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP(old => ({ ...old, [k]: v }));
  const setStep = (old: Milestone, v: Milestone) => set('milestones', p.milestones.map(m => (m === old ? v : m)));
  const setProduct = (id: string, v: Partial<Product>) => set('products', p.products.map(x => (x.id === id ? { ...x, ...v } : x)));
  const many = p.products.length > 0;
  const text = (k: 'company' | 'industry' | 'address' | 'contact' | 'phone' | 'auditBy') =>
    <input value={p[k].replace(/\n+/g, ', ')} required={k === 'company'} type={k === 'phone' ? 'tel' : 'text'} onChange={e => set(k, e.target.value)} />;
  const date = (k: 'signed' | 'deadline' | 'waitingSince') =>
    <input type="date" value={p[k]} onChange={e => set(k, e.target.value)} />;
  const who = (k: 'tech' | 'sales', dept: 'KT' | 'KD') => (
    <select disabled={!access.edit} value={p[k]} onChange={e => set(k, e.target.value)}>
      <option value="">Chưa phân công</option>
      {db.people.filter(x => x.dept === dept && (x.active || x.id === p[k])).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
  const load = p.tech ? db.projects.filter(x => x.id !== p.id && L.isWorking(x) && x.tech === p.tech).length + (L.isWorking(p) ? 1 : 0) : 0;
  const lateSign = p.signed && p.deadline && p.deadline < p.signed || p.products.some(x => x.deadline && x.deadline < p.signed);
  const badYear = !/^(\d{4})?$/.test(p.auditYear);
  const free = (chosen: string[]) => db.people.filter(x => (x.active || chosen.includes(x.id)) && x.id !== p.tech && x.id !== p.sales);
  const days = db.people
    .map(x => ({ name: x.name, n: new Set(db.assignments.filter(a => a.project === p.id && a.person === x.id).map(a => a.date)).size }))
    .filter(x => p.id && x.n);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const next = { ...p, company: p.company.trim(), milestones: p.milestones.map(cleanStep), helpers: p.helpers.filter(x => x !== p.tech && x !== p.sales) };
    if (!next.company || next.products.some(x => !x.name.trim()) || lateSign || badYear || p.milestones.some(L.badRange)) return;
    update(d => ({
      ...d,
      projects: next.id ? d.projects.map(x => (x.id === next.id ? next : x)) : [...d.projects, { ...next, id: newId('p') }],
    }));
    onClose();
  };
  const remove = () => {
    update(d => ({ ...d, projects: d.projects.filter(x => x.id !== p.id), assignments: d.assignments.filter(a => a.project !== p.id) }));
    onClose();
  };
  /** Các mốc chung của dự án, hoặc mốc riêng của một sản phẩm. */
  const steps = (product = '') => {
    const list = p.milestones.filter(m => (m.product ?? '') === product);
    const missing = L.STANDARD.filter(s => (product ? s.each : !many || !s.each) && !list.some(m => L.kindOf(m) === s.kind));
    const add = (kind: string) => {
      const extra = kind === 'tatca' ? missing.map(s => L.newStep(s, product)) : missing.filter(s => s.kind === kind).map(s => L.newStep(s, product));
      set('milestones', kind === 'khac' ? [...p.milestones, { key: newId('m'), name: '', ...(product ? { product } : {}), plan: '', done: '' }]
        : extra.map(openStep).reduce(L.insertStep, p.milestones));
    };
    return (
      <>
        <ul className="steps">
          {list.length > 0 && <li className="head" aria-hidden="true"><span>Tên mốc</span><span>Kiểu</span><span>Từ ngày</span><span>Dự kiến</span><span>Ngày xong</span></li>}
          {list.map(m => (
            <li key={m.key}>
              <Field label="Tên mốc"><input required value={m.name} onChange={e => setStep(m, { ...m, name: e.target.value })} /></Field>
              <StepDates value={m} onChange={v => setStep(m, v)} />
              <button type="button" className="danger" aria-label={`Xoá mốc ${m.name}`} title="Xoá mốc" onClick={() => set('milestones', p.milestones.filter(x => x !== m))}>✕</button>
            </li>
          ))}
        </ul>
        {can && <select className="add-step" aria-label="Thêm mốc" value="" onChange={e => add(e.target.value)}>
          <option value="">Thêm mốc</option>
          {missing.length > 1 && <option value="tatca">Tất cả mốc còn thiếu</option>}
          {missing.map(s => <option key={s.kind} value={s.kind}>{s.name}</option>)}
          <option value="khac">Mốc khác</option>
        </select>}
      </>
    );
  };
  return (
    <>
      <Modal title={!can ? 'Thông tin dự án' : p.id ? 'Sửa dự án' : 'Thêm dự án'} onClose={onClose}>
        <form onSubmit={save}>
          <fieldset className="locked" disabled={!can}><div className="body grid">
            <Field label="Công ty" wide>{text('company')}</Field>
            <Field label="Loại dự án"><select value={p.type} onChange={e => set('type', e.target.value)}>{L.TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Giai đoạn"><select value={p.status} onChange={e => set('status', e.target.value as Status)}>{STATUSES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Kỹ thuật phụ trách">{who('tech', 'KT')}</Field>
            <Field label="Kinh doanh phụ trách">{who('sales', 'KD')}</Field>
            <div className="wide"><PeoplePicker label="Người hỗ trợ" disabled={!access.edit} people={free(p.helpers)} value={p.helpers} onChange={v => set('helpers', v)} /></div>
            {load > L.LIMIT && <p className="warn wide">Người này sẽ phụ trách {load} dự án, vượt mức {L.LIMIT}.</p>}
            <h3 className="wide">Các mốc</h3>
            <Field label="Ngày ký">{date('signed')}</Field>
            {!many && <Field label="Thời hạn">{date('deadline')}</Field>}
            {lateSign && <p className="warn wide">Thời hạn đang sớm hơn ngày ký.</p>}
            <div className="wide product-list">{steps()}</div>
            <h3 className="wide">Sản phẩm bàn giao</h3>
            <div className="wide product-list">
              {p.products.map(x => (
                <section key={x.id} className="product" aria-label={x.name || 'Sản phẩm mới'}>
                  <div className="product-head">
                    <Field label="Tên sản phẩm"><input required list="san-pham" value={x.name} onChange={e => setProduct(x.id, { name: e.target.value })} /></Field>
                    <Field label="Thời hạn"><input type="date" value={x.deadline} onChange={e => setProduct(x.id, { deadline: e.target.value })} /></Field>
                    <Field label="Số quyển cần in"><input type="number" min={0} step={1} value={x.copies || ''} onChange={e => setProduct(x.id, { copies: count(e.target.value) })} /></Field>
                    <button type="button" className="danger" onClick={() => setP(L.removeProduct(p, x.id))}>Xoá</button>
                  </div>
                  <details open={p.products.length <= 3 || !x.name}><summary>Các mốc</summary>{steps(x.id)}</details>
                  {can && x.deadline && <div><button type="button" onClick={() => setP(L.repeatProduct(p, x.id, newId('s')))}>Thêm bản năm sau</button></div>}
                </section>
              ))}
              <datalist id="san-pham">{L.TYPES.filter(t => t !== 'Khác').map(t => <option key={t} value={t} />)}</datalist>
              {can && <div><button type="button" onClick={() => setP(old => { const next = L.addProduct(old, () => newId('s')); return { ...next, milestones: next.milestones.map(openStep) }; })}>Thêm sản phẩm</button></div>}
            </div>
            {can && <SpanCalc project={p} onChange={setP} />}
            <Field label="Đang chờ"><select value={p.waiting} onChange={e => { const waiting = e.target.value as Project['waiting']; setP({ ...p, waiting, waitingSince: waiting ? p.waitingSince || L.today() : '' }); }}>
              <option value="">Không chờ ai</option>{Object.entries(L.WAITING).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></Field>
            {p.waiting ? <Field label="Chờ từ ngày">{date('waitingSince')}</Field> : <span className="gap" />}
            <h3 className="wide">Số liệu cần xin{p.data.length > 0 && ` (có ${p.data.filter(x => x.state === 'co').length}/${p.data.filter(x => x.state !== 'khong').length})`}</h3>
            <div className="wide product-list"><DataList value={p.data} can={can} onChange={v => set('data', v)} /></div>
            {CLOUD && <>
              <h3 className="wide">Ai được xem</h3>
              <Field label="Quyền xem" wide><select disabled={!access.edit} value={p.shared ? 'all' : 'some'} onChange={e => set('shared', e.target.value === 'all')}>
                <option value="some">Tùy chỉnh: chỉ người liên quan và người được chọn</option>
                <option value="all">Công khai: mọi nhân viên</option>
              </select></Field>
              {!p.shared && <>
                <PeoplePicker label="Người được chọn xem" disabled={!access.edit} people={free(p.viewers).filter(x => !p.helpers.includes(x.id))} value={p.viewers} onChange={v => set('viewers', v)} />
                {access.edit && <div className="field"><span id="nhom">Nhóm</span><div className="group-row">
                  <select aria-labelledby="nhom" value="" onChange={e => {
                    const g = db.groups.find(x => x.id === e.target.value);
                    if (g) set('viewers', [...new Set([...p.viewers, ...g.members])]);
                  }}><option value="">Thêm cả nhóm</option>{db.groups.map(g => <option key={g.id} value={g.id}>{g.name} ({g.members.length})</option>)}</select>
                  <button type="button" onClick={() => setGroups(true)}>Sửa nhóm</button>
                </div></div>}
              </>}
            </>}
            <h3 className="wide">Khách hàng</h3>
            <Field label="Ngành nghề">{text('industry')}</Field>
            {!many && <Field label="Số quyển báo cáo cần in"><input type="number" min={0} step={1} value={p.copies || ''} onChange={e => set('copies', count(e.target.value))} /></Field>}
            <Field label="Địa chỉ" wide>{text('address')}</Field>
            <Field label="Người liên hệ">{text('contact')}</Field>
            <Field label="Số điện thoại">{text('phone')}</Field>
            <Field label="KTNL/KKKNK gần nhất" wide><select value={p.firstAudit ? 'first' : 'again'} onChange={e => setP({ ...p, firstAudit: e.target.value === 'first', ...(e.target.value === 'first' ? { auditYear: '', auditBy: '' } : {}) })}>
              <option value="again">Đã từng làm</option><option value="first">Làm lần đầu</option>
            </select></Field>
            {!p.firstAudit && <>
              <Field label="Năm làm gần nhất"><input inputMode="numeric" maxLength={4} value={p.auditYear} onChange={e => set('auditYear', e.target.value.trim())} /></Field>
              <Field label="Công ty đã làm">{text('auditBy')}</Field>
              {badYear && <p className="warn wide">Năm phải có bốn chữ số.</p>}
            </>}
            <Field label="Ghi chú" wide><textarea rows={3} value={p.note} onChange={e => set('note', e.target.value)} /></Field>
            {days.length > 0 && <p className="wide hint">Số ngày trong lịch: {days.map(x => `${x.name} ${x.n}`).join(', ')}</p>}
          </div></fieldset>
          {can && <footer>
            {p.id && access.edit && <button type="button" className="danger" onClick={remove}>Xoá dự án và lịch của dự án</button>}
            <button className="primary">Lưu</button>
          </footer>}
        </form>
      </Modal>
      {groups && <GroupsForm picked={p.viewers} onClose={() => setGroups(false)} />}
    </>
  );
}
