import { Fragment, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import '../gantt.css';
import { extraOf, labelOf } from '../customers';
import * as L from '../logic';
import { editProject, movable, projectMenu, shiftStep, stepMenu } from '../actions';
import { openMenu } from '../menu';
import type { Span } from '../period';
import { store, usePersonal, useStored } from '../personal';
import { hueOf as pickedHue, nearOf, settingsOf, stageName, stagesOf, STEP_COLOR, waitName } from '../settings';
import { useAccess, useStore } from '../store';
import { dayOf, fit, lanes, num, ticks, zoom, type View } from '../timeline';
import type { Settings } from '../types';
import { dm, dmy, leftText } from '../ui';
import type { Row } from './Projects';
import { StepForm } from './StepForm';
import { TimeBar, useWheel, useWidth } from './TimeBar';

type Group = 'none' | 'tech' | 'stage';
/** `keys` là đang dời bằng phím mũi tên, thả phím mới lưu một lần. */
interface Drag { project: string; key: string; from: number; day: number; days: number; keys?: boolean }

// Mỗi loại mốc chính một màu cố định, phần sau khi in báo cáo chung một màu, còn lại là mốc khác.
const FIXED: Record<string, string> = { khaosat: 'khaosat', mem: 'mem', cung: 'cung', nop: 'duyet', thamdinh: 'duyet', nghiemthu: 'duyet' };
const hueOf = (set: Settings) => (s: { key: string }) => {
  const kind = L.kindOf(s), own = set.steps.find(x => x.key === kind), color = own && pickedHue(own);
  return color && color !== STEP_COLOR[kind] ? `n${color}` : FIXED[kind] ?? 'khac';
};
/** Những màu mà chỉ nhìn chú giải thì chưa biết là mốc nào, nên nhãn luôn phải có tên. */
const shared = (s: { key: string }) => !['khaosat', 'mem', 'cung'].includes(L.kindOf(s));
const LANE = 24, HEAD = 26;
/** Kiểu gọn hay đầy đủ, nhớ trên từng máy. */
const DENSE = 'quan-ly-du-an/tien-do';
/** Bề rộng chữ ước lượng, đủ để tránh các nhãn đè nhau. */
const textWidth = (s: string) => s.length * 6.7 + 8;

/** Ngày của mốc để vẽ: khoảng thì có đầu và cuối, mốc xong thì lấy ngày xong. */

/** Không có `open` là chỉ xem: không bấm được gì trong biểu đồ, và luôn vẽ đầy đủ. `tools` nằm cạnh các nút của thanh thời gian. */
export function Gantt({ rows, open, fresh = 0, span = null, tools }: { rows: Row[]; open?: (id: string) => void; fresh?: number; span?: Span | null; tools?: ReactNode }) {
  const dense = useStored(DENSE) !== 'day-du' && !!open;
  const { db } = useStore();
  const access = useAccess();
  const now = L.today(), today = num(now), set = settingsOf(db), hue = hueOf(set);
  // Chọn tháng, quý, năm thì khung nhảy tới đó. Sau đó vẫn kéo và co giãn tự do.
  const spanView: View | null = span && { at: num(span.start), days: num(span.end) + 1 - num(span.start) };
  const { span: days } = usePersonal();
  const home: View = spanView ?? { at: today - days / 4, days };
  const [chosen, setChosen] = useState<View | null>(null);
  const spanKey = span ? span.start + span.end : '', [shownSpan, setShownSpan] = useState(spanKey);
  if (shownSpan !== spanKey) { setShownSpan(spanKey); setChosen(null); }
  const [group, setGroup] = useState<Group>('none');
  const [edit, setEdit] = useState<{ project: string; step: L.Step } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [shownProducts, setShownProducts] = useState<string[]>([]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const placed = useMemo(() => new Map<string, { lane: Map<string, number>; count: number }>(), [fresh]);
  const moved = useRef(false);
  const head = useRef<HTMLDivElement>(null);
  const width = useWidth(head, 900);

  // Khoảng chứa đủ mọi ngày của các dự án đang hiện, dùng cho nút "Toàn bộ". Không giới hạn chỗ kéo tới.
  const dates = rows.flatMap(r => r.steps.flatMap(s => [s.from, s.plan, s.done])).filter(Boolean).map(num);
  const lo = dates.reduce((a, b) => Math.min(a, b), today - 60) - 14, hi = dates.reduce((a, b) => Math.max(a, b), today + 120) + 30;
  const all: View = { at: lo, days: hi - lo };
  const view = fit(chosen ?? home);
  useWheel(head, view, setChosen);

  const px = (n: number) => ((n - view.at) / view.days) * width;
  const { major, minor } = ticks(view, width), todayIn = today >= view.at && today <= view.at + view.days;
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? 'Chưa phân công';

  const can = (row: Row, s: L.Step) => movable(access, row, s);

  const onDown = (e: PointerEvent<HTMLButtonElement>, row: Row, s: L.Step) => {
    moved.current = false;
    if (e.button !== 0 || !can(row, s)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ project: row.id, key: s.key, from: e.clientX, day: width / view.days, days: 0 });
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || drag.keys) return;
    const days = Math.round((e.clientX - drag.from) / drag.day);
    if (days) moved.current = true;
    if (days !== drag.days) setDrag({ ...drag, days });
  };
  const onUp = (row: Row, s: L.Step) => {
    // `s` đang mang ngày đã dịch để vẽ, nên phải cộng vào ngày gốc.
    const original = row.steps.find(x => x.key === s.key);
    if (drag?.days && original) shiftStep(row, original, drag.days);
    setDrag(null);
  };
  const onKey = (e: KeyboardEvent, row: Row, s: L.Step) => {
    if (e.key === 'Escape' && drag) { e.preventDefault(); moved.current = !drag.keys; return setDrag(null); }
    const days = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!days || !can(row, s) || (drag && !drag.keys)) return;
    e.preventDefault();
    const same = drag?.project === row.id && drag.key === s.key;
    setDrag({ project: row.id, key: s.key, from: 0, day: 1, days: (same ? drag.days : 0) + days, keys: true });
  };
  const offKey = (row: Row, s: L.Step) => { if (drag?.keys) onUp(row, s); };
  const onClick = (row: Row, s: L.Step) => {
    if (moved.current) { moved.current = false; return; }
    if (L.kindOf(s) === 'han') open?.(row.id); else setEdit({ project: row.id, step: s });
  };

  // Nắm chỗ trống của biểu đồ để kéo cả dòng thời gian, như kéo lịch. Trên màn cảm ứng thì kéo ở hàng ngày tháng, phần còn lại để cuộn trang.
  const pan = useRef<{ x: number; at: number; on: boolean } | null>(null);
  const panDown = (e: PointerEvent<HTMLElement>) => {
    const el = e.target as HTMLElement;
    if (e.button !== 0 || !el.closest('.gtrack') || el.closest('button') || (e.pointerType !== 'mouse' && !el.closest('.ghead'))) return;
    pan.current = { x: e.clientX, at: view.at, on: false };
  };
  const panMove = (e: PointerEvent<HTMLElement>) => {
    const d = pan.current;
    if (!d) return;
    if (!d.on) {
      if (Math.abs(e.clientX - d.x) < 4) return;
      d.on = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setChosen(fit({ days: view.days, at: d.at - ((e.clientX - d.x) / width) * view.days }));
  };
  const panEnd = () => { pan.current = null; };

  /** Đưa khung tới giữa thời gian của dự án, đủ rộng để thấy cả ngày ký lẫn hạn. */
  const goTo = (r: Row) => {
    const at = [r.signed, L.dueOf(r, set), ...r.steps.flatMap(s => [s.from, s.plan, s.done])].filter(Boolean).map(num);
    if (!at.length) return;
    const from = Math.min(...at), days = Math.max(...at) - from;
    setChosen(fit({ at: from - Math.max(7, days * 0.08), days: Math.max(60, days * 1.25) }));
  };
  const onMenu = (e: MouseEvent<HTMLElement>) => {
    if (!open) return;
    const el = e.target as HTMLElement, box = el.closest('.gtrack') && head.current?.getBoundingClientRect();
    const day = box ? dayOf(view.at + ((e.clientX - box.left) / box.width) * view.days) : undefined;
    const r = rows.find(x => x.id === el.closest<HTMLElement>('[data-row]')?.dataset.row);
    const s = r?.steps.find(x => x.key === el.closest<HTMLElement>('[data-step]')?.dataset.step);
    if (r && s) return openMenu(e, `${s.name}${s.plan || s.done ? `, ${dmy(s.done || s.plan)}` : ''}`, stepMenu(access, r, s));
    if (r) return openMenu(e, r.company, projectMenu(db, access, r, { day, go: () => goTo(r) }));
    const wide = (days: number) => () => setChosen(zoom({ ...view, at: day ? num(day) - view.days / 2 : view.at }, days / view.days, 0.5));
    openMenu(e, day ? dmy(day) : 'Timeline', [
      access.edit && { label: day ? `Thêm dự án ký ngày ${dmy(day)}` : 'Thêm dự án', run: () => editProject(L.newProject(settingsOf(db), day ?? now)) },
      '-',
      { label: 'Xem 1 tháng', run: wide(31) }, { label: 'Xem 3 tháng', run: wide(92) }, { label: 'Xem 1 năm', run: wide(366) }, { label: 'Xem 3 năm', run: wide(1096) },
      '-',
      { label: 'Về hiện tại', run: () => setChosen(home) }, { label: 'Toàn bộ dự án', run: () => setChosen(fit(all)) },
    ]);
  };

  const groups: [string, string, Row[]][] = group === 'none' ? [['', '', rows]]
    : group === 'stage' ? stagesOf(set).map(([k, v]) => [k, v, rows.filter(r => r.stage === k)])
      : [...db.people.map((p): [string, string, Row[]] => [p.id, p.name, rows.filter(r => r.tech === p.id)]),
        ['-', 'Chưa phân công', rows.filter(r => !db.people.some(p => p.id === r.tech))]];

  /** Vẽ một dòng: thanh từ ngày ký đến hạn, và các mốc xếp làn bên dưới. */
  const track = (id: string, r: Row, list: L.Step[], due: L.Step | undefined, end: string | undefined) => {
    const paused = r.stage === 'tamdung', closed = r.stage === 'xong';
    const first = list.filter(s => s.done || s.plan).map(s => L.extent(s).from).sort()[0], start = r.signed || first;
    const bar = (a: number, b: number, cls: string) => {
      const x = Math.max(0, px(a)), w = Math.min(width, px(b)) - x;
      return w > 0 && <i className={cls} style={{ left: x, width: w }} />;
    };
    const items = list.filter(s => !L.isEdge(s) && (s.done || s.plan)).map(s => {
      const { from, to } = L.extent(s), isRange = from !== to;
      const x = px(num(from)), w = Math.max(isRange ? 12 : 0, px(num(to) + 1) - x);
      const when = isRange ? `${dm(from)} – ${dm(to)}` : dm(to);
      return { s, from, to, isRange, when, full: `${s.name} ${when}`, x: isRange ? x : px(num(to) + 0.5) - 7, w: isRange ? w : 14 };
    });
    // Làn của mỗi mốc và chiều cao dòng đứng yên khi kéo hay co giãn. Chỉ xếp lại khi bấm "Làm mới", hoặc khi có mốc chưa được xếp.
    let place = dense ? { lane: new Map<string, number>(), count: 1 } : placed.get(id);
    if (!dense && (!place || items.some(i => !place!.lane.has(i.s.key)))) {
      const pack = (text: (i: (typeof items)[number]) => string) => lanes(items.map(i => ({ left: i.x, right: i.x + i.w + textWidth(text(i)) + 4 })));
      let lane = pack(i => i.full);
      if (Math.max(...lane) > 3) lane = pack(i => i.when);
      place = { lane: new Map(items.map((i, n) => [i.s.key, lane[n]])), count: Math.max(1, ...lane.map(n => n + 1)) };
      placed.set(id, place);
    }
    if (!place) return null;
    // Nhãn đủ tên và ngày. Chật thì rút còn ngày, quá chật thì ẩn, xem bằng cách rê chuột.
    const marks = [...L.groupBy(items.filter(i => i.x + i.w > 0 && i.x < width), i => String(place.lane.get(i.s.key))).values()].flatMap(row => {
      row.sort((a, b) => a.x - b.x);
      let used = 0;
      return row.map((i, n) => {
        const x = Math.max(0, i.x), w = Math.min(width, i.x + i.w) - x, end = x + w, next = row[n + 1]?.x ?? Infinity;
        const right = (t: string) => end + textWidth(t) <= Math.min(width, next), left = (t: string) => next === Infinity && x - textWidth(t) >= used;
        const short = shared(i.s) ? [i.full] : [i.full, i.when];
        const label = short.find(t => right(t) || left(t)) ?? '', flip = !!label && !right(label);
        used = label && !flip ? end + textWidth(label) : end;
        return { ...i, x, w, label, flip, lane: place.lane.get(i.s.key) ?? 0 };
      });
    });

    const visible = !!start && !!end && num(end) + 1 > view.at && num(start) < view.at + view.days;
    const dueX = due?.plan ? px(num(due.plan) + 1) : -1, over = !paused && due?.state === 'late';
    const dueText = due?.plan ? `${due.product ? due.name : 'Hạn'} ${dm(due.plan)}` : '', dueFlip = dueX + textWidth(dueText) + 8 > width;
    const signX = r.signed ? px(num(r.signed)) : -1, signText = `Ký ${dm(r.signed)}`;
    return (
      <div className="gtrack" style={{ height: HEAD + place.count * LANE + (dense ? 2 : 8) }}>
        {start && end && bar(num(start), num(end) + 1, 'pg-bar' + (paused ? ' paused' : ''))}
        {over && !closed && bar(num(due.plan) + 1, today + 1, 'pg-over')}
        {todayIn && <i className="nowline" style={{ left: px(today + 0.5) }} />}
        {signX >= 0 && signX < width && <span className="pg-sign" style={{ left: signX }}>{(px(num(due?.plan || end || r.signed)) - signX > textWidth(signText) + 8) && signText}</span>}
        {due && dueX >= 0 && dueX <= width && (
          <button type="button" data-step={due.key} disabled={!open} className={`pg-due${over ? ' late' : ''}${can(r, due) ? ' can' : ''}${isDragged(r, due) ? ' on' : ''}${dueFlip ? ' flip' : ''}`} style={dueFlip ? { right: width - dueX } : { left: dueX - 4 }}
            title={`${due.name} ${dmy(due.plan)}`} aria-label={`${r.company}: ${due.name} ${dmy(due.plan)}`}
            onPointerDown={e => onDown(e, r, due)} onPointerMove={onMove} onPointerUp={() => onUp(r, due)} onPointerCancel={() => setDrag(null)}
            onKeyDown={e => onKey(e, r, due)} onKeyUp={() => offKey(r, due)} onBlur={() => offKey(r, due)} onClick={() => onClick(r, due)}><i /><span>{dueText}</span></button>
        )}
        {marks.map(({ s, x, w, isRange, from, to, label, flip, lane }) => {
          const said = `${s.name}, ${s.done ? 'xong' : s.state === 'late' ? 'trễ, dự kiến' : 'dự kiến'} ${isRange ? `${dmy(from)} đến ` : ''}${dmy(to)}`;
          return (
            <button type="button" key={s.key} data-step={s.key} disabled={!open} className={`pg-step c-${hue(s)} ${s.state}${isRange ? ' range' : ''}${can(r, s) ? ' can' : ''}${isDragged(r, s) ? ' on' : ''}${flip ? ' flip' : ''}`}
              style={{ top: HEAD + lane * LANE, ...(flip ? { right: width - x - w } : { left: x }) }} title={said} aria-label={`${r.company}: ${said}`}
              onPointerDown={e => onDown(e, r, s)} onPointerMove={onMove} onPointerUp={() => onUp(r, s)} onPointerCancel={() => setDrag(null)}
              onKeyDown={e => onKey(e, r, s)} onKeyUp={() => offKey(r, s)} onBlur={() => offKey(r, s)} onClick={() => onClick(r, s)}>
              <i style={{ width: w }} /><span>{label}</span>
            </button>
          );
        })}
        {!visible && (!start || !end ? <span className="pg-out">Chưa đủ ngày để vẽ</span>
          : <button type="button" className={'pg-out link' + (num(end) < view.at ? '' : ' after')} onClick={() => goTo(r)}>{num(end) < view.at ? `‹ Hạn ${dmy(end)}` : `Bắt đầu ${dmy(start)} ›`}</button>)}
      </div>
    );
  };
  const isDragged = (r: Row, s: L.Step) => !!drag?.days && drag.project === r.id && drag.key === s.key;

  const line = (r: Row) => {
    const paused = r.stage === 'tamdung', closed = r.stage === 'xong', many = r.products.length > 0;
    const expanded = many && shownProducts.includes(r.id);
    const steps = r.steps.map(s => (!isDragged(r, s) || !drag ? s : { ...s, plan: L.addDays(s.plan, drag.days), from: s.from && L.addDays(s.from, drag.days) }));
    const last = steps.filter(s => s.done || s.plan).map(s => L.extent(s).to).sort().at(-1);
    const dues = steps.filter(s => L.kindOf(s) === 'han' && s.plan).sort((a, b) => a.plan.localeCompare(b.plan));
    // Thu gọn: chỉ mốc chung, việc kế tiếp và hạn gần nhất chưa xong, để hợp đồng nhiều báo cáo vẫn đọc được.
    const due = dues.find(s => s.state !== 'done') ?? dues.at(-1);
    // Mỗi sản phẩm thêm mốc gấp nhất của nó, để hạn sắp tới không bị mốc trễ khác che.
    const urgent = new Set(r.products.map(x => L.dueSteps(db, r, now, nearOf(set)).find(s => s.product === x.id && L.kindOf(s) !== 'han')?.key));
    const main = steps.filter(s => !s.product || (!expanded && (s.key === r.next?.key || urgent.has(s.key))));
    const next = !closed && !paused && r.next && <div className={'pg-next' + (r.next.state === 'late' ? ' red' : '')}>{r.next.name}{r.next.plan ? `: ${leftText(r.next.plan, now).toLowerCase()}` : ': chưa đặt ngày'}</div>;
    const ready = r.products.filter(x => L.productDone(r, x.id, set)).length;
    return (
      <Fragment key={r.id}>
        <div className="grow pg" data-row={r.id}>
          <div className="gname">
            {many && <button type="button" className="expand" aria-expanded={expanded} aria-label={`Sản phẩm của ${r.company}`}
              onClick={() => setShownProducts(expanded ? shownProducts.filter(x => x !== r.id) : [...shownProducts, r.id])}>{expanded ? '−' : '+'}</button>}
            {dense ? <div>
              <div className="pg-top"><button type="button" className="link" title={labelOf(db, r)} onClick={() => open?.(r.id)}>{r.company}</button>{extraOf(db, r) && <small className="kind" title={r.type}>{extraOf(db, r)}</small>}{group !== 'tech' && r.tech && <small title={name(r.tech)}>{db.people.find(p => p.id === r.tech)?.short}</small>}</div>
              <div className="pg-sub"><span className={'tag s-' + r.stage}>{stageName(set, r.stage)}</span>{next || (many && <span className="pg-next">{ready}/{r.products.length} sản phẩm</span>)}</div>
            </div> : <div>
              {open ? <button type="button" className="link" onClick={() => open(r.id)}>{r.company}</button> : <b>{r.company}</b>}
              <div className="gmeta">{extraOf(db, r) && <span>{extraOf(db, r)}</span>}<span className={'tag s-' + r.stage}>{stageName(set, r.stage)}</span>{group !== 'tech' && <span>{name(r.tech)}</span>}{L.waited(r, now) !== null && r.waiting && <span className="tag wait">{waitName(set, r.waiting)} {L.waited(r, now)} ngày</span>}{many && <span className="done-pill">{ready}/{r.products.length} sản phẩm</span>}</div>
              {next}
            </div>}
          </div>
          {track(`${r.id}|${expanded}`, r, main, expanded ? undefined : due, dues.at(-1)?.plan || last)}
        </div>
        {expanded && r.products.map(x => {
          const own = steps.filter(s => s.product === x.id), han = own.find(s => L.kindOf(s) === 'han' && s.plan);
          const plain = own.map(s => ({ ...s, name: r.milestones.find(m => m.key === s.key)?.name ?? 'Hạn', product: '' }));
          return (
            <div className="grow pg member" key={x.id} data-row={r.id}>
              <div className="gname">{x.name}{L.productDone(r, x.id, set) && <small>Đã giao</small>}</div>
              {track(`${r.id}|${x.id}`, r, plain, han && { ...han, name: 'Hạn', product: x.id }, han?.plan || own.map(s => L.extent(s).to).filter(Boolean).sort().at(-1))}
            </div>
          );
        })}
      </Fragment>
    );
  };

  return (
    <>
      <TimeBar all={all} view={view} home={home} onChange={setChosen}>
        <select aria-label="Nhóm theo" value={group} onChange={e => setGroup(e.target.value as Group)}>
          <option value="none">Không nhóm, gấp nhất ở trên</option><option value="tech">Nhóm theo người phụ trách</option><option value="stage">Nhóm theo giai đoạn</option>
        </select>
        <div className="seg" role="group" aria-label="Độ cao dòng">
          {([['gon', 'Gọn'], ['day-du', 'Đầy đủ']] as const).map(([k, label]) => <button type="button" key={k} aria-pressed={dense === (k === 'gon')} onClick={() => store(DENSE, k)}>{label}</button>)}
        </div>
        {tools}
      </TimeBar>
      <div className="pg-tools">
        <p className="legend">
          <span><i className="pg-key" />Ký đến thời hạn</span><span><i className="pg-key over" />Quá hạn</span>
          {set.steps.filter(x => hue(x) !== 'khac').map(x => <span key={x.key}><i className={`c-${hue(x)}`} />{x.name}</span>)}{rows.some(r => r.milestones.some(m => hue(m) === 'duyet')) && !set.steps.some(x => hue(x) === 'duyet') && <span><i className="c-duyet" />Nghiệm thu</span>}<span><i className="c-khac" />Mốc khác</span>
          <span><i className="c-khac done" />Đã xong</span><span><i className="c-khac todo" />Chưa xong</span><span><i className="late" />Trễ</span>
        </p>
      </div>
      <div className="scroll" tabIndex={0} role="region" aria-label="Tiến độ dự án" hidden={!rows.length}>
        <div className={dense ? 'gantt pan dense' : 'gantt pan'} style={{ minWidth: 860 }} onPointerDown={panDown} onPointerMove={panMove} onPointerUp={panEnd} onPointerCancel={panEnd} onContextMenu={onMenu}>
          <div className="grow ghead">
            <div className="gname">Dự án</div>
            <div className="gtrack" ref={head}>
              {major.map(t => <span key={t.n} className="pg-month" style={{ left: `${t.x}%` }}>{t.label}</span>)}
              {minor.filter(t => !todayIn || Math.abs((t.x / 100) * width + 10 - px(today + 0.5)) > 34).map(t => <span key={t.n} className="pg-week" style={{ left: `${t.x}%` }}>{t.label}</span>)}
              {todayIn && <b className="pg-today" style={{ left: px(today + 0.5) }}>{dm(now)}</b>}
            </div>
          </div>
          <div className="pg-grid" aria-hidden="true">
            {minor.map(t => <i key={t.n} className="week" style={{ left: `${t.x}%` }} />)}
            {major.map(t => t.x > 0 && <i key={t.n} style={{ left: `${t.x}%` }} />)}
          </div>
          {groups.filter(g => g[2].length).map(([k, label, list]) => (
            <Fragment key={k}>
              {label && <div className="pg-group"><span>{label}<b>{list.length}</b></span></div>}
              {list.map(line)}
            </Fragment>
          ))}
        </div>
      </div>
      {edit && <StepForm {...edit} onClose={() => setEdit(null)} />}
    </>
  );
}
