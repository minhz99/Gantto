import { useState } from 'react';
import '../schedule.css';
import * as L from '../logic';
import { spanOf, type Period, type Span, type Unit } from '../period';
import { useAccess } from '../store';
import type { Kind } from '../types';
import { AssignForm, type Draft } from './AssignForm';
import { ByPerson } from './ByPerson';
import { ByProject } from './ByProject';
import { Load } from './Load';
import { PeriodPicker } from './PeriodPicker';

type View = 'person' | 'project' | 'load';
const VIEWS: [View, string][] = [['person', 'Theo người'], ['project', 'Theo dự án'], ['load', 'Tải công việc']];
const UNITS: Record<View, Unit[]> = { person: ['tuan', 'haituan', 'thang', 'nam'], project: ['haituan', 'thang', 'quy', 'nam'], load: ['quy', 'nam'] };
/** Phần chung mà các góc nhìn nhận vào. */
export interface ViewProps { span: Span; find?: string; open: (d: Draft) => void }

export function Schedule() {
  const access = useAccess();
  const now = L.today();
  const [view, setView] = useState<View>('person');
  const [q, setQ] = useState('');
  // Mỗi góc nhìn nhớ khoảng thời gian riêng, vì theo người cần xem gần còn theo dự án cần xem xa.
  const [periods, setPeriods] = useState<Record<View, Period>>({ person: { unit: 'haituan', at: now }, project: { unit: 'quy', at: now }, load: { unit: 'quy', at: now } });
  const [draft, setDraft] = useState<Draft | null>(null);
  const period = periods[view], span = spanOf(period);
  const setPeriod = (v: View, p: Period) => setPeriods(old => ({ ...old, [v]: p }));
  const kinds = (Object.entries(L.KINDS) as [Kind, (typeof L.KINDS)[Kind]][]);
  const show = (p: Period) => { setPeriod('person', p); setView('person'); };
  const heat = view === 'load' || (view === 'person' && period.unit === 'nam');
  return (
    <>
      <div className="plan-tools">
        <div className="seg" role="group" aria-label="Góc nhìn">
          {VIEWS.map(([k, label]) => <button type="button" key={k} aria-pressed={k === view} onClick={() => setView(k)}>{label}</button>)}
        </div>
        <PeriodPicker value={period} units={UNITS[view]} onChange={p => p && setPeriod(view, p)} />
        <input type="search" aria-label={view === 'project' ? 'Tìm dự án' : 'Tìm người'} placeholder={view === 'project' ? 'Tìm dự án' : 'Tìm người'} value={q} onChange={e => setQ(e.target.value)} />
        {access.edit && <button type="button" className="primary" onClick={() => setDraft({ people: [], from: now, to: now })}>Phân công nhóm</button>}
      </div>
      {!heat && <p className="legend">{kinds.filter(([, v]) => view === 'person' || v.project).map(([k, v]) => <span key={k}><i className={'k-' + k} />{v.label}</span>)}
        <span><i className="k-khaosat auto" />Khảo sát theo mốc dự án</span>
        {view === 'project' && <><span><i className="mark done" />Mốc đã xong</span><span><i className="mark todo" />Mốc chưa xong</span><span><i className="mark late" />Mốc trễ</span></>}</p>}
      {view === 'person' && !heat && <ByPerson span={span} find={q} open={setDraft} />}
      {view === 'project' && <ByProject span={span} find={q} open={setDraft} />}
      {heat && <Load span={span} by={period.unit === 'nam' ? 'month' : 'week'} find={q} onPick={at => show({ unit: period.unit === 'nam' ? 'thang' : 'haituan', at })} />}
      {draft && <AssignForm draft={draft} onClose={() => setDraft(null)} />}
    </>
  );
}
