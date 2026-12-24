import { useState, type FormEvent } from 'react';
import * as L from '../logic';
import { newId, update, useStore } from '../store';
import type { Project, Status } from '../types';
import { dmy, Field, Modal } from '../ui';

const STATUSES = Object.entries(L.STATUS) as [Status, string][];
const blank = (): Project => ({
  id: '', code: '', company: '', type: L.TYPES[0], status: 'chuanbi', tech: '', sales: '', signed: L.today(), deadline: '',
  fileDate: '', reportDate: '', printDate: '', industry: '', toe: 0, address: '', contact: '', proposed: '', applied: '', note: '',
});

export function Projects() {
  const { db } = useStore();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'' | 'open' | Status>('open');
  const [person, setPerson] = useState('');
  const [edit, setEdit] = useState<Project | null>(null);
  const now = L.today();
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? '';
  const words = q.trim().toLowerCase();
  const rows = db.projects
    .filter(p => (status === '' || (status === 'open' ? L.isOpen(p) : p.status === status))
      && (!person || p.tech === person || p.sales === person)
      && (!words || `${p.company} ${p.code} ${p.industry}`.toLowerCase().includes(words)))
    .sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9'));
  return (
    <>
      <div className="tools">
        <input type="search" aria-label="Tìm dự án" placeholder="Tìm công ty, số hợp đồng, ngành" value={q} onChange={e => setQ(e.target.value)} />
        <select aria-label="Tình trạng" value={status} onChange={e => setStatus(e.target.value as typeof status)}>
          <option value="open">Chưa kết thúc</option>
          <option value="">Tất cả tình trạng</option>
          {STATUSES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Người phụ trách" value={person} onChange={e => setPerson(e.target.value)}>
          <option value="">Mọi người phụ trách</option>
          {db.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button type="button" className="primary" onClick={() => setEdit(blank())}>Thêm dự án</button>
      </div>
      <p className="hint">{rows.length} dự án, xếp theo thời hạn. Bấm tên để xem và sửa.</p>
      <div className="scroll">
        <table>
          <thead><tr><th>Công ty</th><th>Loại</th><th>Tình trạng</th><th>Kỹ thuật</th><th>Kinh doanh</th><th>Ký ngày</th><th>Thời hạn</th></tr></thead>
          <tbody>
            {rows.map(p => {
              const s = L.deadlineState(p, now);
              return (
                <tr key={p.id}>
                  <td className="name"><button type="button" className="link" onClick={() => setEdit(p)}>{p.company}</button><small>{p.code}</small></td>
                  <td>{p.type}</td>
                  <td><span className={'tag s-' + p.status}>{L.STATUS[p.status]}</span></td>
                  <td>{name(p.tech)}</td><td>{name(p.sales)}</td>
                  <td>{dmy(p.signed)}</td>
                  <td>{dmy(p.deadline)}{s && <small className={s === 'qua' ? 'red' : ''}>{s === 'qua' ? 'Quá hạn' : 'Sắp đến hạn'}</small>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>Không có dự án nào khớp bộ lọc.</p>}
      {edit && <ProjectForm key={edit.id} initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

export function ProjectForm({ initial, onClose }: { initial: Project; onClose: () => void }) {
  const { db } = useStore();
  const [p, setP] = useState(initial);
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP(old => ({ ...old, [k]: v }));
  const text = (k: 'code' | 'company' | 'industry' | 'address') =>
    <input value={p[k]} required={k === 'company'} onChange={e => set(k, e.target.value)} />;
  const date = (k: 'signed' | 'deadline' | 'fileDate' | 'reportDate' | 'printDate') =>
    <input type="date" value={p[k]} onChange={e => set(k, e.target.value)} />;
  const area = (k: 'contact' | 'proposed' | 'applied' | 'note') =>
    <textarea rows={2} value={p[k]} onChange={e => set(k, e.target.value)} />;
  const who = (k: 'tech' | 'sales', dept: 'KT' | 'KD') => (
    <select value={p[k]} onChange={e => set(k, e.target.value)}>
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
    <Modal title={p.id ? 'Sửa dự án' : 'Thêm dự án'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body grid">
          <Field label="Công ty" wide>{text('company')}</Field>
          <Field label="Số hợp đồng">{text('code')}</Field>
          <Field label="Loại dự án"><select value={p.type} onChange={e => set('type', e.target.value)}>{L.TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Tình trạng"><select value={p.status} onChange={e => set('status', e.target.value as Status)}>{STATUSES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Kỹ thuật phụ trách">{who('tech', 'KT')}</Field>
          <Field label="Kinh doanh phụ trách">{who('sales', 'KD')}</Field>
          <Field label="Ngày ký">{date('signed')}</Field>
          <Field label="Thời hạn">{date('deadline')}</Field>
          {load > L.LIMIT && <p className="warn wide">Người này sẽ phụ trách {load} dự án, vượt mức {L.LIMIT}. Vẫn lưu được, nhưng nên san bớt.</p>}
          {lateSign && <p className="warn wide">Thời hạn đang sớm hơn ngày ký.</p>}
          <h3 className="wide">Bàn giao</h3>
          <Field label="File mềm">{date('fileDate')}</Field>
          <Field label="Báo cáo">{date('reportDate')}</Field>
          <Field label="In file cứng">{date('printDate')}</Field>
          <h3 className="wide">Khách hàng</h3>
          <Field label="Ngành nghề">{text('industry')}</Field>
          <Field label="TOE"><input type="number" min={0} value={p.toe || ''} onChange={e => set('toe', Number(e.target.value))} /></Field>
          <Field label="Địa chỉ" wide>{text('address')}</Field>
          <Field label="Liên hệ" wide>{area('contact')}</Field>
          <Field label="Giải pháp đề xuất" wide>{area('proposed')}</Field>
          <Field label="Giải pháp đã áp dụng" wide>{area('applied')}</Field>
          <Field label="Ghi chú" wide>{area('note')}</Field>
          {days.length > 0 && <p className="wide hint">Số ngày trong lịch: {days.map(x => `${x.name} ${x.n}`).join(', ')}.</p>}
        </div>
        <footer>
          {p.id && <button type="button" className="danger" onClick={remove}>Xoá dự án và lịch của dự án</button>}
          <button className="primary">Lưu</button>
        </footer>
      </form>
    </Modal>
  );
}
