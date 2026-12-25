import { useState } from 'react';
import '../track.css';
import { editProject, finish, finishable, stepMenu } from '../actions';
import * as L from '../logic';
import { openMenu } from '../menu';
import { useAccess, useStore } from '../store';
import { jobsByTime, takesPart, urgency, WHEN, type When } from '../track';
import { dm, leftText } from '../ui';

/** Mỗi nhóm hiện trước bấy nhiêu việc, để nhóm trễ quá dài không đẩy việc hôm nay ra khỏi màn hình. */
const FIRST = 10;

/** Việc của mọi dự án theo độ gấp: trễ, hôm nay, 7 ngày tới, 8 đến 14 ngày. */
export function Work() {
  const { db, user } = useStore();
  const access = useAccess(), now = L.today(), me = user?.person ?? '';
  // Nhân viên mở lên là thấy việc của mình trước, người quản lý thì thấy của mọi người.
  const [who, setWho] = useState(access.edit ? '' : me);
  const [shut, setShut] = useState<When[]>(['next']);
  const [full, setFull] = useState<When[]>([]);
  const flip = (list: When[], w: When) => (list.includes(w) ? list.filter(x => x !== w) : [...list, w]);
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? 'Chưa phân công';
  const groups = jobsByTime(db, who ? db.projects.filter(p => takesPart(p, who)) : db.projects, now);
  const total = Object.values(groups).reduce((n, g) => n + g.length, 0);
  const others = db.people.filter(p => p.id !== me && db.projects.some(x => L.isOpen(x) && takesPart(x, p.id)));
  return (
    <section className="panel work" aria-label="Việc cần theo dõi">
      <div className="panel-head">
        <h2>Việc cần theo dõi</h2>
        <select aria-label="Việc của ai" value={who} onChange={e => setWho(e.target.value)}>
          <option value="">Mọi người</option>
          {me && <option value={me}>Của tôi</option>}
          {others.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      {(Object.keys(WHEN) as When[]).filter(w => groups[w].length).map(w => {
        const list = groups[w], closed = shut.includes(w), shown = full.includes(w) ? list : list.slice(0, FIRST);
        return (
          <div className={`work-group ${w}`} key={w}>
            <button type="button" className="work-head" aria-expanded={!closed} onClick={() => setShut(flip(shut, w))}>
              <i aria-hidden="true" />{WHEN[w]}<b>{list.length}</b>
            </button>
            {!closed && <ul>{shown.map(({ project: p, step: s }, i) => {
              const again = shown[i - 1]?.project.id === p.id, can = finishable(access, p, s);
              return (
                <li key={p.id + s.key} data-project={p.id} className={again ? 'again' : ''}>
                  {can ? <button type="button" className="tick" title={`Đã xong ngày ${dm(L.doneDay(p.milestones.find(m => m.key === s.key)!, now))}`} aria-label={`Đã xong: ${s.name}, ${p.company}`} onClick={() => finish(p, s)} /> : <span />}
                  <span className="work-step" onContextMenu={e => { e.stopPropagation(); openMenu(e, `${s.name}, ${dm(s.plan)}`, stepMenu(access, p, s)); }}>{s.name}</span>
                  <span className="work-of">{!again && <><button type="button" className="link" title={p.company} onClick={() => editProject(p)}>{p.company}</button><small>{name(p.tech)}</small></>}</span>
                  <time dateTime={s.plan}>{dm(s.plan)}</time>
                  <span className={`tag ${urgency(s.plan, now)}`}>{leftText(s.plan, now)}</span>
                </li>
              );
            })}</ul>}
            {!closed && list.length > FIRST && <button type="button" className="link more" onClick={() => setFull(flip(full, w))}>{full.includes(w) ? 'Thu gọn' : `Xem thêm ${list.length - FIRST} việc`}</button>}
          </div>
        );
      })}
      {!total && <p className="empty-note">Không có việc trễ hoặc đến trong 14 ngày</p>}
    </section>
  );
}
