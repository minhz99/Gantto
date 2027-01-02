import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import '../trips.css';
import { labelOf } from '../customers';
import * as L from '../logic';
import { openDialog } from '../menu';
import { hueOf, settingsOf, stepLook, tripWorks, worksOf } from '../settings';
import { newId, update, useAccess, useStore } from '../store';
import { bind, busyWith, freeSteps, gearNames, gearText, placeOf, removeTrip, saveTrip, staysOn, visitsOf, workNames, type Visit } from '../trips';
import type { Db, Gear } from '../types';
import { blend } from '../changes';
import { Clash, DateInput, DeleteButton, dmy, dropRow, Field, Modal, unlessClash, useEnd } from '../ui';

export const openTrip = (v: Visit, also?: Partial<Visit>) => openDialog(close => <TripForm initial={v} also={also} onClose={close} />);
/** Chuyến gắn vào dự án này. Tên và nơi đến theo dự án, trừ khi người dùng đã tự gõ. */
export function tripFor(db: Db, project: string, v: Visit): Visit {
  const p = db.projects.find(x => x.id === project), old = db.projects.find(x => x.id === v.project);
  return { ...v, project, ...bind(freeSteps(db, project, v.id).some(x => x.key === 'khaosat' && x.open) ? 'khaosat' : ''),
    ...(!v.title.trim() || v.title === (old?.company ?? '') ? { title: p?.company ?? '' } : {}),
    ...(!v.place.trim() || v.place === placeOf(old?.address ?? '') ? { place: placeOf(p?.address ?? '') } : {}) };
}
export const whenOf = (v: Pick<Visit, 'from' | 'to' | 'month'>) => (!v.from ? `Trong tháng ${Number(v.month.slice(5))}/${v.month.slice(0, 4)}` : v.from === v.to ? dmy(v.from) : `${v.from.slice(0, 4) === v.to.slice(0, 4) ? dmy(v.from).slice(0, 5) : dmy(v.from)} – ${dmy(v.to)}`);

