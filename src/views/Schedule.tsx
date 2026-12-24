import { useState } from 'react';
import * as L from '../logic';
import { useAccess } from '../store';
import type { Kind } from '../types';
import { dm, Stepper } from '../ui';
import { AssignForm, type Draft } from './AssignForm';
import { ByPerson } from './ByPerson';
import { ByProject } from './ByProject';
import { Load } from './Load';

type View = 'person' | 'project' | 'load';
const VIEWS: [View, string][] = [['person', 'Theo người'], ['project', 'Theo dự án'], ['load', 'Tải công việc']];
const HINT: Record<View, string> = {
  person: 'Bấm vào một ô để xem, thêm hoặc xoá việc của người đó. Viền đỏ là trùng lịch.',
  project: 'Thanh nhạt kéo từ ngày ký đến thời hạn. Ô màu là ngày có người làm, hình thoi là mốc. Bấm dấu + để xem từng thành viên.',
  load: 'Số ngày bận trên số ngày làm được, từ thứ 2 đến thứ 6. Người còn trống nhiều xếp trước. Bấm một ô để mở lịch tuần đó.',
};

/** Phần chung mà cả ba góc nhìn nhận vào. */
export interface ViewProps { start: string; weeks: number; open: (d: Draft) => void }

export function Schedule() {
  const access = useAccess();
  const now = L.today();
  const thisWeek = L.monday(now);
  const [view, setView] = useState<View>('person');
  // Mỗi góc nhìn nhớ khoảng thời gian riêng, vì theo người cần xem gần còn theo dự án cần xem xa.
  const [spans, setSpans] = useState<Record<View, { start: string; weeks: number }>>({
    person: { start: thisWeek, weeks: 2 },
    project: { start: L.addDays(thisWeek, -42), weeks: 13 },
    load: { start: thisWeek, weeks: 8 },
  });
  // Xem dự án theo khoảng dài thì lùi lại một phần, để thấy cả việc đã làm.
  const home = (w: number) => (view === 'project' && w > 4 ? L.addDays(thisWeek, w > 8 ? -42 : -21) : thisWeek);
  const [draft, setDraft] = useState<Draft | null>(null);
  const { start, weeks } = spans[view];
  const setSpan = (v: View, s: Partial<{ start: string; weeks: number }>) => setSpans(old => ({ ...old, [v]: { ...old[v], ...s } }));
  const step = (weeks > 4 ? 4 : 1) * 7;
  const kinds = (Object.entries(L.KINDS) as [Kind, (typeof L.KINDS)[Kind]][]);
  return (
    <>
      <div className="seg" role="group" aria-label="Góc nhìn">
        {VIEWS.map(([k, label]) => <button type="button" key={k} aria-pressed={k === view} onClick={() => setView(k)}>{label}</button>)}
      </div>
      <div className="tools">
        <Stepper label={`${dm(start)} đến ${dm(L.addDays(start, weeks * 7 - 1))}`} now="Hiện tại"
          onPrev={() => setSpan(view, { start: L.addDays(start, -step) })} onNext={() => setSpan(view, { start: L.addDays(start, step) })}
          onNow={() => setSpan(view, { start: home(weeks) })} />
        <select aria-label="Khoảng thời gian" value={weeks} onChange={e => {
          const next = Number(e.target.value);
          setSpan(view, { weeks: next, start: start === home(weeks) ? home(next) : start });
        }}>
          <option value={1}>1 tuần</option><option value={2}>2 tuần</option><option value={4}>4 tuần</option>
          <option value={8}>8 tuần</option><option value={13}>1 quý</option>
        </select>
        {access.edit && <button type="button" className="primary" onClick={() => setDraft({ people: [], from: now, to: now })}>Phân công nhóm</button>}
      </div>
      <p className="hint">{HINT[view]}{access.partial && ' Người khác chỉ hiện ở dự án bạn được xem, ô trống không có nghĩa là họ rảnh.'}</p>
      {view !== 'load' && <p className="legend">{kinds.filter(([, v]) => view === 'person' || v.project).map(([k, v]) => <span key={k}><i className={'k-' + k} />{v.label}</span>)}
        {view === 'project' && <><span><i className="mark done" />Mốc đã xong</span><span><i className="mark todo" />Mốc chưa xong</span><span><i className="mark late" />Mốc trễ</span></>}</p>}
      {view === 'person' && <ByPerson start={start} weeks={weeks} open={setDraft} />}
      {view === 'project' && <ByProject start={start} weeks={weeks} open={setDraft} />}
      {view === 'load' && <Load start={start} weeks={weeks} onWeek={d => { setSpan('person', { start: d, weeks: 2 }); setView('person'); }} />}
      {draft && <AssignForm draft={draft} onClose={() => setDraft(null)} />}
    </>
  );
}
