import { useState, type FormEvent } from 'react';
import * as L from '../logic';
import { newId, update, useStore } from '../store';
import type { Assignment, Kind } from '../types';
import { dm, Field, Modal, Stepper, wd } from '../ui';

const KINDS = Object.entries(L.KINDS) as [Kind, (typeof L.KINDS)[Kind]][];
interface Draft { people: string[]; from: string; to: string }

export function Schedule() {
  const { db } = useStore();
  const now = L.today();
  const [start, setStart] = useState(L.monday(now));
  const [weeks, setWeeks] = useState(2);
  const [draft, setDraft] = useState<Draft | null>(null);
  const days = L.range(start, L.addDays(start, weeks * 7 - 1));
  const last = days[days.length - 1];
  const people = db.people.filter(p => p.dept === 'KT'
    && (p.active || db.assignments.some(a => a.person === p.id && a.date >= start && a.date <= last)));
  const bad = new Set(L.conflicts(db).map(c => c.person + c.date));
  const cells = new Map<string, Assignment[]>();
  db.assignments.forEach(a => {
    if (a.date < start || a.date > last) return;
    cells.set(a.person + a.date, [...(cells.get(a.person + a.date) ?? []), a]);
  });
  const company = (id: string) => db.projects.find(p => p.id === id)?.company ?? '';
  const brief = (id: string) => company(id).replace(/^(Nhà máy|Công ty TNHH|Công ty CP|Công ty|Toà nhà|Bệnh viện|Khách sạn|Trung tâm)\s+/i, '');
  return (
    <>
      <div className="tools">
        <Stepper label={`${dm(start)} đến ${dm(last)}`} now="Tuần này"
          onPrev={() => setStart(L.addDays(start, -7))} onNext={() => setStart(L.addDays(start, 7))} onNow={() => setStart(L.monday(now))} />
        <select aria-label="Số tuần hiển thị" value={weeks} onChange={e => setWeeks(Number(e.target.value))}>
          <option value={1}>1 tuần</option><option value={2}>2 tuần</option><option value={4}>4 tuần</option>
        </select>
        <button type="button" className="primary" onClick={() => setDraft({ people: [], from: now, to: now })}>Phân công nhóm</button>
      </div>
      <p className="hint">Bấm vào một ô để xem, thêm hoặc xoá việc của người đó. Ô viền đỏ là trùng lịch.</p>
      <div className="scroll">
        <table className="plan">
          <thead><tr><th className="name">Kỹ thuật</th>{days.map(d => (
            <th key={d} className={(d === now ? 'now ' : '') + (L.weekday(d) === 0 ? 'sun' : '')}>{wd(d)}<small>{dm(d)}</small></th>
          ))}</tr></thead>
          <tbody>{people.map(p => (
            <tr key={p.id}>
              <th className="name" scope="row">{p.name}</th>
              {days.map(d => {
                const items = cells.get(p.id + d) ?? [];
                const isBad = bad.has(p.id + d);
                const said = items.map(a => `${L.KINDS[a.kind].label} ${company(a.project)}`).join(', ') || 'trống';
                return (
                  <td key={d} className={(L.weekday(d) === 0 ? 'sun ' : '') + (isBad ? 'clash' : '')}>
                    <button type="button" title={said} aria-label={`${p.name} ${dm(d)}: ${said}${isBad ? ', trùng lịch' : ''}`}
                      onClick={() => setDraft({ people: [p.id], from: d, to: d })}>
                      {items.map(a => <span key={a.id} className={'chip k-' + a.kind}><b>{L.KINDS[a.kind].short}</b>{brief(a.project)}</span>)}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {draft && <AssignForm draft={draft} onClose={() => setDraft(null)} />}
    </>
  );
}

function AssignForm({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const { db } = useStore();
  const [people, setPeople] = useState(draft.people);
  const [from, setFrom] = useState(draft.from);
  const [to, setTo] = useState(draft.to);
  const [kind, setKind] = useState<Kind>('hientruong');
  const [project, setProject] = useState('');
  const [sunday, setSunday] = useState(false);
  const single = draft.people.length === 1 ? db.people.find(p => p.id === draft.people[0]) : undefined;
  const existing = single ? db.assignments.filter(a => a.person === single.id && a.date === draft.from) : [];
  const needs = !!L.KINDS[kind].project;
  const span = from && to ? L.diffDays(from, to) : -1;
  // Chỉ có một ngày thì tôn trọng đúng ngày đã chọn, kể cả Chủ nhật.
  const days = span < 0 || span > 92 ? [] : L.range(from, to).filter(d => span === 0 || sunday || L.weekday(d) !== 0);
  const added = days.flatMap(date => people.map((person): Assignment =>
    ({ id: `${person}-${date}`, person, date, kind, project: needs ? project : '' })))
    .filter(a => !db.assignments.some(b => L.sameWork(a, b)));
  const clashes = L.newConflicts(db, added);
  const ready = added.length > 0 && (!needs || !!project);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    update(d => ({ ...d, assignments: [...d.assignments, ...added.map(a => ({ ...a, id: newId('a') }))] }));
    onClose();
  };
  const label = (a: Assignment) => [L.KINDS[a.kind].label, db.projects.find(p => p.id === a.project)?.company].filter(Boolean).join(': ');
  return (
    <Modal title={single ? `${single.name}, ${wd(draft.from)} ${dm(draft.from)}` : 'Phân công nhóm'} onClose={onClose}>
      {existing.length > 0 && <ul className="list body">{existing.map(a => (
        <li key={a.id}><b>{label(a)}</b>
          <button type="button" className="danger" onClick={() => update(d => ({ ...d, assignments: d.assignments.filter(x => x.id !== a.id) }))}>Xoá</button></li>
      ))}</ul>}
      <form onSubmit={save}>
        <div className="body grid">
          <Field label="Việc"><select value={kind} onChange={e => setKind(e.target.value as Kind)}>{KINDS.map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
          {needs && <Field label="Dự án"><select value={project} onChange={e => setProject(e.target.value)}>
            <option value="">Chọn dự án</option>
            {db.projects.filter(L.isOpen).map(p => <option key={p.id} value={p.id}>{p.company}</option>)}
          </select></Field>}
          <Field label="Từ ngày"><input type="date" required value={from} onChange={e => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} /></Field>
          <Field label="Đến ngày"><input type="date" required min={from} value={to} onChange={e => setTo(e.target.value)} /></Field>
          <label className="check wide"><input type="checkbox" checked={sunday} onChange={e => setSunday(e.target.checked)} />Tính cả Chủ nhật</label>
          <fieldset className="wide"><legend>Người tham gia</legend>
            {db.people.filter(p => p.dept === 'KT' && p.active).map(p => (
              <label key={p.id} className="check"><input type="checkbox" checked={people.includes(p.id)}
                onChange={e => setPeople(e.target.checked ? [...people, p.id] : people.filter(x => x !== p.id))} />{p.name}</label>
            ))}
          </fieldset>
          {span > 92 && <p className="warn wide">Mỗi lần chỉ xếp được tối đa 3 tháng.</p>}
          {clashes.length > 0 && <p className="warn wide">Trùng lịch: {clashes.slice(0, 6).map(c =>
            `${db.people.find(p => p.id === c.person)?.short} ${dm(c.date)}`).join(', ')}{clashes.length > 6 && ` và ${clashes.length - 6} lượt khác`}. Vẫn lưu được nếu bạn chắc chắn.</p>}
        </div>
        <footer><button className="primary" disabled={!ready}>{clashes.length ? 'Vẫn phân công' : 'Phân công'}{added.length > 0 && ` ${added.length} lượt`}</button></footer>
      </form>
    </Modal>
  );
}