/** `also` là phần đổi sẵn khi mở, như khi kéo chuyến chưa có ngày sang nhóm chính thức. */
function TripForm({ initial, also, onClose }: { initial: Visit; also?: Partial<Visit>; onClose: () => void }) {
  const { db, others } = useStore();
  const access = useAccess();
  const s = settingsOf(db), now = L.today(), works = worksOf(s).filter(w => tripWorks(s).some(x => x.key === w.key) || initial.works.includes(w.key));
  const all = useMemo(() => visitsOf(db, others), [db, others]);
  const isNew = !initial.id, stays = useMemo(() => staysOn(db, others, initial), [db, others, initial]);
  const [v, setV] = useState<Visit>(() => (isNew && !initial.works.length ? { ...initial, works: [tripWorks(s)[0].key] } : { ...initial, ...also }));
  const [dirty, setDirty] = useState(!!also), [clash, setClash] = useState(false), [dated, setDated] = useState<Visit | null>(null);
  /** Đã bấm Lưu mà còn thiếu. */
  const [asked, setAsked] = useState(false), title = useRef<HTMLInputElement>(null);
  const push = useEnd(v.to);
  /** Người chỉ xem thì thấy bản mới nhất. Chuyến vừa bị xoá thì vẫn hiện bản thấy lần cuối. */
  const found = all.find(x => x.id === initial.id), last = useRef(initial), seen = found ?? last.current;
  useEffect(() => { if (found) last.current = found; }, [found]);
  const set = (part: Partial<Visit>) => { setV(old => ({ ...old, ...part })); setDirty(true); };
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? '';
  const months = [...new Set([...(v.month ? [v.month] : []), ...Array.from({ length: 12 }, (_, i) => L.addMonths(now.slice(0, 7), i))])].sort();
  const long = !!v.from && L.diffDays(v.from, v.to) > L.MAX_TRIP_DAYS;
  const ready = !!v.title.trim() && !long && (v.from ? v.from <= v.to : !!v.month);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready) { setAsked(true); if (!v.title.trim()) title.current?.focus(); else e.currentTarget.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' }); return; }
    const now = all.find(x => x.id === initial.id), mine = { ...v, ...(v.from ? {} : { firm: false }), people: v.people.filter(c => name(c.person)), ...(!v.project || db.projects.some(p => p.id === v.project) ? {} : { project: '', ...bind('') }) }, next = isNew ? mine : unlessClash(() => blend(now, initial, mine));
    if (!next || next.from > next.to) return setClash(true);
    update(d => saveTrip(d, isNew ? null : now!, next, () => newId('c')));
    onClose();
  };
  if (!access.edit) return (
    <Modal title={seen.title} onClose={onClose}>
      <div className="body">
        <Clash on={false} gone={!found} />
        <dl className="trip-facts">
          <dt>Ngày</dt><dd>{whenOf(seen)}</dd>
          {seen.place && <><dt>Nơi đến</dt><dd>{seen.place}</dd></>}
          {workNames(seen, s) && <><dt>Loại việc</dt><dd>{workNames(seen, s)}</dd></>}
          <dt>Người đi</dt><dd>{seen.people.map(c => name(c.person) + (c.role && ` (${c.role})`)).filter(Boolean).join(', ') || 'Chưa có'}</dd>
          {seen.gear.length > 0 && <><dt>Thiết bị</dt><dd>{gearText(seen.gear)}</dd></>}
        </dl>
      </div>
    </Modal>
  );
  /** Mốc đang gắn vẫn hiện, kể cả khi Cài đặt không còn cho lên lịch. */
  const at = L.boundTo(v), free = freeSteps(db, v.project, initial.id, initial, v), steps = at && !free.some(x => x.key === at) ? [...free, { key: at, name: stepLook(s, { key: at }).name || at }] : free;
  const staff = db.people.filter(p => (p.active && p.dept === 'KT') || [...initial.people, ...v.people].some(c => c.person === p.id));
  const rest = db.people.filter(p => p.active && !staff.includes(p));
  const known = gearNames(db.trips);
  const setGear = (i: number, part: Partial<Gear>) => set({ gear: v.gear.map((g, k) => (k === i ? { ...g, ...part } : g)) });
  return (
    <Modal guard dirty={dirty} title={isNew ? 'Thêm chuyến' : 'Sửa chuyến'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body grid">
          <Field label="Dự án"><select data-first={isNew || undefined} value={v.project} onChange={e => set(tripFor(db, e.target.value, v))}>
            <option value="">Không thuộc dự án</option>
            {db.projects.filter(p => L.isOpen(p) || p.id === v.project).sort((a, b) => a.company.localeCompare(b.company, 'vi')).map(p => <option key={p.id} value={p.id}>{labelOf(db, p)}</option>)}
          </select></Field>
          <Field label="Tên chuyến"><input ref={title} aria-required="true" aria-invalid={asked && !v.title.trim() ? true : undefined} maxLength={300} value={v.title} onChange={e => set({ title: e.target.value })} /></Field>
          {asked && !v.title.trim() && <p className="warn wide" role="alert">Chưa có tên chuyến.</p>}
          {steps.length > 0 && <Field label="Mốc của dự án" wide><select value={L.boundTo(v)} onChange={e => set(bind(e.target.value))}><option value="">Không gắn với mốc</option>{steps.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}</select></Field>}
          <Field label="Nơi đến" wide><input maxLength={300} value={v.place} onChange={e => set({ place: e.target.value })} /></Field>
          {v.from ? <>
            <Field label="Từ ngày"><DateInput required value={v.from} onChange={d => d && set({ from: d, to: push(d) })} /></Field>
            <Field label="Đến ngày"><DateInput required min={v.from} value={v.to} onChange={d => d && set({ to: d })} /></Field>
          </> : <Field label="Trong tháng" wide><select value={v.month} onChange={e => set({ month: e.target.value })}>{months.map(m => <option key={m} value={m}>Tháng {Number(m.slice(5))}/{m.slice(0, 4)}</option>)}</select></Field>}
          <div className="trip-checks wide">
            <label className="check"><input type="checkbox" checked={!v.from} onChange={e => {
              if (e.target.checked) { setDated(v); return set({ month: (v.from || now).slice(0, 7), from: '', to: '', firm: false }); }
              // Bỏ tick ngay thì về đúng ngày cũ. Đã chọn tháng khác thì theo tháng đó.
              if (dated?.from.startsWith(v.month)) return set({ from: dated.from, to: dated.to, firm: dated.firm, month: '' });
              const d = v.month > now.slice(0, 7) ? `${v.month}-01` : now;
              set({ from: d, to: d, month: '' });
            }} />Chưa có ngày</label>
            <label className="check"><input type="checkbox" disabled={!v.from} checked={v.firm} onChange={e => set({ firm: e.target.checked })} />Kế hoạch chính thức</label>
          </div>
          <fieldset className="wide trip-box"><legend>Loại việc</legend><div className="trip-checks">
            {works.map(w => <label key={w.key} className="check"><input type="checkbox" checked={v.works.includes(w.key)} onChange={e => set({ works: e.target.checked ? [...v.works, w.key] : v.works.filter(k => k !== w.key) })} /><i className={`dot w-${hueOf(w)}`} />{w.name}</label>)}
          </div></fieldset>
          <fieldset className="wide trip-box"><legend>Người đi</legend><div className="trip-crew">
            {[...staff, ...rest].map(p => {
              const mine = v.people.find(c => c.person === p.id), busy = busyWith(db, all, p.id, { ...v, id: initial.id });
              return (
                <div key={p.id} className={busy ? 'busy' : ''}>
                  <label className="check"><input type="checkbox" checked={!!mine} onChange={e => set({ people: e.target.checked ? [...v.people, { person: p.id, role: '' }] : v.people.filter(c => c.person !== p.id) })} />
                    <span>{p.name}{v.from && <small>{busy ? `Bận: ${busy}` : 'Rảnh'}</small>}</span></label>
                  {mine && <input maxLength={60} aria-label={`Vai trò của ${p.name}`} placeholder="Vai trò" value={mine.role} onChange={e => set({ people: v.people.map(c => (c === mine ? { ...c, role: e.target.value } : c)) })} />}
                </div>
              );
            })}
          </div></fieldset>
          <fieldset className="wide trip-box"><legend>Thiết bị mang theo</legend><div className="trip-gear">
            {v.gear.map((g, i) => (
              <div key={i}>
                <input list="thiet-bi-da-dung" maxLength={100} placeholder="Tên thiết bị" aria-label={`Thiết bị ${i + 1}`} value={g.name} onChange={e => setGear(i, { name: e.target.value })} />
                <input type="number" min={1} max={999} step={1} aria-label={`Số lượng thiết bị ${i + 1}`} value={g.count || ''} onChange={e => setGear(i, { count: Number(e.target.value) })} />
                <button type="button" className="ghost" aria-label={`Bỏ thiết bị ${i + 1}`} onClick={() => dropRow(() => set({ gear: v.gear.filter((_, k) => k !== i) }))}>Bỏ</button>
              </div>
            ))}
            <div><button type="button" onClick={() => set({ gear: [...v.gear, { name: '', count: 1 }] })}>Thêm thiết bị</button></div>
            <datalist id="thiet-bi-da-dung">{known.map(n => <option key={n} value={n} />)}</datalist>
          </div></fieldset>
          {long && <p className="warn wide" role="alert">Mỗi chuyến dài tối đa 3 tháng.</p>}
          <Clash on={clash} gone={!isNew && !all.some(x => x.id === initial.id)} />
        </div>
        <footer>
          {!isNew && !stays && <DeleteButton label="Xoá" sure="Xoá chuyến" onDelete={() => { update(d => removeTrip(d, initial)); onClose(); }} />}
          <button className="primary">Lưu</button>
        </footer>
      </form>
    </Modal>
  );
}
