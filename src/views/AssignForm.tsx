import { useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { labelOf } from '../customers';
import * as L from '../logic';
import { newId, update, useAccess, useStore } from '../store';
import { dayJobs, holidaysOf, settingsOf, skipped, workName } from '../settings';
import { blankTrip, visitsOf } from '../trips';
import type { Assignment } from '../types';
import { openTrip, tripFor } from './TripForm';
import { DateInput, DeleteButton, dm, dropRow, Field, Modal, wd } from '../ui';

/** Một người và một ngày thì mở lịch của người đó, còn lại là phân công nhóm. */
export interface Draft { people: string[]; from: string; to: string; project?: string }

export function AssignForm({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const { db, others } = useStore();
  const access = useAccess();
  /** Người đã nghỉ việc thì chỉ xem và xoá việc cũ, không nhận thêm. */
  const works = (id: string) => !!db.people.find(p => p.id === id)?.active;
  const [chosenPeople, setPeople] = useState(draft.people), people = chosenPeople.filter(works); // người đã tick có thể vừa nghỉ việc hoặc bị xoá ở nơi khác
  const [from, setFrom] = useState(draft.from);
  const [to, setTo] = useState(draft.to);
  const s = settingsOf(db), jobs = dayJobs(s);
  const [picked, setPicked] = useState(() => (jobs.find(j => j.id === 'hientruong') ?? jobs[0])?.id ?? '');
  const job = jobs.find(j => j.id === picked) ?? jobs[0];
  const [chosen, setProject] = useState(draft.project ?? ''), project = db.projects.some(p => p.id === chosen) ? chosen : ''; // dự án có thể vừa bị xoá ở nơi khác
  const [rest, setRest] = useState(false);
  /** Đã bấm Phân công mà còn thiếu. */
  const [asked, setAsked] = useState(false);
  const which = useRef<HTMLSelectElement>(null), off = useRef<HTMLInputElement>(null), crew = useRef<HTMLFieldSetElement>(null);
  const single = draft.people.length === 1 && draft.from === draft.to ? db.people.find(p => p.id === draft.people[0]) : undefined;
  const existing = single ? db.assignments.filter(a => a.person === single.id && a.date === draft.from) : [];
  const visits = single ? visitsOf(db, others).filter(v => v.source !== 'days' && v.from && v.from <= draft.from && v.to >= draft.from) : [];
  const trips = visits.filter(v => v.source === 'trip' && v.people.some(c => c.person === single?.id));
  const surveys = single ? L.surveyWork([...db.projects, ...others], [...db.assignments, ...L.tripWork(visits.filter(v => v.source === 'trip'), s)], db.trips, draft.from, draft.from, s).filter(a => a.person === single.id) : [];
  /** Mở từ một dự án: ngày đó dự án có ai, làm việc gì. Mỗi việc một dòng. */
  const site = !single && draft.project && draft.from === draft.to ? [...db.projects, ...others].find(p => p.id === draft.project) : undefined;
  const assigned = site ? L.withTrips(db).assignments : [];
  const onSite = site ? L.groupBy([...assigned, ...L.surveyWork([site], assigned, db.trips, draft.from, draft.from, s)].filter(a => a.project === site.id && a.date === draft.from), a => workName(s, a)) : new Map<string, Assignment[]>();
  const adds = access.edit && (!draft.people.length || draft.people.some(works));
  const linkable = !!job?.project, needs = !!job?.need;
  const span = from && to ? L.diffDays(from, to) : -1;
  // Chỉ có một ngày thì tôn trọng đúng ngày đã chọn, kể cả ngày nghỉ.
  const days = span < 0 || span > 92 ? [] : L.range(from, to).filter(d => span === 0 || rest || !skipped(s, d));
  const added = !job ? [] : days.flatMap(date => people.map((person): Assignment =>
    ({ id: `${person}-${date}`, person, date, kind: job.kind, work: job.work, project: linkable ? project : '' })))
    .filter(a => !db.assignments.some(b => L.sameWork(a, b)));
  const noProject = needs && !project, allOff = span >= 0 && span <= 92 && !days.length, nobody = !people.length;
  const ready = added.length > 0 && !noProject;
  const clashes = ready ? L.newConflicts(db, added) : [];
  const inDays = new Set(days);
  const placed = L.withTrips(db).assignments, taken = span < 0 || span > 92 ? placed : [...placed, ...L.surveyWork([...db.projects, ...others], placed, db.trips, from, to, s)];
  const busy = (id: string) => new Set([...taken.filter(a => a.person === id).map(a => a.date), ...[...L.restsOf(db, id)].flatMap(([d, r]) => (r.whole ? [d] : []))].filter(d => inDays.has(d))).size;
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready) {
      flushSync(() => setAsked(true));
      (noProject ? which.current : allOff ? off.current : nobody ? crew.current?.querySelector('input') : null)?.focus();
      // Màn hình thấp thì câu báo có thể đang khuất trên hoặc dưới khung cuộn.
      e.currentTarget.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    update(d => ({ ...d, assignments: [...d.assignments, ...added.map(a => ({ ...a, id: newId('a') }))] }));
    onClose();
  };
  const label = (a: Assignment) => [workName(s, a), [...db.projects, ...others].find(p => p.id === a.project)?.company].filter(Boolean).join(': ');
  return (
    <Modal guard dirty={from !== draft.from || to !== draft.to} title={single || (site && (onSite.size > 0 || !access.edit)) ? `${single?.name ?? site?.company}, ${wd(draft.from)} ${dm(draft.from)}` : 'Phân công nhóm'} onClose={onClose}>
      {existing.length + surveys.length + trips.length > 0 && <ul className="list body">{existing.map(a => (
        <li key={a.id}><b>{label(a)}</b>
          {access.edit && <DeleteButton label="Xoá" sure="Xoá việc này" onDelete={() => dropRow(() => update(d => ({ ...d, assignments: d.assignments.filter(x => x.id !== a.id) })))} />}</li>
      ))}{trips.map(v => <li key={v.id}><button type="button" className="link" onClick={() => { onClose(); openTrip(v); }}>{v.title}</button></li>)}
        {surveys.map(a => <li key={a.id}><b>{label(a)}</b><small>Theo mốc của dự án</small></li>)}</ul>}
      {onSite.size > 0 && <ul className="list body">{[...onSite].map(([name, list]) => (
        <li key={name}><b>{name}</b><small>{[...new Set(list.map(a => db.people.find(p => p.id === a.person)?.name))].filter(Boolean).join(', ')}</small></li>
      ))}</ul>}
      {!adds && !onSite.size && !existing.length && !surveys.length && !trips.length && <p className="body">Chưa có việc nào trong ngày này.</p>}
      {adds && <form onSubmit={save}>
        <div className="body grid">
          <Field label="Việc"><select data-first value={job?.id ?? ''} onChange={e => setPicked(e.target.value)}>{jobs.map(j => <option key={j.id} value={j.id}>{j.name}</option>)}</select></Field>
          {linkable && <Field label="Dự án"><select ref={which} aria-required={needs || undefined} aria-invalid={asked && noProject ? true : undefined} value={project} onChange={e => setProject(e.target.value)}>
            <option value="">{needs ? 'Chọn dự án' : 'Không thuộc dự án'}</option>
            {db.projects.filter(p => L.isOpen(p) || p.id === project).map(p => <option key={p.id} value={p.id}>{labelOf(db, p)}</option>)}
          </select></Field>}
          {asked && noProject && <p className="warn wide" role="alert">Chưa chọn dự án.</p>}
          <Field label="Từ ngày"><DateInput required value={from} onChange={d => { setFrom(d); if (to < d) setTo(d); }} /></Field>
          <Field label="Đến ngày"><DateInput required min={from} max={from && L.addDays(from, 92)} value={to} onChange={setTo} /></Field>
          <label className="check wide"><input ref={off} type="checkbox" checked={rest} onChange={e => setRest(e.target.checked)} />{s.rules.week || holidaysOf(s).length ? 'Tính cả ngày nghỉ' : 'Tính cả Chủ nhật'}</label>
          {asked && allOff && <p className="warn wide" role="alert">Các ngày đã chọn đều là ngày nghỉ.</p>}
          {asked && nobody && <p className="warn wide" role="alert">Chưa chọn người tham gia.</p>}
          <fieldset className="wide" ref={crew}><legend>Người tham gia</legend>
            {db.people.filter(p => p.active && (p.dept === 'KT' || draft.people.includes(p.id))).map(p => (
              <label key={p.id} className="check"><input type="checkbox" checked={people.includes(p.id)}
                onChange={e => setPeople(e.target.checked ? [...people, p.id] : people.filter(x => x !== p.id))} /><span>{p.name}{busy(p.id) > 0 && <small>{days.length > 1 ? `Có việc ${busy(p.id)}/${days.length} ngày` : 'Đã có việc'}</small>}</span></label>
            ))}
          </fieldset>
          {asked && !nobody && days.length > 0 && !added.length && <p className="warn wide" role="alert">Người đã chọn đều có sẵn việc này trong các ngày đó.</p>}
          {span > 92 && <p className="warn wide" role="alert">Mỗi lần chỉ xếp được tối đa 3 tháng.</p>}
          {clashes.length > 0 && <p className="warn wide" role="alert">Trùng lịch: {clashes.slice(0, 6).map(c =>
            `${db.people.find(p => p.id === c.person)?.short} ${dm(c.date)}`).join(', ')}{clashes.length > 6 && ` và ${clashes.length - 6} lượt khác`}</p>}
        </div>
        <footer>{from && <button type="button" onClick={() => { onClose(); openTrip({ ...tripFor(db, linkable ? project : '', blankTrip(from, people)), to: to >= from ? to : from }); }}>Thêm chuyến</button>}<button className="primary" disabled={!job}>{clashes.length ? 'Vẫn phân công' : 'Phân công'}{ready && ` ${added.length} lượt`}</button></footer>
      </form>}
    </Modal>
  );
}
