import * as L from '../logic';
import { useStore } from '../store';
import { dm, leftText, wd } from '../ui';

const REASON = {
  work: 'Có hai việc không làm cùng ngày được',
  duty: 'Trực thứ 7 vướng lịch khác',
  shift: 'Trực hai nơi trong cùng một ca',
};

export function Overview() {
  const { db } = useStore();
  const now = L.today();
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? 'Chưa phân công';
  const company = (id: string) => db.projects.find(p => p.id === id)?.company ?? '';
  const open = db.projects.filter(L.isOpen);
  const due = open.filter(p => L.deadlineState(p, now));
  const soon = open.filter(p => p.status !== 'tamdung').flatMap(p => {
    const step = L.nextStep(L.steps(db, p, now));
    return step?.plan && L.diffDays(now, step.plan) <= 14 ? [{ ...p, step }] : [];
  }).sort((a, b) => a.step.plan.localeCompare(b.step.plan));
  const late = due.filter(p => p.deadline < now).length;
  const clashes = L.conflicts(db).filter(c => c.date >= L.monday(now));
  const load = db.people.filter(p => p.dept === 'KT' && p.active)
    .map(p => ({ ...p, n: L.openCount(db, p.id) })).sort((a, b) => b.n - a.n);
  const max = Math.max(L.LIMIT + 2, ...load.map(p => p.n));
  const todayWork = db.assignments.filter(a => a.date === now);
  return (
    <>
      <div className="stats">
        <div><b>{open.length}</b><span>dự án chưa kết thúc</span></div>
        <div className={late ? 'bad' : ''}><b>{late}</b><span>quá hạn hợp đồng</span></div>
        <div><b>{due.length - late}</b><span>đến hạn hợp đồng trong 14 ngày</span></div>
        <div className={clashes.length ? 'bad' : ''}><b>{clashes.length}</b><span>lượt trùng lịch từ tuần này</span></div>
      </div>
      <div className="cols">
        <section>
          <h2>Số dự án mỗi kỹ thuật đang phụ trách</h2>
          <p className="hint">Vạch đứng là mức tối đa {L.LIMIT} dự án.</p>
          <ul className="load">
            {load.map(p => (
              <li key={p.id} className={p.n > L.LIMIT ? 'over' : ''}>
                <span>{p.name}</span>
                <span className="track">
                  <i style={{ width: `${(p.n / max) * 100}%` }} />
                  <em style={{ left: `${(L.LIMIT / max) * 100}%` }} />
                </span>
                <b>{p.n}</b>
              </li>
            ))}
          </ul>
        </section>
        <div className="stack-col">
          <section>
            <h2>Mốc trễ hoặc đến trong 14 ngày</h2>
            {soon.length ? <ul className="list">{soon.map(p => {
              return (
                <li key={p.id}>
                  <div><b>{p.company}</b><small>{p.step.name}, {name(p.tech)}</small></div>
                  <span className={p.step.state === 'late' ? 'tag bad' : 'tag'}>{leftText(p.step.plan, now)}</span>
                </li>
              );
            })}</ul> : <p>Không có mốc nào cần chú ý.</p>}
          </section>
          <section>
            <h2>Trùng lịch</h2>
            {clashes.length ? <ul className="list">{clashes.slice(0, 8).map(c => (
              <li key={c.person + c.date}>
                <div><b>{name(c.person)}</b><small>{REASON[c.reason]}</small></div>
                <span className="tag bad">{wd(c.date)} {dm(c.date)}</span>
              </li>
            ))}</ul> : <p>Không có ai bị trùng lịch.</p>}
            {clashes.length > 8 && <p className="hint">Còn {clashes.length - 8} lượt khác, xem ở phần Điều phối và Trực thứ 7.</p>}
          </section>
          <section>
            <h2>Hôm nay, {wd(now)} {dm(now)}</h2>
            {todayWork.length ? <ul className="list">{todayWork.map(a => (
              <li key={a.id}>
                <div><b>{name(a.person)}</b><small>{company(a.project)}</small></div>
                <span className={'tag k-' + a.kind}>{L.KINDS[a.kind].label}</span>
              </li>
            ))}</ul> : <p>Chưa có lịch cho hôm nay.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
