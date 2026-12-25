import '../track.css';
import { assign } from '../actions';
import * as L from '../logic';
import { isOver, settingsOf } from '../settings';
import { useAccess, useStore } from '../store';
import { dm, wd } from '../ui';

/** Hôm nay mỗi người làm gì, đang giữ mấy dự án, trễ mấy mốc. */
export function Team() {
  const { db, others } = useStore();
  const access = useAccess(), now = L.today(), s = settingsOf(db);
  const planned = db.assignments.filter(a => a.date === now);
  const work = L.groupBy([...planned, ...L.surveyWork([...db.projects, ...others], planned, now, now)], a => a.person);
  const company = (id: string) => (db.projects.find(p => p.id === id) ?? others.find(p => p.id === id))?.company ?? '';
  const late = L.groupBy(db.projects.flatMap(p => L.dueSteps(db, p, now, -1).map(() => p.tech)), x => x);
  // Người không xem được lịch thì không ghi là trống, chỉ hiện khi biết họ đang có việc.
  const people = db.people.filter(p => (p.dept === 'KT' && p.active && access.sees(p.id)) || work.has(p.id));
  const free = people.filter(p => access.sees(p.id) && !work.has(p.id)).length, off = L.weekday(now) % 6 === 0;
  return (
    <section className="panel team">
      <div className="panel-head">
        <h2>Hôm nay, {wd(now)} {dm(now)}</h2>
        {!off && free > 0 && access.edit && <span className="count-pill">{free} người trống</span>}
      </div>
      <table>
        <thead><tr><th>Người</th><th>Đang làm</th><th className="n">Dự án</th><th className="n">Mốc trễ</th></tr></thead>
        <tbody>{people.map(p => {
          const list = work.get(p.id) ?? [], known = access.sees(p.id), n = L.openCount(db, p.id), behind = late.get(p.id)?.length ?? 0;
          return (
            <tr key={p.id} data-person={p.id}>
              <th scope="row"><button type="button" className="link" onClick={() => assign({ people: [p.id], from: now, to: now })}>{p.name}</button></th>
              <td>{list.map(a => <div key={a.id} className="team-job"><span className={'tag k-' + a.kind}>{L.KINDS[a.kind].label}</span><span title={company(a.project)}>{company(a.project)}</span></div>)}
                {!list.length && !off && <span className="team-free">Trống</span>}</td>
              <td className={`n${isOver(s, n) ? ' red' : ''}`}>{known && <a href={`#du-an/open/${p.id}`}>{n}{s.max > 0 && <small>/{s.max}</small>}</a>}</td>
              <td className="n">{known && behind > 0 && <a className="tag bad" href={`#du-an/behind/${p.id}`}>{behind}</a>}</td>
            </tr>
          );
        })}</tbody>
      </table>
      {!people.length && <p className="empty-note">Chưa có lịch</p>}
    </section>
  );
}
