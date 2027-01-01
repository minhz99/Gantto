import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react';
import '../gantt.css';
import { workMenu } from '../actions';
import { extraOf, plain } from '../customers';
import * as L from '../logic';
import { during, type Span } from '../period';
import { openMenu } from '../menu';
import { inUnit, lookOf, roleOr, settingsOf, workName } from '../settings';
import { stepHue } from '../stepcolor';
import { useAccess, useStore } from '../store';
import { dayOf, fit, num } from '../timeline';
import type { Assignment, Project } from '../types';
import { takesPart } from '../track';
import { dm, dmy, wd } from '../ui';
import { ProjectForm } from './ProjectForm';
import type { ViewProps } from './Schedule';
import { TimeBar, TimeGrid, TimeHead, usePan, useSpanView, useWheel, useWidth } from './TimeBar';

/** Kéo và co giãn thời gian như biểu đồ Tiến độ dự án. `span` là tháng, quý, năm đang chọn, null là mọi thời gian. */
export function ByProject({ span, find = '', unit = '', open, tools }: Pick<ViewProps, 'find' | 'unit' | 'open'> & { span: Span | null; tools: ReactNode }) {
  const { db } = useStore();
  const access = useAccess();
  const [shown, setShown] = useState<string[]>([]);
  const [edit, setEdit] = useState<Project | null>(null);
  const now = L.today(), today = num(now), s = settingsOf(db), hue = stepHue(s), words = plain(find.trim());
  const { home, view, setChosen, spanKey } = useSpanView('dieu-phoi/khung', span, today);
  const head = useRef<HTMLDivElement>(null), width = useWidth(head, 900);
  useWheel(head, view, setChosen);
  const pan = usePan(view, width, setChosen);
  const day = width / view.days, px = (n: number) => (n - view.at) * day;

  // Không phụ thuộc khung đang xem, để kéo cho mượt.
  const { bad, work } = useMemo(() => {
    const assigned = L.withTrips(db).assignments.filter(a => a.project);
    return { bad: new Set(L.conflicts(db).map(c => c.person + c.date)), work: L.groupBy([...assigned, ...L.surveyWork(db.projects, assigned, db.trips, '1000-01-01', '9000-01-01', settingsOf(db))], a => a.project) };
  }, [db]);
  // Kéo thời gian không làm đổi danh sách dự án, chỉ chọn tháng, quý, năm mới lọc.
  const rows = useMemo(() => db.projects
    .filter(p => (span ? during(db, p, span, now) : L.isOpen(p)) && plain(p.company).includes(words)
      && (!unit || db.people.some(x => inUnit(s, x, unit) && (takesPart(p, x.id) || work.get(p.id)?.some(a => a.person === x.id)))))
    .map(p => ({ ...p, due: L.dueOf(p, s), steps: L.steps(db, p, now) }))
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9')),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [db, spanKey, words, unit, now]);
  const person = (id: string) => db.people.find(p => p.id === id)?.name ?? '';
  const datesOf = (p: (typeof rows)[number]) => [p.signed, p.due, ...p.steps.flatMap(x => [x.from, x.plan, x.done]), ...(work.get(p.id) ?? []).map(a => a.date)].filter(Boolean).map(num);
  const dates = rows.flatMap(datesOf), lo = dates.reduce((a, b) => Math.min(a, b), today - 60) - 14, hi = dates.reduce((a, b) => Math.max(a, b), today + 120) + 30;
  /** Đưa khung tới giữa thời gian của dự án. */
  const goTo = (at: number[]) => { const from = Math.min(...at), n = Math.max(...at) - from; setChosen(fit({ at: from - Math.max(7, n * 0.08), days: Math.max(60, n * 1.25) })); };

  // Gộp theo ngày: mỗi ngày một ô, ghi số người.
  const blocks = (p: Project, list: Assignment[], click: (date: string, items: Assignment[]) => void) =>
    [...L.groupBy(list.filter(a => px(num(a.date) + 1) > 0 && px(num(a.date)) < width), a => a.date)].map(([date, items]) => {
      const people = new Set(items.map(a => a.person));
      const clash = items.some(a => bad.has(a.person + date));
      const said = `${wd(date)} ${dm(date)}: ${items.map(a => `${person(a.person)} (${workName(s, a).toLowerCase()})`).join(', ')}${clash ? '. Trùng lịch' : ''}`;
      return (
        <button type="button" key={date} className={`block ${lookOf(s, items[0])}${clash ? ' clash' : ''}${items.every(L.isSurvey) ? ' auto' : ''}`} title={said} aria-label={said}
          style={{ left: px(num(date)), width: Math.max(4, day) }} onClick={() => click(date, items)}
          onContextMenu={e => openMenu(e, `${p.company}, ${wd(date)} ${dm(date)}`, workMenu(db, access, db.projects.find(x => x.id === p.id)!, date, items.filter(a => !L.isSurvey(a) && !L.isTrip(a))))}>
          {day >= 18 && people.size}
        </button>
      );
    });
  const nowLine = today >= view.at && today <= view.at + view.days && <i className="nowline" style={{ left: px(today + 0.5) }} />;

  return (
    <>
    <TimeBar all={{ at: lo, days: hi - lo }} view={view} home={home} onChange={setChosen}>{tools}</TimeBar>
    <div className="scroll" tabIndex={0} role="region" aria-label="Biểu đồ tiến độ dự án">
      <div className="gantt pan" style={{ minWidth: __WEB__ ? undefined : 860 }} {...pan}>
        <div className="grow ghead">
          <div className="gname">Dự án</div>
          <TimeHead at={head} view={view} width={width} />
        </div>
        <TimeGrid view={view} width={width} />
        {rows.map(p => {
          const all = work.get(p.id) ?? [], isShown = shown.includes(p.id);
          const from = Math.max(0, px(num(p.signed || now))), to = Math.min(width, px(num(p.due || now) + 1));
          const state = L.deadlineState(p, now, s);
          const midSteps = p.steps.filter(s => !L.isEdge(s)), marks = midSteps.map(s => ({ ...s, at: s.done || s.plan })).filter(s => s.at);
          const midDone = midSteps.filter(s => s.state === 'done').length;
          const team = db.people.filter(x => all.some(a => a.person === x.id));
          const at = datesOf(p), first = Math.min(...at), last = Math.max(...at);
          const out = !at.length ? '' : last + 1 <= view.at ? `‹ Đến ${dmy(dayOf(last))}` : first >= view.at + view.days ? `Từ ${dmy(dayOf(first))} ›` : '';
          return (
            <Fragment key={p.id}>
              <div className="grow" data-project={p.id}>
                <div className="gname">
                  <button type="button" className="expand" aria-expanded={isShown} aria-label={`Thành viên của ${[p.company, extraOf(db, p)].filter(Boolean).join(' ')}`}
                    onClick={() => setShown(isShown ? shown.filter(x => x !== p.id) : [...shown, p.id])}>{isShown ? '−' : '+'}</button>
                  <div><button type="button" className="link" onClick={() => setEdit(db.projects.find(x => x.id === p.id) ?? null)}>{p.company}</button>{extraOf(db, p) && <small>{extraOf(db, p)}</small>}
                    <div className="gmeta">
                      <span className={state === 'qua' ? 'red' : ''}>{p.status === 'tamdung' && 'Tạm dừng. '}{p.due ? `${state === 'qua' ? 'Quá hạn' : 'Hạn'} ${dmy(p.due)}` : 'Chưa có thời hạn'}</span>
                      {midSteps.length > 0 && <span className="done-pill">{midDone}/{midSteps.length} mốc</span>}
                    </div></div>
                </div>
                <div className="gtrack">
                  {p.signed && p.due && from < to && <i className={'gbar' + (state === 'qua' ? ' late' : '')} style={{ left: from, width: to - from }} />}
                  {nowLine}
                  {blocks(p, all, date => open({ people: [], from: date, to: date, project: p.id }))}
                  {marks.map(s => <i key={s.key} className={`mark c-${hue(s)} ${s.state}`} style={{ left: px(num(s.at) + 0.5) }}
                    role="img" aria-label={`${s.name} ${dmy(s.at)}`} title={`${s.name}: ${s.done ? 'xong' : 'dự kiến'} ${dmy(s.at)}`} />)}
                  {p.due && <i className={'due' + (state === 'qua' ? ' late' : '')} title={`Thời hạn ${dmy(p.due)}`} style={{ left: px(num(p.due) + 1) }} />}
                  {out && <button type="button" className={'pg-out link' + (out.startsWith('‹') ? '' : ' after')} onClick={() => goTo(at)}>{out}</button>}
                </div>
              </div>
              {isShown && team.map(x => (
                <div className="grow member" key={x.id} data-person={x.id}>
                  <div className="gname">{x.name}{x.id === p.tech && <small>{roleOr(settingsOf(db), 'KT', 'Phụ trách')}</small>}</div>
                  <div className="gtrack">
                    {nowLine}
                    {blocks(p, all.filter(a => a.person === x.id), date => open({ people: [x.id], from: date, to: date }))}
                  </div>
                </div>
              ))}
              {isShown && !team.length && <div className="grow member"><div className="gname">Chưa có ai</div><div className="gtrack" /></div>}
            </Fragment>
          );
        })}
        {!rows.length && <p className="empty-note">{words || unit ? 'Không có dự án nào khớp' : db.projects.length ? 'Không có dự án nào trong khoảng này' : 'Chưa có dự án nào'}</p>}
      </div>
    </div>
    {edit && <ProjectForm key={edit.id} initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
