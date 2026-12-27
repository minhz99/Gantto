import { useState } from 'react';
import '../schedule.css';
import * as L from '../logic';
import { spanOf, type Period, type Span, type Unit } from '../period';
import { dayJobs, lookOf, settingsOf } from '../settings';
import { useAccess, useStore } from '../store';
import { AssignForm, type Draft } from './AssignForm';
import { ByPerson } from './ByPerson';
import { ByProject } from './ByProject';
import { Load } from './Load';
import { Legend, TripCalendar, TripList } from './TripViews';
import { openTrip } from './TripForm';
import { blankTrip } from '../trips';
import { PeriodPicker } from './PeriodPicker';

type View = 'trips' | 'person' | 'list' | 'project' | 'load';
const VIEWS: [View, string][] = [['trips', 'Lịch'], ['person', 'Theo người'], ['list', 'Danh sách'], ['project', 'Theo dự án'], ['load', 'Tải công việc']];
const UNITS: Record<View, Unit[]> = { trips: ['sautuan'], list: [], person: ['tuan', 'haituan', 'sautuan', 'thang', 'nam'], project: ['thang', 'quy', 'nam'], load: ['quy', 'nam'] };
const FIND: Record<View, string> = { trips: 'Tìm khách, nơi, người', list: 'Tìm khách, nơi, người', person: 'Tìm người', project: 'Tìm dự án', load: 'Tìm người' };
/** Phần chung mà các góc nhìn nhận vào. */
export interface ViewProps { span: Span; find?: string; open: (d: Draft) => void }

export function Schedule() {
  const access = useAccess();
  const now = L.today();
  const [view, setView] = useState<View>('trips');
  const [q, setQ] = useState('');
  // Mỗi góc nhìn nhớ khoảng thời gian riêng, vì theo người cần xem gần còn theo dự án cần xem xa.
  const [periods, setPeriods] = useState<Record<View, Period>>({ trips: { unit: 'sautuan', at: now }, list: { unit: 'thang', at: now }, person: { unit: 'sautuan', at: now }, project: { unit: 'quy', at: now }, load: { unit: 'quy', at: now } });
  /** Theo dự án thì kéo và co giãn tự do như trang Dự án, chọn tháng, quý, năm là nhảy tới đó. */
  const [jump, setJump] = useState<Period | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const period = periods[view], span = spanOf(period);
  const setPeriod = (v: View, p: Period) => setPeriods(old => ({ ...old, [v]: p }));
  const s = settingsOf(useStore().db), jobs = dayJobs(s).filter(j => j.project);
  const show = (p: Period) => { setPeriod('person', p); setView('person'); };
  const heat = view === 'load' || (view === 'person' && period.unit === 'nam');
  return (
    <>
      <div className="plan-tools">
        <div className="seg" role="group" aria-label="Góc nhìn">
          {VIEWS.map(([k, label]) => <button type="button" key={k} aria-pressed={k === view} onClick={() => setView(k)}>{label}</button>)}
        </div>
        {view !== 'list' && view !== 'project' && <PeriodPicker compact={UNITS[view].length > 3} value={period} units={UNITS[view]} onChange={p => p && setPeriod(view, p)} />}
        <input type="search" aria-label={FIND[view]} placeholder={FIND[view]} value={q} onChange={e => setQ(e.target.value)} />
        {access.edit && <div className="plan-add">{view !== 'trips' && view !== 'list' && <button type="button" onClick={() => setDraft({ people: [], from: now, to: now })}>Phân công nhóm</button>}
          <button type="button" className="primary" onClick={() => openTrip(blankTrip(now))}>Thêm chuyến</button></div>}
      </div>
      {(view === 'trips' || view === 'list' || (view === 'person' && !heat)) && <Legend others={view === 'person'} />}
      {view === 'project' && <p className="legend">{jobs.map(j => <span key={j.id}><i className={lookOf(s, j)} />{j.name}</span>)}
        <span><i className="k-khaosat auto" />Theo mốc dự án</span>
        <span><i className="mark done" />Mốc đã xong</span><span><i className="mark todo" />Mốc chưa xong</span><span><i className="mark late" />Mốc trễ</span></p>}
      {view === 'trips' && <TripCalendar span={span} find={q} />}
      {view === 'list' && <TripList find={q} />}
      {view === 'person' && !heat && <ByPerson span={span} find={q} open={setDraft} />}
      {view === 'project' && <ByProject span={jump && spanOf(jump)} find={q} open={setDraft} tools={<PeriodPicker none="Mọi thời gian" units={UNITS.project} value={jump} onChange={setJump} />} />}
      {heat && <Load span={span} by={period.unit === 'nam' ? 'month' : 'week'} find={q} onPick={at => show({ unit: period.unit === 'nam' ? 'thang' : 'haituan', at })} />}
      {draft && <AssignForm draft={draft} onClose={() => setDraft(null)} />}
    </>
  );
}
