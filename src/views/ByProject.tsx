import { Fragment, useState } from 'react';
import { workMenu } from '../actions';
import * as L from '../logic';
import { during } from '../period';
import { openMenu } from '../menu';
import { lookOf, settingsOf, workName } from '../settings';
import { useAccess, useStore } from '../store';
import type { Assignment, Project } from '../types';
import { dm, dmy, wd } from '../ui';
import { ProjectForm } from './ProjectForm';
import type { ViewProps } from './Schedule';

export function ByProject({ span: { start, end: last }, find = '', open }: ViewProps) {
  const { db } = useStore();
  const access = useAccess();
  const [shown, setShown] = useState<string[]>([]);
  const [edit, setEdit] = useState<Project | null>(null);
  const now = L.today(), s = settingsOf(db);
  const n = L.diffDays(start, last) + 1, words = find.trim().toLowerCase();
  /** Đến 2 tuần thì chia theo ngày, đến 1 quý thì theo tuần, xa hơn thì theo tháng. */
  const scale = n <= 14 ? 'day' : n <= 92 ? 'week' : 'month';
  const pct = (days: number) => `${(days / n) * 100}%`;
  const person = (id: string) => db.people.find(p => p.id === id)?.name ?? '';
  const bad = new Set(L.conflicts(db).map(c => c.person + c.date));
  const assigned = L.withTrips(db).assignments.filter(a => a.project && a.date >= start && a.date <= last);
  const inRange = [...assigned, ...L.surveyWork(db.projects, assigned, start, last, s)];
  const rows = db.projects
    .filter(p => during(db, p, { start, end: last }, now) && p.company.toLowerCase().includes(words))
    .map(p => ({ ...p, due: L.dueOf(p, s) }))
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const ticks = L.range(start, last).filter(d => (scale === 'day' ? true : scale === 'week' ? L.weekday(d) === 1 : d.endsWith('-01')));

  // Gộp theo ngày: mỗi ngày một ô, ghi số người.
  const blocks = (p: Project, list: Assignment[], click: (date: string, items: Assignment[]) => void) =>
    [...new Set(list.map(a => a.date))].map(date => {
      const items = list.filter(a => a.date === date);
      const people = new Set(items.map(a => a.person));
      const clash = items.some(a => bad.has(a.person + date));
      const said = `${wd(date)} ${dm(date)}: ${items.map(a => `${person(a.person)} (${workName(s, a).toLowerCase()})`).join(', ')}${clash ? '. Trùng lịch' : ''}`;
      return (
        <button type="button" key={date} className={`block ${lookOf(s, items[0])}${clash ? ' clash' : ''}${items.every(L.isSurvey) ? ' auto' : ''}`} title={said} aria-label={said}
          style={{ left: pct(L.diffDays(start, date)), width: scale === 'month' ? `max(4px, ${pct(1)})` : pct(1) }} onClick={() => click(date, items)}
          onContextMenu={e => openMenu(e, `${p.company}, ${wd(date)} ${dm(date)}`, workMenu(db, access, p, date, items.filter(a => !L.isSurvey(a) && !L.isTrip(a))))}>
          {n <= 31 && people.size}
        </button>
      );
    });
  const nowInRange = now >= start && now <= last;
  const nowPct = pct(L.diffDays(start, now) + 0.5);
  const nowLine = nowInRange && <i className="nowline" style={{ left: nowPct }} />;
  // Bỏ nhãn ngày nằm gần nhãn "Hôm nay" để hai chữ không đè nhau.
  const underBadge = (d: string) => nowInRange && L.diffDays(d, now) <= n / 13 && L.diffDays(now, d) <= n / 26;
  /** Vạch dọc nằm đúng ở các nhãn ngày. */
  const lines = ticks.map(d => <i key={d} className="gline" style={{ left: pct(L.diffDays(start, d)) }} />);

  return (
    <div className="scroll" tabIndex={0} role="region" aria-label="Biểu đồ tiến độ dự án">
      <div className="gantt" style={{ minWidth: n > 31 ? 1000 : n > 14 ? 860 : 720 }}>
        <div className="grow ghead">
          <div className="gname">Dự án</div>
          <div className="gtrack">
            {ticks.filter(d => !underBadge(d)).map(d => <span key={d} style={{ left: pct(L.diffDays(start, d)) }}>{scale === 'day' ? `${wd(d)} ${d.slice(8)}` : scale === 'week' ? dm(d) : `T${Number(d.slice(5, 7))}`}</span>)}
            {nowInRange && <b className="today-badge" style={{ left: nowPct }}>Hôm nay</b>}
          </div>
        </div>
        {rows.map(p => {
          const work = inRange.filter(a => a.project === p.id);
          const isShown = shown.includes(p.id);
          const from = p.signed && p.signed > start ? p.signed : start;
          const to = p.due && p.due < last ? p.due : last;
          const bar = p.signed && p.due && from <= to;
          const state = L.deadlineState(p, now, s);
          const allSteps = L.steps(db, p, now);
          const marks = allSteps.filter(s => !L.isEdge(s))
            .map(s => ({ ...s, at: s.done || s.plan })).filter(s => s.at >= start && s.at <= last);
          const midSteps = allSteps.filter(s => !L.isEdge(s));
          const midDone = midSteps.filter(s => s.state === 'done').length;
          const team = db.people.filter(x => work.some(a => a.person === x.id));
          return (
            <Fragment key={p.id}>
              <div className="grow" data-project={p.id}>
                <div className="gname">
                  <button type="button" className="expand" aria-expanded={isShown} aria-label={`Thành viên của ${p.company}`}
                    onClick={() => setShown(isShown ? shown.filter(x => x !== p.id) : [...shown, p.id])}>{isShown ? '−' : '+'}</button>
                  <div><button type="button" className="link" onClick={() => setEdit(db.projects.find(x => x.id === p.id) ?? null)}>{p.company}</button>
                    <div className="gmeta">
                      <span className={state === 'qua' ? 'red' : ''}>{p.status === 'tamdung' && 'Tạm dừng. '}{p.due ? `${state === 'qua' ? 'Quá hạn' : 'Hạn'} ${dmy(p.due)}` : 'Chưa có thời hạn'}</span>
                      {midSteps.length > 0 && <span className="done-pill">{midDone}/{midSteps.length} mốc</span>}
                    </div></div>
                </div>
                <div className="gtrack">
                  {lines}
                  {bar && <i className={'gbar' + (state === 'qua' ? ' late' : '')} style={{ left: pct(L.diffDays(start, from)), width: pct(L.diffDays(from, to) + 1) }} />}
                  {nowLine}
                  {blocks(p, work, date => open({ people: [], from: date, to: date, project: p.id }))}
                  {marks.map(s => <i key={s.key} className={'mark ' + s.state} style={{ left: pct(L.diffDays(start, s.at) + 0.5) }}
                    role="img" aria-label={`${s.name} ${dmy(s.at)}`} title={`${s.name}: ${s.done ? 'xong' : 'dự kiến'} ${dmy(s.at)}`} />)}
                  {p.due >= start && p.due <= last && <i className={'due' + (state === 'qua' ? ' late' : '')} title={`Thời hạn ${dmy(p.due)}`} style={{ left: pct(L.diffDays(start, p.due) + 1) }} />}
                </div>
              </div>
              {isShown && team.map(x => (
                <div className="grow member" key={x.id} data-person={x.id}>
                  <div className="gname">{x.name}{x.id === p.tech && <small>Phụ trách</small>}</div>
                  <div className="gtrack">
                    {lines}{nowLine}
                    {blocks(p, work.filter(a => a.person === x.id), date => open({ people: [x.id], from: date, to: date }))}
                  </div>
                </div>
              ))}
              {isShown && !team.length && <div className="grow member"><div className="gname">Chưa có ai trong khoảng này</div><div className="gtrack">{lines}</div></div>}
            </Fragment>
          );
        })}
        {!rows.length && <p className="empty-note">Không có dự án nào trong khoảng này</p>}
      </div>
      {edit && <ProjectForm key={edit.id} initial={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
