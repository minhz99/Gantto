import { useRef, useState, type MouseEvent } from 'react';
import '../track.css';
import { editProject, finish, finishable, stepMenu } from '../actions';
import * as L from '../logic';
import { openMenu } from '../menu';
import { useAccess, useStore } from '../store';
import { jobsByTime, urgency, whenNames, type Job, type When } from '../track';
import { inUnit, isMine, nearOf, settingsOf, workName } from '../settings';
import { isTaskOf } from '../units';
import { movesOf, visitsOf } from '../trips';
import { dm, leftText, wd } from '../ui';
import { openTrip } from './TripForm';
import { UnitPick } from './UnitPick';

/** Mỗi nhóm hiện trước bấy nhiêu việc, để nhóm trễ quá dài không đẩy việc hôm nay ra khỏi màn hình. */
const FIRST = 10;

/** Việc của mọi dự án theo độ gấp: trễ, hôm nay, 7 ngày tới, rồi tới hết số ngày công ty đặt. */
export function Work({ who, onWho, unit, onUnit, staff, day, onDay }: { who: string; onWho: (id: string) => void; unit: string; onUnit: (unit: string) => void; /** Những người đang xem, rỗng là mọi người. */ staff: string[]; day: string; onDay: (d: string) => void }) {
  const { db, user, others: hidden } = useStore();
  const access = useAccess(), now = L.today(), me = user?.person ?? '', set = settingsOf(db);
  const [shut, setShut] = useState<When[]>(['next']);
  const [full, setFull] = useState<When[]>([]);
  const flip = (list: When[], w: When) => (list.includes(w) ? list.filter(x => x !== w) : [...list, w]);
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? 'Chưa phân công';
  const groups = jobsByTime(db, db.projects, now, staff), names = whenNames(settingsOf(db));
  const total = Object.values(groups).reduce((n, g) => n + g.length, 0);
  const others = db.people.filter(p => p.id !== me && (p.id === who || inUnit(set, p, unit) && db.projects.some(x => L.isOpen(x) && isMine(set, x, p.id))));
  const box = useRef<HTMLElement>(null);
  /** Việc vừa xong rời khỏi danh sách thì con trỏ sang việc kế tiếp, kẻo người dùng bàn phím phải đi lại từ đầu trang. */
  const tick = (e: MouseEvent<HTMLButtonElement>, { project, step }: Job) => {
    const ticks = () => [...box.current?.querySelectorAll<HTMLElement>('.tick') ?? []], at = ticks().indexOf(e.currentTarget);
    finish(project, step);
    requestAnimationFrame(() => { if (document.activeElement === document.body) ticks()[Math.min(at, ticks().length - 1)]?.focus({ preventScroll: true }); });
  };
  const rows = (list: Job[]) => (
    <ul>{list.map((job, i) => {
      const { project: p, step: s } = job, again = list[i - 1]?.project.id === p.id, can = finishable(access, p, s);
      return (
        <li key={p.id + s.key} data-project={p.id} className={again ? 'again' : ''}>
          {can ? <button type="button" className="tick" title={`Đã xong ngày ${dm(L.doneDay(p.milestones.find(m => m.key === s.key)!, now))}`} aria-label={`Đã xong: ${s.name}, ${p.company}`} onKeyDown={e => { if (e.repeat) e.preventDefault(); }} onClick={e => tick(e, job)} /> : <span />}
          <span className="work-step" onContextMenu={e => { e.stopPropagation(); openMenu(e, `${s.name}, ${dm(s.plan)}`, stepMenu(access, p, s)); }}>{s.name}</span>
          <span className="work-of">{!again && <><button type="button" className="link" title={p.company} onClick={() => editProject(p)}>{p.company}</button><small>{name(p.tech)}</small></>}</span>
          <time dateTime={s.plan}>{dm(s.plan)}</time>
          <span className={`tag ${urgency(s.plan, now)}`}>{leftText(s.plan, now)}</span>
        </li>
      );
    })}</ul>
  );
  // Đang chọn một ngày thì chỉ hiện mốc và chuyến đi của ngày đó.
  if (day) {
    const list = db.projects.flatMap(project => L.dueSteps(db, project, now, Math.max(0, L.diffDays(now, day))).filter(s => s.plan === day && isTaskOf(set, project, s, staff)).map(step => ({ project, step })));
    const trips = visitsOf(db, hidden).filter(v => v.from && v.from <= day && v.to >= day && (!staff.length || v.people.some(c => staff.includes(c.person))));
    const moves = [...L.groupBy(movesOf(db, day, day, set).filter(a => !staff.length || staff.includes(a.person)), a => `${a.project}|${workName(set, a)}`)];
    const short = (ids: string[]) => ids.map(id => db.people.find(p => p.id === id)?.short).filter(Boolean).join(', ');
    return (
      <section className="panel work" ref={box} aria-label={`Ngày ${dm(day)}`}>
        <div className="panel-head"><h2>{wd(day)} {dm(day)}</h2><button type="button" onClick={() => onDay('')}>Xem mọi việc</button></div>
        {list.length > 0 && <div className="work-group"><p className="work-head">Mốc đến hạn<b>{list.length}</b></p>{rows(list)}</div>}
        {trips.length + moves.length > 0 && <div className="work-group"><p className="work-head">Đi công tác<b>{trips.length + moves.length}</b></p>
          <ul>{trips.map(v => (
            <li key={v.id} className="work-trip" data-trip={v.id}>
              <button type="button" className="link" title={v.title} onClick={() => openTrip(v)}>{v.title}</button>
              <span>{short(v.people.map(c => c.person))}</span>
              <time>{v.from === v.to ? dm(v.from) : `${dm(v.from)} – ${dm(v.to)}`}</time>
            </li>
          ))}{moves.map(([key, items]) => {
            const project = db.projects.find(p => p.id === items[0].project), company = project?.company ?? hidden.find(x => x.id === items[0].project)?.company, said = [workName(set, items[0]), company].filter(Boolean).join(', ');
            return (
              <li key={key} className="work-trip">
                {project ? <button type="button" className="link" title={said} onClick={() => editProject(project)}>{said}</button> : <b title={said}>{said}</b>}
                <span>{short(items.map(a => a.person))}</span>
                <time>{dm(day)}</time>
              </li>
            );
          })}</ul></div>}
        {!list.length && !trips.length && !moves.length && <p className="empty-note">Không có mốc hay chuyến đi</p>}
      </section>
    );
  }
  return (
    <section className="panel work" ref={box} aria-label="Việc cần theo dõi">
      <div className="panel-head">
        <h2>Việc cần theo dõi</h2>
        <UnitPick value={unit} onChange={onUnit} />
        <select aria-label="Việc của ai" value={who} onChange={e => onWho(e.target.value)}>
          <option value="">Mọi người</option>
          {me && <option value={me}>Của tôi</option>}
          {others.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      {(Object.keys(names) as When[]).filter(w => groups[w].length).map(w => {
        const list = groups[w], closed = shut.includes(w), shown = full.includes(w) ? list : list.slice(0, FIRST);
        return (
          <div className={`work-group ${w}`} key={w}>
            <button type="button" className="work-head" aria-expanded={!closed} onClick={() => setShut(flip(shut, w))}>
              <i aria-hidden="true" />{names[w]}<b>{list.length}</b>
            </button>
            {!closed && rows(shown)}
            {!closed && list.length > FIRST && <button type="button" className="link more" onClick={() => setFull(flip(full, w))}>{full.includes(w) ? 'Thu gọn' : `Xem thêm ${list.length - FIRST} việc`}</button>}
          </div>
        );
      })}
      {!total && <p className="empty-note">Không có việc trễ hoặc đến trong {nearOf(settingsOf(db))} ngày</p>}
    </section>
  );
}
