import { useState } from 'react';
import { assign, editProject } from '../actions';
import { useKept } from '../kept';
import * as L from '../logic';
import { during, labelOf, spanOf, type Period } from '../period';
import { useAccess, useStore } from '../store';
import { allStages, hueOf, inText, inUnit, isMine, isOver, jobName, nearOf, roleOr, settingsOf, stageName, stageTone, stepLook, waitName, workName, worksOf } from '../settings';
import { isTask, leadsIn } from '../units';
import type { Assignment, Kind, Stage } from '../types';
import { briefName, dm, wd } from '../ui';
import { Ahead } from './Ahead';
import { PeriodPicker } from './PeriodPicker';
import { Team } from './Team';
import { useUnit } from './UnitPick';
import { Work } from './Work';

const REASON = {
  work: 'Có hai việc không làm cùng ngày được',
  duty: 'Chấm công không khớp lịch',
  shift: 'Ghi hai nơi trong cùng một buổi',
};

const STAGE_COLOR: Record<Stage, string> = {
  sap: '#8fa3e8',
  lam: '#2f5ef0',
  viet: '#2ea872',
  duyet: '#8d6fe0',
  tamdung: '#e5a317',
  xong: '#8f98b2',
};

export function Overview() {
  const { db, others } = useStore();
  const { sees, me } = useAccess();
  /** Ngày đang chọn trên dải 5 tuần, rỗng là xem mọi việc. */
  const [day, setDay] = useState('');
  // Nhân viên mở lên là thấy việc của mình trước, người quản lý thì thấy của mọi người.
  const [picked, setWho] = useKept('tong-quan/ai', me), who = picked === me || db.people.some(p => p.id === picked) ? picked : '';
  const [unit, setUnit] = useUnit('tong-quan/bo-phan'), staff = who ? [who] : unit ? db.people.filter(p => inUnit(settingsOf(db), p, unit)).map(p => p.id) : [];
  /** null là số liệu của hiện tại. */
  const [period, setPeriod] = useKept<Period | null>('tong-quan/thoi-gian', null);
  const now = L.today(), span = period && spanOf(period);
  const weekStart = L.monday(now);
  const weekEnd = L.addDays(weekStart, 6);
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? 'Chưa phân công';

  const show = (id: string) => { const p = db.projects.find(x => x.id === id); if (p) editProject(p); };
  const plan = (person: string, date: string) => assign({ people: [person], from: date, to: date });

  const set = settingsOf(db), open = db.projects.filter(p => L.isOpen(p) && (!me || isMine(set, p, me)));
  const due = open.filter(p => L.deadlineState(p, now, set));
  const behind = open.filter(p => L.dueSteps(db, p, now, -1).some(x => !me || isTask(set, p, x, me))).length;
  const late = due.filter(p => L.dueOf(p, set) < now).length;
  const dueSoon = due.length - late;
  const waiting = open.flatMap(p => { const days = L.waited(p, now); return days === null || !p.waiting ? [] : [{ ...p, who: waitName(set, p.waiting), days }]; }).sort((a, b) => b.days - a.days);
  const clashes = L.conflicts(db).filter(c => c.date >= weekStart && (!me || c.person === me));

  /** Tên của một việc trong lượt trùng: dự án, không có thì tên chuyến, cuối cùng là loại việc. */
  const called = (a: Assignment) => briefName((db.projects.find(p => p.id === a.project) ?? others.find(p => p.id === a.project))?.company
    || (L.isTrip(a) && db.trips.find(t => t.id === L.tripId(a))?.title) || workName(set, a));

  /** Phần cuối của liên kết sang trang Dự án, để danh sách mở ra cùng khoảng thời gian với biểu đồ. */
  const within = period ? `/${period.unit}.${period.at}` : '';
  const inPeriod = span ? db.projects.filter(p => during(db, p, span, now)) : db.projects;
  const load = db.people.filter(p => p.dept === 'KT' && p.active && sees(p.id))
    .map(p => ({ ...p, n: span ? inPeriod.filter(x => leadsIn(set, x, 'KT').includes(p.id)).length : L.openCount(db, p.id) })).sort((a, b) => b.n - a.n);
  // Mức tối đa là số dự án cùng lúc, nên không so với tổng của cả tháng hay cả năm.
  const s = span ? { ...set, max: 0 } : set;
  const max = Math.max(s.max + 2, ...load.map(p => p.n));
  const gap = Math.max(2, Math.ceil(max / 6));
  const ticks = Array.from({ length: Math.floor(max / gap) + 1 }, (_, i) => i * gap).filter(t => t === 0 || !s.max || Math.abs(t - s.max) >= gap);
  if (s.max) ticks.push(s.max);
  if (max - Math.max(...ticks) >= gap / 2) ticks.push(max);
  ticks.sort((x, y) => x - y);

  // Số dự án theo giai đoạn
  const stageCounts = allStages(set).map(s => ({
    stage: s,
    label: stageName(set, s),
    count: inPeriod.filter(p => L.stageOf(db, p, now) === s).length,
  })).filter(item => item.count > 0);
  const totalProjects = inPeriod.length;
  const mostStage = Math.max(1, ...stageCounts.map(x => x.count));

  // Phân bổ lượt phân công trong khoảng đang xem theo loại việc
  const mix = span ?? { start: weekStart, end: weekEnd };
  const placed = L.withTrips(db).assignments, weekAssignments = [...placed, ...L.surveyWork(db.projects, placed, db.trips, mix.start, mix.end, set)].filter(a => a.date >= mix.start && a.date <= mix.end);
  const names = [...(Object.keys(L.KINDS) as Kind[]).map(k => jobName(set, k)), ...worksOf(set).map(w => w.name)], order = (x: string) => (names.indexOf(x) + 1 || 99);
  const kindCounts = [...L.groupBy(weekAssignments, a => workName(set, a))].map(([label, list]) => {
    const kind = (Object.keys(L.KINDS) as Kind[]).find(k => jobName(set, k) === label), own = kind ? undefined : worksOf(set).find(w => w.name === label);
    // Chuyến nhiều loại việc, hoặc chỉ gắn vào mốc, thì cùng màu với trên Lịch.
    const step = stepLook(set, { key: list[0].step ?? '' }), tone = own ? hueOf(own) : kind ? 0 : step.name === label ? step.color : label.includes(' + ') ? 'many' : 0;
    return { kind: label, look: tone ? `mix-own w-${tone}` : `mix-k-${kind ?? list[0].kind}`, label, count: list.length };
  }).sort((a, b) => order(a.label) - order(b.label));
  const totalWeekWork = weekAssignments.length;

  const overCount = load.filter(p => isOver(s, p.n)).length;

  // Nhân viên thấy việc phải làm trước, dải 5 tuần nằm dưới. Bấm một ngày ở dải thì kéo lại danh sách việc cho thấy kết quả.
  const pick = (d: string) => { setDay(d); if (me) requestAnimationFrame(() => document.querySelector('.work')?.scrollIntoView({ block: 'nearest' })); };
  const ahead = <Ahead staff={staff} day={day} onDay={pick} />;
  const side = !me || waiting.length > 0 || clashes.length > 0;

  return (
    <>
      <div className="stats">
        {([[open.length, 'dự án chưa kết thúc', '#du-an/open', ''], [behind, 'dự án có mốc trễ', '#du-an/behind', 'bad'],
          [late, 'quá hạn hợp đồng', '#du-an/late', 'bad'], [dueSoon, `đến hạn trong ${nearOf(set)} ngày`, '#du-an/near', ''],
          [waiting.length, 'dự án đang chờ', '#du-an/waiting', ''], [clashes.length, 'lượt trùng lịch', '#dieu-phoi', 'bad']] as const).map(([n, label, to, tone]) => (
          <a key={label} href={me && to.startsWith('#du-an') ? `${to}/${me}` : to} className={n ? tone || undefined : 'zero'}><b>{n}</b><span>{label}</span></a>
        ))}
      </div>

      {!me && ahead}

      <div className={side ? 'cols follow' : 'cols solo'}>
        <Work who={who} onWho={setWho} unit={unit} onUnit={u => { setUnit(u); if (who !== me && !db.people.some(p => p.id === who && inUnit(set, p, u))) setWho(''); }} staff={staff} day={day} onDay={setDay} />
        {side && <div className="stack-col">
          {!me && <Team />}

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

          {clashes.length > 0 && <section className="panel">
            <div className="panel-head">
              <h2>Trùng lịch</h2>
              <span className="count-pill bad">{clashes.length}</span>
            </div>
            <ul className="list">{clashes.slice(0, 8).map(c => (
              <li data-person={c.person} key={c.person + c.date}>
                <div><button type="button" className="link" onClick={() => plan(c.person, c.date)}>{name(c.person)}</button><small title={REASON[c.reason]}>{[...new Set(c.works.map(called))].join(', ') || REASON[c.reason]}</small></div>
                <span className="tag bad">{wd(c.date)} {dm(c.date)}</span>
              </li>
            ))}</ul>
            {clashes.length > 8 && <p className="hint">Còn {clashes.length - 8} lượt khác</p>}
          </section>}
        </div>}
      </div>
      {me && ahead}

      {!me && <><div className="view-row charts-head">
        <h2>Biểu đồ</h2>
        <PeriodPicker none="Hiện tại" units={['thang', 'quy', 'nam']} value={period} onChange={setPeriod} />
      </div>
      <div className="charts">
        <section className="panel">
          <div className="panel-head">
            <h2>{roleOr(set, 'KT', '') ? `Số dự án mỗi ${inText(roleOr(set, 'KT', ''))}` : period ? 'Số dự án mỗi người phụ trách' : 'Số dự án mỗi người đang phụ trách'}</h2>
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
                  <a className="load-name" title={p.name} href={`#du-an/${period ? 'da-phu-trach' : 'lam-bao-cao'}/${p.id}${within}`}>{p.name}</a>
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
            <h2>Số dự án theo giai đoạn</h2>
            <span className="count-pill">{totalProjects} dự án</span>
          </div>
          <ul className="load stages">
            {stageCounts.map(x => (
              <li key={x.stage}>
                <a className="load-name" href={`#du-an/${x.stage}${period ? '/' : ''}${within}`}>{x.label}</a>
                <span className="track" role="img" aria-label={`${x.label}: ${x.count} trên ${totalProjects} dự án`}><i style={{ width: `${(x.count / mostStage) * 100}%`, background: STAGE_COLOR[stageTone(x.stage)] }} /></span>
                <span className="load-val"><small>{Math.round((x.count / totalProjects) * 100)}%</small><b>{x.count}</b></span>
              </li>
            ))}
          </ul>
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
                    className={k.look}
                    style={{ width: `${(k.count / totalWeekWork) * 100}%` }}
                    title={`${k.label}: ${k.count} lượt (${Math.round((k.count / totalWeekWork) * 100)}%)`}
                  />
                ))}
              </div>
              <div className="mix-grid">
                {kindCounts.map(k => (
                  <div key={k.kind} className="mix-item">
                    <span className="label"><i className={k.look} />{k.label}</span>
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
      </>}
    </>
  );
}
