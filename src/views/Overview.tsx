import { useState } from 'react';
import { assign, editProject } from '../actions';
import * as L from '../logic';
import { during, labelOf, spanOf, type Period } from '../period';
import { useAccess, useStore } from '../store';
import { isOver, settingsOf } from '../settings';
import type { Kind, Stage } from '../types';
import { dm, leftText, wd } from '../ui';
import { PeriodPicker } from './PeriodPicker';

const REASON = {
  work: 'Có hai việc không làm cùng ngày được',
  duty: 'Chấm công không khớp lịch',
  shift: 'Ghi hai nơi trong cùng một buổi',
};

const STAGE_ORDER: Stage[] = ['sap', 'lam', 'viet', 'duyet', 'tamdung', 'xong'];
const STAGE_COLOR: Record<Stage, string> = {
  sap: '#8fa3e8',
  lam: '#2f5ef0',
  viet: '#2ea872',
  duyet: '#8d6fe0',
  tamdung: '#e5a317',
  xong: '#8f98b2',
};

export function Overview() {
  const { db } = useStore();
  const { sees } = useAccess();
  const [hoverStage, setHoverStage] = useState<Stage | null>(null);
  /** null là số liệu của hiện tại. */
  const [period, setPeriod] = useState<Period | null>(null);
  const now = L.today(), span = period && spanOf(period);
  const weekStart = L.monday(now);
  const weekEnd = L.addDays(weekStart, 6);
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? 'Chưa phân công';
  const company = (id: string) => db.projects.find(p => p.id === id)?.company ?? '';

  const show = (id: string) => { const p = db.projects.find(x => x.id === id); if (p) editProject(p); };
  const day = (person: string, date: string) => assign({ people: [person], from: date, to: date });

  const open = db.projects.filter(L.isOpen);
  const due = open.filter(p => L.deadlineState(p, now));
  const soon = open.map(p => ({ ...p, steps: L.dueSteps(db, p, now, 14) })).filter(p => p.steps.length)
    .sort((a, b) => a.steps[0].plan.localeCompare(b.steps[0].plan));
  const late = due.filter(p => L.dueOf(p) < now).length;
  const dueSoon = due.length - late;
  const waiting = open.flatMap(p => { const days = L.waited(p, now); return days === null || !p.waiting ? [] : [{ ...p, who: L.WAITING[p.waiting], days }]; }).sort((a, b) => b.days - a.days);
  const clashes = L.conflicts(db).filter(c => c.date >= weekStart);

  const inPeriod = span ? db.projects.filter(p => during(db, p, span, now)) : db.projects;
  const load = db.people.filter(p => p.dept === 'KT' && p.active && sees(p.id))
    .map(p => ({ ...p, n: span ? inPeriod.filter(x => x.tech === p.id).length : L.openCount(db, p.id) })).sort((a, b) => b.n - a.n);
  // Mức tối đa là số dự án cùng lúc, nên không so với tổng của cả tháng hay cả năm.
  const s = span ? { ...settingsOf(db), max: 0 } : settingsOf(db);
  const max = Math.max(s.max + 2, ...load.map(p => p.n));
  const gap = Math.max(2, Math.ceil(max / 6));
  const ticks = Array.from({ length: Math.floor(max / gap) + 1 }, (_, i) => i * gap).filter(t => t === 0 || !s.max || Math.abs(t - s.max) >= gap);
  if (s.max) ticks.push(s.max);
  if (max - Math.max(...ticks) >= gap / 2) ticks.push(max);
  ticks.sort((x, y) => x - y);

  // Phân bổ dự án theo giai đoạn (cho biểu đồ tròn SVG)
  const stageCounts = STAGE_ORDER.map(s => ({
    stage: s,
    label: L.STAGE[s],
    count: inPeriod.filter(p => L.stageOf(db, p, now) === s).length,
    color: STAGE_COLOR[s],
  })).filter(item => item.count > 0);
  const totalProjects = inPeriod.length;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;
  const donutSlices = stageCounts.map(item => {
    const len = totalProjects ? (item.count / totalProjects) * circumference : 0;
    const dashOffset = -offsetAcc;
    offsetAcc += len;
    return { ...item, len, dashOffset, pct: totalProjects ? Math.round((item.count / totalProjects) * 100) : 0 };
  });
  const activeSlice = hoverStage ? donutSlices.find(s => s.stage === hoverStage) : null;

  // Phân bổ lượt phân công trong khoảng đang xem theo loại việc
  const mix = span ?? { start: weekStart, end: weekEnd };
  const everyone = L.withTrips(db).assignments;
  const weekAssignments = everyone.filter(a => a.date >= mix.start && a.date <= mix.end);
  const kindCounts = (Object.keys(L.KINDS) as Kind[]).map(k => ({
    kind: k,
    label: L.KINDS[k].label,
    count: weekAssignments.filter(a => a.kind === k).length,
  })).filter(x => x.count > 0);
  const totalWeekWork = weekAssignments.length;

  const todayWork = everyone.filter(a => a.date === now);
  const overCount = load.filter(p => isOver(s, p.n)).length;

  return (
    <>
      <div className="stats">
        {([[open.length, 'dự án chưa kết thúc', '#du-an', ''], [late, 'quá hạn hợp đồng', '#du-an/late', late && 'bad'],
          [dueSoon, 'đến hạn hợp đồng trong 14 ngày', '#du-an/near', dueSoon && 'warn-accent'], [clashes.length, 'lượt trùng lịch từ tuần này', '#dieu-phoi', clashes.length && 'bad']] as const).map(([n, label, to, tone]) => (
          <a key={label} href={to} className={`stat-card${tone ? ` ${tone}` : ''}`}><b>{n}</b><span>{label}</span></a>
        ))}
      </div>

      <div className="cols">
        <div className="stack-col">
          <PeriodPicker none="Hiện tại" units={['thang', 'quy', 'nam']} value={period} onChange={setPeriod} />
          <section className="panel">
            <div className="panel-head">
              <h2>{period ? 'Số dự án mỗi người phụ trách' : 'Số dự án mỗi người đang phụ trách'}</h2>
              {overCount > 0 && <span className="count-pill bad">{overCount} vượt mức</span>}
            </div>
            <div className="chart-axis" aria-hidden="true">
              <span />
              <div className="axis-scale">
                {ticks.map(t => (
                  <span key={t} className={t > 0 && t === s.max ? 'limit-label' : ''} style={{ left: `${(t / max) * 100}%` }}>
                    {t > 0 && t === s.max ? `${t} (tối đa)` : t}
                  </span>
                ))}
              </div>
              <span />
            </div>
            <ul className="load">
              {load.map(p => {
                const over = isOver(s, p.n);
                return (
                  <li key={p.id} data-person={p.id} className={over ? 'over' : ''}>
                    <a className="load-name" title={p.name} href={`#du-an/open/${p.id}`}>{p.name}</a>
                    <span className="track" role="img" aria-label={`${p.name}: ${p.n}${s.max ? ` trên tối đa ${s.max}` : ''} dự án${over ? ', vượt mức' : ''}`}>
                      {ticks.map(t => t > 0 && t < max && (
                        <span key={t} className="grid-tick" style={{ left: `${(t / max) * 100}%` }} />
                      ))}
                      <i style={{ width: `${(p.n / max) * 100}%` }} />
                      {s.max > 0 && <em style={{ left: `${(s.max / max) * 100}%` }} />}
                    </span>
                    <span className="load-val">
                      {over && <span className="over-badge">+{p.n - s.max}</span>}
                      <b>{p.n}</b>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Phân bổ dự án theo giai đoạn</h2>
              <span className="count-pill">{totalProjects} dự án</span>
            </div>
            <div className="donut-layout">
              <div className="donut-wrap">
                <svg className="donut-svg" viewBox="0 0 144 144" role="img" aria-label={`Biểu đồ phân bổ ${totalProjects} dự án theo giai đoạn`}>
                  <circle cx="72" cy="72" r={radius} fill="none" stroke="var(--zone)" strokeWidth="22" />
                  {donutSlices.map(s => (
                    <circle
                      key={s.stage}
                      className="donut-seg"
                      cx="72"
                      cy="72"
                      r={radius}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={hoverStage === s.stage ? 26 : 22}
                      strokeDasharray={`${Math.max(0, s.len - 2)} ${circumference}`}
                      strokeDashoffset={s.dashOffset}
                      onMouseEnter={() => setHoverStage(s.stage)}
                      onMouseLeave={() => setHoverStage(null)}
                    >
                      <title>{`${s.label}: ${s.count} dự án (${s.pct}%)`}</title>
                    </circle>
                  ))}
                </svg>
                <div className="donut-center">
                  <b>{activeSlice ? activeSlice.count : totalProjects}</b>
                  <span>{activeSlice ? `${activeSlice.pct}%` : 'dự án'}</span>
                </div>
              </div>
              <ul className="donut-legend">
                {donutSlices.map(s => (
                  <li
                    key={s.stage}
                    className={hoverStage === s.stage ? 'active' : ''}
                    onMouseEnter={() => setHoverStage(s.stage)}
                    onMouseLeave={() => setHoverStage(null)}
                  >
                    <span className="donut-swatch" style={{ background: s.color }} />
                    <a href={`#du-an/${s.stage}`}>{s.label}</a>
                    <span className="donut-pct">{s.pct}%</span>
                    <span className="donut-cnt">{s.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>{period ? 'Cơ cấu lịch' : 'Cơ cấu lịch tuần này'}</h2>
              <span className="count-pill">{totalWeekWork} lượt</span>
            </div>
            <p className="hint">{period ? labelOf(period) : `${dm(weekStart)} đến ${dm(weekEnd)}`}</p>
            {totalWeekWork > 0 ? (
              <>
                <div className="stack-bar" role="img" aria-label={kindCounts.map(k => `${k.label}: ${k.count}`).join(', ')}>
                  {kindCounts.map(k => (
                    <span
                      key={k.kind}
                      className={`mix-k-${k.kind}`}
                      style={{ width: `${(k.count / totalWeekWork) * 100}%` }}
                      title={`${k.label}: ${k.count} lượt (${Math.round((k.count / totalWeekWork) * 100)}%)`}
                    />
                  ))}
                </div>
                <div className="mix-grid">
                  {kindCounts.map(k => (
                    <div key={k.kind} className="mix-item">
                      <span className="label"><i className={`mix-k-${k.kind}`} />{k.label}</span>
                      <b>{k.count}</b>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="empty-note">Chưa có phân công</p>
            )}
          </section>
        </div>

        <div className="stack-col">
          <section className="panel">
            <div className="panel-head">
              <h2>Mốc trễ hoặc đến trong 14 ngày</h2>
              <span className={`count-pill${soon.some(p => p.steps[0].state === 'late') ? ' bad' : ''}`}>{soon.reduce((n, p) => n + p.steps.length, 0)}</span>
            </div>
            {soon.length ? <ul className="list" tabIndex={0} aria-label="Mốc trễ hoặc đến trong 14 ngày">{soon.map(p => (
              <li key={p.id} data-project={p.id} className="soon">
                <div><button type="button" className="link" onClick={() => show(p.id)}>{p.company}</button> <small>{name(p.tech)}</small></div>
                {p.steps.map(s => <div key={s.key} className="soon-step"><span>{s.name}</span><span className={s.state === 'late' ? 'tag bad' : 'tag'}>{leftText(s.plan, now)}</span></div>)}
              </li>
            ))}</ul> : <p className="empty-note">Không có</p>}
          </section>

          {waiting.length > 0 && <section className="panel">
            <div className="panel-head">
              <h2>Đang chờ</h2>
              <span className="count-pill">{waiting.length}</span>
            </div>
            <ul className="list">{waiting.map(p => (
              <li key={p.id} data-project={p.id}>
                <div><button type="button" className="link" onClick={() => show(p.id)}>{p.company}</button><small>{p.who}, {name(p.tech)}{L.missingData(p) > 0 && `, thiếu ${L.missingData(p)} số liệu`}</small></div>
                <span className="tag wait">{p.days} ngày</span>
              </li>
            ))}</ul>
          </section>}

          <section className="panel">
            <div className="panel-head">
              <h2>Trùng lịch</h2>
              <span className={`count-pill${clashes.length ? ' bad' : ''}`}>{clashes.length}</span>
            </div>
            {clashes.length ? <ul className="list">{clashes.slice(0, 8).map(c => (
              <li data-person={c.person} key={c.person + c.date}>
                <div><button type="button" className="link" onClick={() => day(c.person, c.date)}>{name(c.person)}</button><small>{REASON[c.reason]}</small></div>
                <span className="tag bad">{wd(c.date)} {dm(c.date)}</span>
              </li>
            ))}</ul> : <p className="empty-note">Không có</p>}
            {clashes.length > 8 && <p className="hint">Còn {clashes.length - 8} lượt khác</p>}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Hôm nay, {wd(now)} {dm(now)}</h2>
              <span className="count-pill">{todayWork.length}</span>
            </div>
            {todayWork.length ? <ul className="list">{todayWork.map(a => (
              <li data-person={a.person} key={a.id}>
                <div><button type="button" className="link" onClick={() => day(a.person, a.date)}>{name(a.person)}</button><small>{L.isTrip(a) ? db.trips.find(t => t.id === L.tripId(a))?.title : company(a.project)}</small></div>
                <span className={'tag k-' + a.kind}>{L.KINDS[a.kind].label}</span>
              </li>
            ))}</ul> : <p className="empty-note">Chưa có lịch</p>}
          </section>
        </div>
      </div>
    </>
  );
}
