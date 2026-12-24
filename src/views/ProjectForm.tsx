import { useState, type FormEvent } from 'react';
import { CLOUD } from '../backend';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import type { Milestone, Project, Status } from '../types';
import { Field, Modal } from '../ui';

const STATUSES = Object.entries(L.STATUS) as [Status, string][];
const BUILT_IN = L.defaultMilestones().map(m => m.key);
export const blankProject = (): Project => ({
  id: '', code: '', company: '', type: L.TYPES[0], status: 'auto', tech: '', sales: '', signed: L.today(), deadline: '',
  milestones: L.defaultMilestones(), industry: '', toe: 0, address: '', contact: '', proposed: '', applied: '', note: '', shared: false, viewers: [],
});

export function ProjectForm({ initial, onClose }: { initial: Project; onClose: () => void }) {
  const { db } = useStore();
  const access = useAccess();
  const can = access.edit || (!!initial.id && access.own(initial));
  const [p, setP] = useState(initial);
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP(old => ({ ...old, [k]: v }));
  const setStep = (i: number, v: Partial<Milestone>) => set('milestones', p.milestones.map((m, j) => (j === i ? { ...m, ...v } : m)));
  const text = (k: 'code' | 'company' | 'industry' | 'address') =>
    <input value={p[k]} required={k === 'company'} onChange={e => set(k, e.target.value)} />;
  const date = (k: 'signed' | 'deadline') =>
    <input type="date" value={p[k]} onChange={e => set(k, e.target.value)} />;
  const area = (k: 'contact' | 'proposed' | 'applied' | 'note') =>
    <textarea rows={2} value={p[k]} onChange={e => set(k, e.target.value)} />;
  const who = (k: 'tech' | 'sales', dept: 'KT' | 'KD') => (
    <select disabled={!access.edit} value={p[k]} onChange={e => set(k, e.target.value)}>
      <option value="">Chưa phân công</option>
      {db.people.filter(x => x.dept === dept && (x.active || x.id === p[k])).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
  const load = p.tech ? db.projects.filter(x => x.id !== p.id && L.isOpen(x) && x.tech === p.tech).length + (L.isOpen(p) ? 1 : 0) : 0;
  const lateSign = p.signed && p.deadline && p.deadline < p.signed;
  const days = db.people
    .map(x => ({ name: x.name, n: new Set(db.assignments.filter(a => a.project === p.id && a.person === x.id).map(a => a.date)).size }))
    .filter(x => p.id && x.n);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const next = { ...p, company: p.company.trim() };
    if (!next.company || lateSign) return;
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
  return (
    <Modal title={!can ? 'Thông tin dự án' : p.id ? 'Sửa dự án' : 'Thêm dự án'} onClose={onClose}>
      <form onSubmit={save}>
        <fieldset className="locked" disabled={!can}><div className="body grid">
          <Field label="Công ty" wide>{text('company')}</Field>
          <Field label="Số hợp đồng">{text('code')}</Field>
          <Field label="Loại dự án"><select value={p.type} onChange={e => set('type', e.target.value)}>{L.TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Giai đoạn"><select value={p.status} onChange={e => set('status', e.target.value as Status)}>{STATUSES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Kỹ thuật phụ trách">{who('tech', 'KT')}</Field>
          <Field label="Kinh doanh phụ trách">{who('sales', 'KD')}</Field>
          <Field label="Ngày ký">{date('signed')}</Field>
          <Field label="Thời hạn">{date('deadline')}</Field>
          {load > L.LIMIT && <p className="warn wide">Người này sẽ phụ trách {load} dự án, vượt mức {L.LIMIT}. Vẫn lưu được, nhưng nên san bớt.</p>}
          {lateSign && <p className="warn wide">Thời hạn đang sớm hơn ngày ký.</p>}
          <h3 className="wide">Các mốc</h3>
          <ul className="wide ms">
            {p.milestones.map((m, i) => (
              <li key={m.key}>
                <Field label="Tên mốc"><input required value={m.name} onChange={e => setStep(i, { name: e.target.value })} /></Field>
                <Field label="Dự kiến"><input type="date" value={m.plan} onChange={e => setStep(i, { plan: e.target.value })} /></Field>
                <Field label="Ngày xong"><input type="date" value={m.done} onChange={e => setStep(i, { done: e.target.value })} /></Field>
                {!BUILT_IN.includes(m.key) && <button type="button" className="danger" onClick={() => set('milestones', p.milestones.filter(x => x !== m))}>Xoá</button>}
              </li>
            ))}
          </ul>
          <div className="wide"><button type="button" onClick={() => set('milestones', [...p.milestones, { key: newId('m'), name: '', plan: '', done: '' }])}>Thêm mốc</button></div>
          <p className="wide hint">Ngày khảo sát để trống thì lấy theo lịch điều phối.</p>
          {CLOUD && <>
            <h3 className="wide">Ai được xem</h3>
            <Field label="Quyền xem" wide><select disabled={!access.edit} value={p.shared ? 'all' : 'some'} onChange={e => set('shared', e.target.value === 'all')}>
              <option value="some">Tùy chỉnh: chỉ người liên quan và người được chọn</option>
              <option value="all">Công khai: mọi nhân viên</option>
            </select></Field>
            {!p.shared && <div className="wide checks" role="group" aria-label="Người được chọn xem">
              {db.people.filter(x => (x.active || p.viewers.includes(x.id)) && x.id !== p.tech && x.id !== p.sales).map(x => (
                <label key={x.id} className="check"><input type="checkbox" disabled={!access.edit} checked={p.viewers.includes(x.id)}
                  onChange={e => set('viewers', e.target.checked ? [...p.viewers, x.id] : p.viewers.filter(v => v !== x.id))} />{x.name}</label>
              ))}
            </div>}
            <p className="wide hint">Người phụ trách, người có tên trong lịch, điều phối và quản trị luôn xem được. Quyền này chỉ để xem, không cho sửa.</p>
          </>}
          <h3 className="wide">Khách hàng</h3>
          <Field label="Ngành nghề">{text('industry')}</Field>
          <Field label="TOE"><input type="number" min={0} value={p.toe || ''} onChange={e => set('toe', Number(e.target.value))} /></Field>
          <Field label="Địa chỉ" wide>{text('address')}</Field>
          <Field label="Liên hệ" wide>{area('contact')}</Field>
          <Field label="Giải pháp đề xuất" wide>{area('proposed')}</Field>
          <Field label="Giải pháp đã áp dụng" wide>{area('applied')}</Field>
          <Field label="Ghi chú" wide>{area('note')}</Field>
          {days.length > 0 && <p className="wide hint">Số ngày trong lịch: {days.map(x => `${x.name} ${x.n}`).join(', ')}.</p>}
        </div></fieldset>
        {can && <footer>
          {p.id && access.edit && <button type="button" className="danger" onClick={remove}>Xoá dự án và lịch của dự án</button>}
          <button className="primary">Lưu</button>
        </footer>}
      </form>
    </Modal>
  );
}
