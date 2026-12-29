import { useDeferredValue, useState } from 'react';
import '../schedule.css';
import { useKept } from '../kept';
import * as L from '../logic';
import { store, useStored } from '../personal';
import { spanOf, type Period, type Span, type Unit } from '../period';
import { dayJobs, lookOf, settingsOf } from '../settings';
import { ownColors, stepHue } from '../stepcolor';
import { usePhone } from '../phone';
import { useAccess, useStore } from '../store';
import { AssignForm, type Draft } from './AssignForm';
import { ByPerson } from './ByPerson';
import { ByProject } from './ByProject';
import { Load } from './Load';
import { Legend, TripCalendar, TripList } from './TripViews';
import { TripPhone } from './TripPhone';
import { openTrip } from './TripForm';
import { blankTrip } from '../trips';
import { PeriodPicker } from './PeriodPicker';

type View = 'trips' | 'person' | 'list' | 'project' | 'load';
/** Góc nhìn dùng lần trước, nhớ trên từng máy. */
export const VIEW = 'quan-ly-du-an/dieu-phoi';
const VIEWS: [View, string][] = [['trips', 'Lịch'], ['list', 'Danh sách'], ['person', 'Theo người'], ['project', 'Theo dự án'], ['load', 'Tải công việc']];
/** Tên ngắn trên điện thoại, để mọi góc nhìn vừa một hàng. */
const SHORT: Record<View, string> = { trips: 'Lịch', list: 'Danh sách', person: 'Người', project: 'Dự án', load: 'Tải' };
/** Theo người và Tải công việc là để người quản lý xếp lịch. Nhân viên chỉ tải được lịch của mình nên hai góc nhìn đó gần như trống. */
export const viewsOf = (me: string) => VIEWS.filter(v => !me || (v[0] !== 'person' && v[0] !== 'load'));
const UNITS: Record<View, Unit[]> = { trips: ['sautuan'], list: [], person: ['tuan', 'haituan', 'sautuan', 'thang', 'nam'], project: ['thang', 'quy', 'nam'], load: ['muoihaituan', 'quy', 'nam'] };
const FIND: Record<View, string> = { trips: 'Tìm khách, nơi, người', list: 'Tìm khách, nơi, người', person: 'Tìm người', project: 'Tìm dự án', load: 'Tìm người' };
/** Phần chung mà các góc nhìn nhận vào. */
export interface ViewProps { span: Span; find?: string; open: (d: Draft) => void }

export function Schedule() {
  const phone = usePhone(), access = useAccess(), views = viewsOf(access.me);
  const now = L.today();
  const seen = useStored(VIEW), view = views.find(v => v[0] === seen)?.[0] ?? 'trips', setView = (v: View) => store(VIEW, v);
  const [q, setQ] = useKept('dieu-phoi/tim', ''), find = useDeferredValue(q);
  // Mỗi góc nhìn nhớ khoảng thời gian riêng, vì theo người cần xem gần còn theo dự án cần xem xa.
  const [periods, setPeriods] = useKept<Record<View, Period>>('dieu-phoi/thoi-gian', { trips: { unit: 'sautuan', at: now }, list: { unit: 'thang', at: now }, person: { unit: 'sautuan', at: now }, project: { unit: 'quy', at: now }, load: { unit: 'muoihaituan', at: now } });
  /** Theo dự án thì kéo và co giãn tự do như trang Dự án, chọn tháng, quý, năm là nhảy tới đó. */
  const [jump, setJump] = useKept<Period | null>('dieu-phoi/theo-du-an', null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Điện thoại chỉ đủ bề ngang cho một tuần của từng người.
  const units = phone && view === 'person' ? ['tuan' as const] : UNITS[view];
  const period: Period = phone && view === 'person' ? { unit: 'tuan', at: periods[view].at } : periods[view], span = spanOf(period);
  const setPeriod = (v: View, p: Period) => setPeriods(old => ({ ...old, [v]: p }));
  const s = settingsOf(useStore().db), hue = stepHue(s), jobs = dayJobs(s).filter(j => j.project);
  const painted = ownColors(useStore().db.projects.filter(L.isOpen));
  const show = (p: Period) => { setPeriod('person', p); setView('person'); };
  const heat = view === 'load' || (view === 'person' && period.unit === 'nam');
  return (
    <>
      <div className="plan-tools">
        <div className="seg" role="group" aria-label="Góc nhìn">
          {views.map(([k, label]) => <button type="button" key={k} aria-pressed={k === view} aria-label={label} onClick={() => setView(k)}>{phone ? SHORT[k] : label}</button>)}
        </div>
        {view !== 'list' && view !== 'project' && <PeriodPicker compact={units.length > 3} value={period} units={units} onChange={p => p && setPeriod(view, p)} />}
        <input type="search" aria-label={FIND[view]} placeholder={phone ? 'Tìm' : FIND[view]} value={q} onChange={e => setQ(e.target.value)} />
        {access.edit && <div className="plan-add">{view !== 'trips' && view !== 'list' && <button type="button" onClick={() => setDraft({ people: [], from: now, to: now })}>Phân công nhóm</button>}
          <button type="button" className="primary" onClick={() => openTrip(blankTrip(now))}>Thêm chuyến</button></div>}
      </div>
      {(view === 'trips' || (view === 'person' && !heat)) && <Legend others={view === 'person'} />}
      {view === 'project' && <p className="legend">{jobs.map(j => <span key={j.id}><i className={lookOf(s, j)} />{j.name}</span>)}
        <span><i className="k-khaosat auto" />Theo mốc dự án</span>
        {s.steps.filter(x => hue(x) !== 'khac').map(x => <span key={x.key}><i className={`mark c-${hue(x)}`} />Mốc {x.name}</span>)}{painted.map(x => <span key={`${x.hue} ${x.name}`}><i className={`mark c-n${x.hue}`} />Mốc {x.name}</span>)}<span><i className="mark c-khac" />Mốc khác</span>
        <span><i className="mark c-khac done" />Đã xong</span><span><i className="mark c-khac late" />Trễ</span></p>}
      {view === 'trips' && (phone ? <TripPhone span={span} find={find} /> : <TripCalendar span={span} find={find} />)}
      {view === 'list' && <TripList find={find} />}
      {view === 'person' && !heat && <ByPerson span={span} find={find} open={setDraft} />}
      {view === 'project' && <ByProject span={jump && spanOf(jump)} find={find} open={setDraft} tools={<PeriodPicker compact none="Mọi thời gian" units={UNITS.project} value={jump} onChange={setJump} />} />}
      {heat && <Load span={span} by={period.unit === 'nam' ? 'month' : 'week'} find={find} onPick={at => show({ unit: period.unit === 'nam' ? 'thang' : 'haituan', at })} />}
      {draft && <AssignForm draft={draft} onClose={() => setDraft(null)} />}
    </>
  );
}
