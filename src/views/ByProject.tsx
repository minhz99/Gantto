import { Fragment, useState } from 'react';
import { workMenu } from '../actions';
import * as L from '../logic';
import { openMenu } from '../menu';
import { useAccess, useStore } from '../store';
import type { Assignment, Project } from '../types';
import { dm, dmy, wd } from '../ui';
import { ProjectForm } from './ProjectForm';
import type { ViewProps } from './Schedule';

export function ByProject({ start, weeks, open }: ViewProps) {
  const { db } = useStore();
  const access = useAccess();
  const [shown, setShown] = useState<string[]>([]);
  const [edit, setEdit] = useState<Project | null>(null);
  const now = L.today();
  const n = weeks * 7;
  const last = L.addDays(start, n - 1);
  const pct = (days: number) => `${(days / n) * 100}%`;
  const person = (id: string) => db.people.find(p => p.id === id)?.name ?? '';
  const bad = new Set(L.conflicts(db).map(c => c.person + c.date));
  const inRange = db.assignments.filter(a => a.project && a.date >= start && a.date <= last);
  const rows = db.projects
    .filter(p => L.isOpen(p) || inRange.some(a => a.project === p.id))
    .map(p => ({ ...p, due: L.dueOf(p) }))
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const ticks = L.range(start, last).filter(d => weeks <= 2 || L.weekday(d) === 1);

  // Gộp theo ngày: mỗi ngày một ô, ghi số người.
  const blocks = (p: Project, list: Assignment[], click: (date: string, items: Assignment[]) => void) =>
    [...new Set(list.map(a => a.date))].map(date => {
      const items = list.filter(a => a.date === date);
      const people = new Set(items.map(a => a.person));
      const clash = items.some(a => bad.has(a.person + date));
      const said = `${wd(date)} ${dm(date)}: ${items.map(a => `${person(a.person)} (${L.KINDS[a.kind].label.toLowerCase()})`).join(', ')}${clash ? '. Trùng lịch' : ''}`;
      return (
        <button type="button" key={date} className={`block k-${items[0].kind}${clash ? ' clash' : ''}`} title={said} aria-label={said}
          style={{ left: pct(L.diffDays(start, date)), width: pct(1) }} onClick={() => click(date, items)}
          onContextMenu={e => openMenu(e, `${p.company}, ${wd(date)} ${dm(date)}`, workMenu(db, access, p, date, items))}>
          {weeks <= 4 && people.size}
        </button>
      );
    });
  const nowInRange = now >= start && now <= last;
  const nowPct = pct(L.diffDays(start, now) + 0.5);
  const nowLine = nowInRange && <i className="nowline" style={{ left: nowPct }} />;
  // Bỏ nhãn ngày nằm ngay dưới nhãn "Hôm nay" để hai chữ không đè nhau.
  const underBadge = (d: string) => nowInRange && d <= now && L.diffDays(d, now) + 0.5 <= (weeks * 7) / 26;
  const grid = { backgroundSize: `${pct(weeks <= 2 ? 1 : 7)} 100%` };

  return (
    <div className="scroll" tabIndex={0} role="region" aria-label="Biểu đồ tiến độ dự án">
      <div className="gantt" style={{ minWidth: weeks > 4 ? 1000 : weeks > 2 ? 860 : 720 }}>
        <div className="grow ghead">
          <div className="gname">Dự án</div>
          <div className="gtrack">
            {ticks.filter(d => !underBadge(d)).map(d => <span key={d} style={{ left: pct(L.diffDays(start, d)) }}>{weeks <= 2 ? `${wd(d)} ${d.slice(8)}` : dm(d)}</span>)}
            {nowInRange && <b className="today-badge" style={{ left: nowPct }}>Hôm nay</b>}
          </div>
        </div>
        {rows.map(p => {
          const work = inRange.filter(a => a.project === p.id);
          const isShown = shown.includes(p.id);
          const from = p.signed && p.signed > start ? p.signed : start;
          const to = p.due && p.due < last ? p.due : last;
          const bar = p.signed && p.due && from <= to;
          const state = L.deadlineState(p, now);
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
                <div className="gtrack" style={grid}>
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
                  <div className="gtrack" style={grid}>
                    {nowLine}
                    {blocks(p, work.filter(a => a.person === x.id), date => open({ people: [x.id], from: date, to: date }))}
                  </div>
                </div>
              ))}
              {isShown && !team.length && <div className="grow member"><div className="gname">Chưa có ai trong khoảng này</div><div className="gtrack" style={grid} /></div>}
            </Fragment>
          );
        })}
      </div>
      {edit && <ProjectForm key={edit.id} initial={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
