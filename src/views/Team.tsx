import '../track.css';
import { assign } from '../actions';
import * as L from '../logic';
import { isOff, isOver, lookOf, settingsOf, workName } from '../settings';
import { useAccess, useStore } from '../store';
import { daysOf, isVisit, visitsOf } from '../trips';
import type { Assignment } from '../types';
import { dm, wd } from '../ui';

/** Hôm nay mỗi người làm gì, đang giữ mấy dự án, trễ mấy mốc. */
export function Team() {
  const { db, others } = useStore();
  const access = useAccess(), now = L.today(), s = settingsOf(db);
  // Cùng nguồn với trang Điều phối: chuyến đi, lịch theo ngày và mốc khảo sát.
  const work = L.groupBy([...daysOf(visitsOf(db, others), now, now, s), ...db.assignments.filter(a => a.date === now && !isVisit(a))], a => a.person);
  const company = (id: string) => (db.projects.find(p => p.id === id) ?? others.find(p => p.id === id))?.company ?? '';
  const label = (a: Assignment) => (L.isTrip(a) && db.trips.find(t => t.id === L.tripId(a))?.title) || company(a.project);
  const late = L.lateCounts(db, now);
  // Người không xem được lịch thì không ghi là trống, chỉ hiện khi biết họ đang có việc.
  const people = db.people.filter(p => (p.dept === 'KT' && p.active && access.sees(p.id)) || work.has(p.id));
  const rest = (id: string) => { const r = L.restsOf(db, id).get(now); return r?.whole ? r.name : ''; };
  const free = people.filter(p => access.sees(p.id) && !work.has(p.id) && !rest(p.id)).length, off = isOff(s, now);
  return (
    <section className="panel team">
      <div className="panel-head">
        <h2>Hôm nay, {wd(now)} {dm(now)}</h2>
        {!off && free > 0 && access.edit && <span className="count-pill">{free} người trống</span>}
      </div>
      <table>
        <thead><tr><th>Người</th><th>Đang làm</th><th className="n">Dự án</th><th className="n">Mốc trễ</th></tr></thead>
        <tbody>{people.map(p => {
          const list = work.get(p.id) ?? [], known = access.sees(p.id), n = L.openCount(db, p.id), behind = late.get(p.id) ?? 0;
          return (
            <tr key={p.id} data-person={p.id}>
              <th scope="row"><button type="button" className="link" onClick={() => assign({ people: [p.id], from: now, to: now })}>{p.name}</button></th>
              <td>{list.map(a => <div key={a.id} className="team-job"><span className={`tag ${lookOf(s, a)}`}>{workName(s, a)}</span><span title={label(a)}>{label(a)}</span></div>)}
                {!list.length && !off && <span className="team-free">{rest(p.id) || 'Trống'}</span>}</td>
              <td className={`n${isOver(s, n) ? ' red' : ''}`}>{known && <a href={`#du-an/lam-bao-cao/${p.id}`}>{n}{s.max > 0 && <small>/{s.max}</small>}</a>}</td>
              <td className="n">{known && behind > 0 && <a className="tag bad" href={`#du-an/behind/${p.id}`}>{behind}</a>}</td>
            </tr>
          );
        })}</tbody>
      </table>
      {!people.length && <p className="empty-note">Chưa có lịch</p>}
    </section>
  );
}
