import { Fragment, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import '../gantt.css';
import * as L from '../logic';
import { update, useAccess, useStore } from '../store';
import type { Stage } from '../types';
import { dm, dmy, leftText, Stepper } from '../ui';
import { StepForm } from './Milestones';
import type { Row } from './Projects';

type Group = 'none' | 'tech' | 'stage';
interface Drag { project: string; key: string; from: number; day: number; days: number }

/** Lùi về đầu tháng, giữ một phần quá khứ để thấy việc đã làm. */
const home = (now: string, months: number) => L.addMonths(now.slice(0, 7), months > 6 ? -3 : months > 1 ? -1 : 0);

/** Không có `open` là chỉ xem: không bấm được gì trong biểu đồ. */
export function Gantt({ rows, open }: { rows: Row[]; open?: (id: string) => void }) {
  const { db } = useStore();
  const access = useAccess();
  const now = L.today();
  const [months, setMonths] = useState(4);
  const [first, setFirst] = useState(() => home(now, 4));
  const [group, setGroup] = useState<Group>('none');
  const [edit, setEdit] = useState<{ project: string; step: L.Step } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const moved = useRef(false);

  const start = `${first}-01`;
  const end = L.addDays(`${L.addMonths(first, months)}-01`, -1);
  const n = L.diffDays(start, end) + 1;
  const pct = (days: number) => `${(days / n) * 100}%`;
  const at = (d: string) => L.diffDays(start, d);
  const clamp = (d: number) => Math.min(n, Math.max(0, d));
  const heads = Array.from({ length: months }, (_, i) => L.addMonths(first, i));
  const weeks = months <= 6 ? L.range(start, end).filter(d => L.weekday(d) === 1) : [];
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? 'Chưa phân công';

  /** Đổi ngày dự kiến của một mốc. Trả về false nếu thời hạn sẽ sớm hơn ngày ký. */
  const move = (row: Row, step: L.Step, days: number) => {
    const plan = L.addDays(step.plan, days);
    if (step.key === 'han' && row.signed && plan < row.signed) return;
    update(d => ({
      ...d,
      projects: d.projects.map(p => (p.id !== row.id ? p : step.key === 'han' ? { ...p, deadline: plan }
        : { ...p, milestones: p.milestones.map(m => (m.key === step.key ? { ...m, plan } : m)) })),
    }));
  };
  // Mốc đã xong thì ngày là sự thật, còn ngày khảo sát lấy từ lịch thì phải sửa ở lịch, nên đều không kéo được.
  const movable = (row: Row, s: L.Step) => s.state !== 'done' && !!s.plan
    && access.own(row) && (s.key === 'han' || !!row.milestones.find(m => m.key === s.key)?.plan);

  const onDown = (e: PointerEvent<HTMLButtonElement>, row: Row, s: L.Step) => {
    moved.current = false;
    if (e.button !== 0 || !movable(row, s)) return;
    const track = e.currentTarget.parentElement;
    if (!track) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ project: row.id, key: s.key, from: e.clientX, day: track.clientWidth / n, days: 0 });
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const days = Math.round((e.clientX - drag.from) / drag.day);
    if (days) moved.current = true;
    if (days !== drag.days) setDrag({ ...drag, days });
  };
  const onUp = (row: Row, s: L.Step) => {
    // `s` đang mang ngày đã dịch để vẽ, nên phải cộng vào ngày gốc.
    const original = row.steps.find(x => x.key === s.key);
    if (drag?.days && original) move(row, original, drag.days);
    setDrag(null);
  };
  const onKey = (e: KeyboardEvent, row: Row, s: L.Step) => {
    const days = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!days || !movable(row, s)) return;
    e.preventDefault();
    move(row, s, days);
  };
  const onClick = (row: Row, s: L.Step) => {
    if (moved.current) { moved.current = false; return; }
    if (s.key === 'han') open?.(row.id); else setEdit({ project: row.id, step: s });
  };

  const groups: [string, string, Row[]][] = group === 'none' ? [['', '', rows]]
    : group === 'stage' ? (Object.entries(L.STAGE) as [Stage, string][]).map(([k, v]) => [k, v, rows.filter(r => r.stage === k)])
      : [...db.people.map((p): [string, string, Row[]] => [p.id, p.name, rows.filter(r => r.tech === p.id)]),
        ['-', 'Chưa phân công', rows.filter(r => !db.people.some(p => p.id === r.tech))]];

  const line = (r: Row) => {
    const paused = r.stage === 'tamdung', closed = r.stage === 'xong';
    const steps = r.steps.map(s => (drag && drag.project === r.id && drag.key === s.key && drag.days
      ? { ...s, plan: L.addDays(s.plan, drag.days), dragging: true } : { ...s, dragging: false }));
    const deadline = steps.find(s => s.key === 'han')?.plan ?? '';
    const dates = steps.map(s => s.done || s.plan).filter(Boolean).sort();
    const from = r.signed || dates[0], to = deadline || dates[dates.length - 1];
    const doneTo = closed ? to : steps.filter(s => s.key !== 'han' && s.done).map(s => s.done).sort().at(-1);
    const left = from ? clamp(at(from)) : 0;
    const bar = (a: string | undefined, b: string | undefined, cls: string) => {
      if (!a || !b || a > b || b < start || a > end) return null;
      const x = clamp(at(a));
      return <i className={cls} style={{ left: pct(x), width: pct(clamp(at(b) + 1) - x) }} />;
    };
    const note = closed ? 'Đã hoàn thành' : paused ? 'Tạm dừng'
      : r.next ? `${r.next.name}${r.next.plan ? `: ${leftText(r.next.plan, now).toLowerCase()}` : ': chưa đặt ngày'}` : '';
    const visible = !!from && !!to && to >= start && from <= end;
    return (
      <div className="grow pg" key={r.id}>
        <div className="gname">
          <div>
            {open ? <button type="button" className="link" onClick={() => open(r.id)}>{r.company}</button> : <b>{r.company}</b>}
            <div className="gmeta"><span className={'tag s-' + r.stage}>{L.STAGE[r.stage]}</span>{group !== 'tech' && <span>{name(r.tech)}</span>}</div>
          </div>
        </div>
        <div className="gtrack">
          {heads.slice(1).map(m => <i key={m} className="pg-line" style={{ left: pct(at(`${m}-01`)) }} />)}
          {bar(from, to, 'pg-bar' + (paused ? ' paused' : ''))}
          {bar(from, doneTo, 'pg-done')}
          {!closed && !paused && deadline && deadline < now && bar(L.addDays(deadline, 1), now, 'pg-over')}
          {now >= start && now <= end && <i className="nowline" style={{ left: pct(at(now) + 0.5) }} />}
          {steps.filter(s => s.key !== 'ky').map(s => {
            const d = s.done || s.plan;
            if (!d || d < start || d > end) return null;
            const can = movable(r, s);
            const said = `${s.name}, ${s.done ? 'xong' : s.state === 'late' ? 'trễ, dự kiến' : 'dự kiến'} ${dmy(d)}`;
            return (
              <button type="button" key={s.key} disabled={!open} className={`pg-mark ${s.state}${s.key === 'han' ? ' end' : ''}${can ? ' can' : ''}${s.dragging ? ' on' : ''}`}
                style={{ left: pct(at(d) + 0.5) }} title={said} aria-label={`${r.company}: ${said}`}
                onPointerDown={e => onDown(e, r, s)} onPointerMove={onMove} onPointerUp={() => onUp(r, s)} onPointerCancel={() => setDrag(null)}
                onKeyDown={e => onKey(e, r, s)} onClick={() => onClick(r, s)}>
                <i />{s.dragging && <span>{dm(d)}</span>}
              </button>
            );
          })}
          {visible
            ? <span className={'pg-note' + (r.next?.state === 'late' && !paused && !closed ? ' red' : '')}
              style={left / n > 0.6 ? { right: pct(n - clamp(at(to) + 1)) } : { left: pct(left) }}>{note}</span>
            : <span className="pg-note" style={{ left: 8 }}>{!from || !to ? 'Chưa đủ ngày để vẽ' : to < start ? `‹ Hạn ${dmy(to)}` : `Bắt đầu ${dmy(from)} ›`}</span>}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="tools">
        <Stepper label={months === 1 ? `Tháng ${dm(start).slice(3)}/${start.slice(0, 4)}` : `${start.slice(5, 7)}/${start.slice(0, 4)} đến ${end.slice(5, 7)}/${end.slice(0, 4)}`} now="Hiện tại"
          onPrev={() => setFirst(L.addMonths(first, -1))} onNext={() => setFirst(L.addMonths(first, 1))} onNow={() => setFirst(home(now, months))} />
        <select aria-label="Khoảng thời gian" value={months} onChange={e => {
          const next = Number(e.target.value);
          if (first === home(now, months)) setFirst(home(now, next));
          setMonths(next);
        }}>
          <option value={1}>1 tháng</option><option value={2}>2 tháng</option><option value={4}>4 tháng</option>
          <option value={6}>6 tháng</option><option value={12}>1 năm</option>
        </select>
        <select aria-label="Nhóm theo" value={group} onChange={e => setGroup(e.target.value as Group)}>
          <option value="none">Không nhóm, gấp nhất ở trên</option><option value="tech">Nhóm theo người phụ trách</option><option value="stage">Nhóm theo giai đoạn</option>
        </select>
      </div>
      {open && <p className="hint">Kéo hình thoi rỗng sang trái hoặc phải để đổi ngày dự kiến, bấm để ghi ngày xong. Kéo nhầm thì bấm Hoàn tác.</p>}
      <p className="legend">
        <span><i className="pg-key done" />Đã qua các mốc</span><span><i className="pg-key" />Còn lại đến thời hạn</span><span><i className="pg-key over" />Quá hạn hợp đồng</span>
        <span><i className="mark done" />Mốc đã xong</span><span><i className="mark todo" />Mốc chưa xong</span><span><i className="mark late" />Mốc trễ</span>
      </p>
      {rows.length > 0 && (
        <div className="scroll" tabIndex={0} role="region" aria-label="Biểu đồ Gantt các dự án">
          <div className="gantt" style={{ minWidth: 960 }}>
            <div className="grow ghead">
              <div className="gname">Dự án</div>
              <div className="gtrack">
                {heads.map(m => <span key={m} className="pg-month" style={{ left: pct(at(`${m}-01`)) }}>{months > 6 ? `T${Number(m.slice(5))}` : `Tháng ${Number(m.slice(5))}`}</span>)}
                {weeks.map(d => <span key={d} className="pg-week" style={{ left: pct(at(d)) }}>{Number(d.slice(8))}</span>)}
              </div>
            </div>
            {groups.filter(g => g[2].length).map(([k, label, list]) => (
              <Fragment key={k}>
                {label && <div className="pg-group"><span>{label}<b>{list.length}</b></span></div>}
                {list.map(line)}
              </Fragment>
            ))}
          </div>
        </div>
      )}
      {edit && <StepForm {...edit} onClose={() => setEdit(null)} />}
    </>
  );
}
