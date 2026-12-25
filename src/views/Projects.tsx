import { useMemo, useState } from 'react';
import * as L from '../logic';
import { during, spanOf, type Period } from '../period';
import { useAccess, useStore } from '../store';
import { newSteps, settingsOf } from '../settings';
import type { Db, Project, Stage } from '../types';
import { dmy } from '../ui';
import { Board } from './Board';
import { Gantt } from './Gantt';
import { PeriodPicker } from './PeriodPicker';
import { ProjectForm } from './ProjectForm';

type View = 'gantt' | 'board' | 'table';
const VIEWS: [View, string][] = [['gantt', 'Tiến độ dự án'], ['board', 'Việc từng người'], ['table', 'Bảng']];
/** Dự án kèm những gì suy ra từ mốc và lịch, để các góc nhìn không phải tính lại. */
export interface Row extends Project { stage: Stage; steps: L.Step[]; next?: L.Step }

/** Gấp nhất ở trên: xếp theo mốc kế tiếp, dự án tạm dừng và đã xong xuống cuối. */
export function rowsOf(db: Db, now: string): Row[] {
  const key = (r: Row) => (r.stage === 'xong' ? '3' : r.stage === 'tamdung' ? '2' : r.next?.plan ? '0' + r.next.plan : '1');
  return db.projects.map((p): Row => {
    const steps = L.steps(db, p, now);
    return { ...p, steps, next: L.nextStep(steps), stage: L.stageOf(db, p, now) };
  }).sort((a, b) => key(a).localeCompare(key(b)));
}

type Filter = '' | 'open' | 'late' | 'near' | Stage;

export function Projects() {
  const { db } = useStore();
  const access = useAccess();
  const [view, setView] = useState<View>('gantt');
  const [q, setQ] = useState('');
  // Trang Tổng quan mở trang này kèm bộ lọc: #du-an/<giai đoạn>/<người>.
  const [, asked = '', askedPerson = ''] = location.hash.split('/');
  const [stage, setStage] = useState<Filter>(() => (asked in L.STAGE || asked === 'late' || asked === 'near' ? asked as Filter : 'open'));
  const [person, setPerson] = useState(askedPerson);
  const [period, setPeriod] = useState<Period | null>(null);
  const [sort, setSort] = useState<{ by: number; down: boolean } | null>(null);
  const [edit, setEdit] = useState<Project | null>(null);
  const now = L.today();
  // Thứ tự chỉ tính lại khi bấm "Làm mới" hoặc đổi góc nhìn, để dự án không nhảy chỗ lúc đang xem hay sửa. Dự án vừa thêm nằm trên cùng.
  const [fresh, setFresh] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const order = useMemo(() => new Map(rowsOf(db, now).map((r, i) => [r.id, i])), [fresh, view]);
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? '';
  const words = q.trim().toLowerCase(), span = period && spanOf(period);
  const rows = rowsOf(db, now)
    .sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1))
    .filter(p => (stage === '' || (stage === 'open' ? p.stage !== 'xong' : stage === 'late' || stage === 'near' ? L.isOpen(p) && L.deadlineState(p, now) === (stage === 'late' ? 'qua' : 'sap') : p.stage === stage))
      && (!span || during(db, p, span, now))
      && (!person || p.tech === person || p.sales === person || p.helpers.includes(person) || L.withTrips(db).assignments.some(a => a.project === p.id && a.person === person))
      && (!words || `${p.company} ${p.industry}`.toLowerCase().includes(words)));
  // Bảng: bấm tên cột để xếp, bấm lần nữa để đảo chiều. Ô trống luôn nằm cuối.
  const cols: [string, (r: Row) => string][] = [['Công ty', r => r.company], ['Loại', r => r.type], ['Giai đoạn', r => String(Object.keys(L.STAGE).indexOf(r.stage))],
    [settingsOf(db).tech, r => name(r.tech)], [settingsOf(db).sales, r => name(r.sales)], ['Ngày ký hợp đồng', r => r.signed], ['Thời hạn', r => L.dueOf(r)]];
  const sorted = !sort ? rows : [...rows].sort((a, b) => {
    const x = cols[sort.by][1](a), y = cols[sort.by][1](b);
    return !x || !y ? Number(!x) - Number(!y) : x.localeCompare(y, 'vi') * (sort.down ? -1 : 1);
  });
  const open = (id: string) => setEdit(db.projects.find(p => p.id === id) ?? null);
  return (
    <>
      <div className="view-row">
        <div className="seg" role="group" aria-label="Góc nhìn">
          {VIEWS.map(([k, label]) => <button type="button" key={k} aria-pressed={k === view} onClick={() => setView(k)}>{label}</button>)}
        </div>
        <PeriodPicker none="Mọi thời gian" units={['thang', 'quy', 'nam']} value={period} onChange={setPeriod} />
      </div>
      <div className="tools">
        <input type="search" aria-label="Tìm dự án" placeholder="Tìm công ty, ngành nghề" value={q} onChange={e => setQ(e.target.value)} />
        <select aria-label="Giai đoạn" value={stage} onChange={e => setStage(e.target.value as typeof stage)}>
          <option value="open">Chưa kết thúc</option>
          <option value="late">Quá hạn</option>
          <option value="near">Sắp đến hạn</option>
          <option value="">Tất cả giai đoạn</option>
          {(Object.entries(L.STAGE) as [Stage, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Người tham gia" value={person} onChange={e => setPerson(e.target.value)}>
          <option value="">Mọi người</option>
          {db.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button type="button" onClick={() => setFresh(fresh + 1)}>Làm mới</button>
        {access.edit && <button type="button" className="primary" onClick={() => setEdit({ ...L.blankProject(), milestones: newSteps(settingsOf(db)), signed: now })}>Thêm dự án</button>}
      </div>
      {view === 'gantt' && <Gantt rows={rows} open={open} fresh={fresh} span={span} />}
      {view === 'board' && <Board rows={rows} person={person} filtered={!!words || !!span || stage !== 'open'} open={open} />}
      {view === 'table' && (
        <div className="scroll" tabIndex={0} role="region" aria-label="Bảng danh sách dự án">
          <table>
            <thead><tr>{cols.map(([label], i) => (
              <th key={i} aria-sort={sort?.by === i ? (sort.down ? 'descending' : 'ascending') : undefined}>
                <button type="button" className="sort" onClick={() => setSort({ by: i, down: sort?.by === i && !sort.down })}>{label}<i aria-hidden="true">{sort?.by === i ? (sort.down ? '↓' : '↑') : ''}</i></button></th>
            ))}</tr></thead>
            <tbody>{sorted.map(p => {
              const s = L.deadlineState(p, now);
              return (
                <tr key={p.id} data-project={p.id}>
                  <td className="name"><button type="button" className="link" onClick={() => open(p.id)}>{p.company}</button></td>
                  <td>{p.type}</td>
                  <td><span className={'tag s-' + p.stage}>{L.STAGE[p.stage]}</span></td>
                  <td>{name(p.tech)}</td><td>{name(p.sales)}</td>
                  <td>{dmy(p.signed)}</td>
                  <td>{dmy(L.dueOf(p))}{s && <small className={s === 'qua' ? 'red' : ''}>{s === 'qua' ? 'Quá hạn' : 'Sắp đến hạn'}</small>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      {!rows.length && <p>Không có dự án nào khớp bộ lọc.</p>}
      {edit && <ProjectForm key={edit.id} initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
