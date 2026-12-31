import { Fragment, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import '../gantt.css';
import { extraOf, labelOf } from '../customers';
import * as L from '../logic';
import { editProject, movable, projectMenu, shiftStep, stepMenu } from '../actions';
import { dropMenu, openMenu } from '../menu';
import type { Span } from '../period';
import { store, useStored } from '../personal';
import { allStages, inText, nearOf, roleOr, settingsOf, stageName, stageTone, waitName } from '../settings';
import { stepHue, stepKeys } from '../stepcolor';
import { useAccess, useStore } from '../store';
import { dayOf, fit, lanes, num, zoom, type View } from '../timeline';
import { dm, dmy, leftText } from '../ui';
import type { Row } from './Projects';
import { StepForm } from './StepForm';
import { TimeBar, TimeGrid, TimeHead, usePan, useSpanView, useWheel, useWidth } from './TimeBar';

type Group = 'none' | 'tech' | 'stage';
/** `keys` là đang dời bằng phím mũi tên, thả phím mới lưu một lần. */
interface Drag { project: string; key: string; from: number; day: number; days: number; keys?: boolean }

/** Những màu mà chỉ nhìn chú giải thì chưa biết là mốc nào, nên nhãn luôn phải có tên. */
const shared = (s: { key: string }) => !['khaosat', 'mem', 'cung'].includes(L.kindOf(s));
const LANE = 24, HEAD = 26;
/** Kiểu gọn hay đầy đủ, nhớ trên từng máy. */
const DENSE = 'quan-ly-du-an/tien-do';
const GROUP = 'quan-ly-du-an/nhom', KEY = 'quan-ly-du-an/chu-giai';
const GROUPS: [Group, string][] = [['none', 'Không nhóm, gấp nhất ở trên'], ['tech', 'Nhóm theo người phụ trách'], ['stage', 'Nhóm theo giai đoạn']];
/** Bề rộng chữ ước lượng, đủ để tránh các nhãn đè nhau. */
const textWidth = (s: string) => s.length * 7 + 8;

/** Ngày của mốc để vẽ: khoảng thì có đầu và cuối, mốc xong thì lấy ngày xong. */

/** Không có `open` là chỉ xem: không bấm được gì trong biểu đồ, và luôn vẽ đầy đủ. `tools` nằm cạnh các nút của thanh thời gian. */
export function Gantt({ rows, open, fresh = 0, span = null, tools }: { rows: Row[]; open?: (id: string) => void; fresh?: number; span?: Span | null; tools?: ReactNode }) {
  const dense = useStored(DENSE) !== 'day-du' && !!open;
  const { db } = useStore();
  const access = useAccess();
  const now = L.today(), today = num(now), set = settingsOf(db), hue = stepHue(set);
  const { home, view, setChosen } = useSpanView(open ? 'du-an/khung' : 'tv/khung', span, today);
  const grouped = useStored(GROUP), group: Group = (open && GROUPS.find(g => g[0] === grouped)?.[0]) || 'none', key = useStored(KEY) !== 'an' || !open;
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
  useWheel(head, view, setChosen);

  const px = (n: number) => ((n - view.at) / view.days) * width;
  const inside = (x: number, w: number) => Math.max(0, Math.min(width - w, x));
  const todayIn = today >= view.at && today <= view.at + view.days;
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? 'Chưa phân công';

  const can = (row: Row, s: L.Step) => movable(access, row, s);

  const onDown = (e: PointerEvent<HTMLButtonElement>, row: Row, s: L.Step) => {
    moved.current = false;
    setDrag(null);
    if (e.button !== 0 || !can(row, s)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ project: row.id, key: s.key, from: e.clientX, day: width / view.days, days: 0 });
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || drag.keys) return;
    // Không nút nào đang giữ: lượt kéo đã kết thúc ở chỗ khác.
    if (!e.buttons) return setDrag(null);
    const days = Math.round((e.clientX - drag.from) / drag.day);
    if (days) moved.current = true;
    if (days !== drag.days) setDrag({ ...drag, days });
  };
  /** Dời đúng mốc đang kéo, không phải mốc nằm dưới con trỏ lúc thả. Lấy từ `rows` vì mốc trên biểu đồ đang mang ngày đã dịch. */
  const onUp = () => {
    const row = rows.find(r => r.id === drag?.project), step = row?.steps.find(x => x.key === drag?.key);
    if (drag?.days && row && step) shiftStep(row, step, drag.days);
    setDrag(null);
  };
  const onKey = (e: KeyboardEvent, row: Row, s: L.Step) => {
    if (e.key === 'Escape' && drag) { e.preventDefault(); moved.current = !drag.keys; return setDrag(null); }
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const days = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!days || !can(row, s) || (drag && !drag.keys)) return;
    e.preventDefault();
    const same = drag?.project === row.id && drag.key === s.key;
    setDrag({ project: row.id, key: s.key, from: 0, day: 1, days: (same ? drag.days : 0) + days, keys: true });
  };
  const offKey = () => { if (drag?.keys) onUp(); };
  const onClick = (row: Row, s: L.Step) => {
    if (moved.current) { moved.current = false; return; }
    if (L.kindOf(s) === 'han') open?.(row.id); else setEdit({ project: row.id, step: s });
  };

  const pan = usePan(view, width, setChosen);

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
    const p = db.projects.find(x => x.id === r?.id); // dòng biểu đồ có thêm các phần chỉ để vẽ, không được lưu theo dự án
    if (p && s) return openMenu(e, `${s.name}${s.plan || s.done ? `, ${dmy(s.done || s.plan)}` : ''}`, stepMenu(access, p, s));
    if (r && p) return openMenu(e, p.company, projectMenu(db, access, p, { day, go: () => goTo(r) }));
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
    : group === 'stage' ? allStages(set).map(k => [k, stageName(set, k), rows.filter(r => r.stage === k)])
      : [...db.people.map((p): [string, string, Row[]] => [p.id, p.name, rows.filter(r => r.tech === p.id)]),
        ['-', 'Chưa phân công', rows.filter(r => !db.people.some(p => p.id === r.tech))]];

  /** Vẽ một dòng: thanh từ ngày ký đến hạn, và các mốc xếp làn bên dưới. */
  const track = (id: string, r: Row, list: readonly L.Step[], due: L.Step | undefined, end: string | undefined) => {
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
    const marks = [...L.groupBy(items.filter(i => (i.x + i.w > 0 && i.x < width) || isDragged(r, i.s)), i => String(place.lane.get(i.s.key))).values()].flatMap(row => {
      row.sort((a, b) => a.x - b.x);
      let used = 0;
      return row.map((i, n) => {
        // Chỉ thanh dài mới cắt theo mép khung, chấm tròn mà cắt thì méo. Mốc đang kéo ra ngoài thì đứng ở mép: gỡ khỏi trang là mất luôn lượt kéo.
        const held = isDragged(r, i.s), x = held ? inside(i.x, 14) : i.isRange ? Math.max(0, i.x) : i.x, w = i.isRange ? Math.max(held ? 14 : 0, Math.min(width, i.x + i.w) - x) : i.w, end = x + w, next = row[n + 1]?.x ?? Infinity;
        const right = (t: string) => end + textWidth(t) <= Math.min(width, next), left = (t: string) => next === Infinity && x - textWidth(t) >= used;
        const short = shared(i.s) ? [i.full] : [i.full, i.when];
        const label = short.find(t => right(t) || left(t)) ?? '', flip = label ? !right(label) : end + textWidth(i.full) + 16 > width;
        used = label && !flip ? end + textWidth(label) : end;
        return { ...i, x, w, label, flip, lane: place.lane.get(i.s.key) ?? 0 };
      });
    });

    const visible = !!start && !!end && num(end) + 1 > view.at && num(start) < view.at + view.days;
    const dueAt = due?.plan ? px(num(due.plan) + 1) : -1, dueX = due && isDragged(r, due) ? inside(dueAt, 0) : dueAt, over = !paused && due?.state === 'late';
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
            title={`${due.name} ${dmy(due.plan)}`} aria-label={`${r.company}: ${dueText}/${due.plan.slice(0, 4)}${due.product ? '' : ', thời hạn hợp đồng'}`}
            onPointerDown={e => onDown(e, r, due)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}
            onKeyDown={e => onKey(e, r, due)} onKeyUp={offKey} onBlur={offKey} onClick={() => onClick(r, due)}><i /><span>{dueText}</span></button>
        )}
        {/* Tên đọc được phải chứa đúng chữ hiện cạnh mốc, để gọi bằng giọng nói được. */}
        {marks.map(({ s, x, w, isRange, from, to, full, label, flip, lane }) => {
          const said = `${s.name}, ${s.done ? 'xong' : s.state === 'late' ? 'trễ, dự kiến' : 'dự kiến'} ${isRange ? `${dmy(from)} đến ` : ''}${dmy(to)}`;
          return (
            <button type="button" key={s.key} data-step={s.key} disabled={!open} className={`pg-step c-${hue(s)} ${s.state}${isRange ? ' range' : ''}${can(r, s) ? ' can' : ''}${isDragged(r, s) ? ' on' : ''}${flip ? ' flip' : ''}`}
              style={{ top: HEAD + lane * LANE, ...(flip ? { right: width - x - w } : { left: x }) }} title={said} aria-label={`${r.company}: ${full}/${to.slice(0, 4)}, ${s.done ? 'xong' : s.state === 'late' ? 'trễ' : 'dự kiến'}`}
              onPointerDown={e => onDown(e, r, s)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}
              onKeyDown={e => onKey(e, r, s)} onKeyUp={offKey} onBlur={offKey} onClick={() => onClick(r, s)}>
              <i style={{ width: w }} /><span data-full={full}>{label}</span>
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
    const duesOf = (list: readonly L.Step[]) => list.filter(s => L.kindOf(s) === 'han' && s.plan).sort((a, b) => a.plan.localeCompare(b.plan)), dues = duesOf(steps), still = duesOf(r.steps);
    // Thu gọn: chỉ mốc chung, việc kế tiếp và hạn gần nhất chưa xong, để hợp đồng nhiều báo cáo vẫn đọc được. Chọn theo ngày đã lưu, kéo hạn này qua hạn kia thì vẫn là hạn đang kéo.
    const near = still.find(s => s.state !== 'done') ?? still.at(-1), due = dues.find(s => s.key === near?.key);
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
              <div className="pg-sub"><span className={'tag s-' + stageTone(r.stage)}>{stageName(set, r.stage)}</span>{next || (many && <span className="pg-next">{ready}/{r.products.length} sản phẩm</span>)}</div>
            </div> : <div>
              {open ? <button type="button" className="link" onClick={() => open(r.id)}>{r.company}</button> : <b>{r.company}</b>}
              <div className="gmeta">{extraOf(db, r) && <span>{extraOf(db, r)}</span>}<span className={'tag s-' + stageTone(r.stage)}>{stageName(set, r.stage)}</span>{group !== 'tech' && <span>{name(r.tech)}</span>}{L.waited(r, now) !== null && r.waiting && <span className="tag wait">{waitName(set, r.waiting)} {L.waited(r, now)} ngày</span>}{many && <span className="done-pill">{ready}/{r.products.length} sản phẩm</span>}</div>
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
        {tools}
        <button type="button" className="drop" aria-haspopup="menu" onClick={e => dropMenu(e, '', [
          ...GROUPS.map(([k, label]) => ({ label: k === 'tech' ? `Nhóm theo ${inText(roleOr(settingsOf(db), 'KT', 'người phụ trách'))}` : label, checked: group === k, run: () => store(GROUP, k) })), '-',
          { label: 'Dòng gọn', checked: dense, run: () => store(DENSE, 'gon') }, { label: 'Dòng đầy đủ', checked: !dense, run: () => store(DENSE, 'day-du') }, '-',
          { label: 'Chú giải màu', checked: key, run: () => store(KEY, key ? 'an' : null) },
          innerWidth <= 520 && { label: 'Toàn bộ thời gian', run: () => setChosen(fit(all)) },
        ])}>Hiển thị</button>
      </TimeBar>
      {key && <div className="pg-tools">
        <p className="legend">
          {stepKeys(rows, set).map(x => <span key={x.hue} title={x.title}><i className={`mark c-${x.hue}`} />{x.label}</span>)}
          <span className="cut"><i className="mark c-khac" />Chưa xong</span><span><i className="mark c-khac done" />Đã xong</span><span><i className="mark c-khac late" />Trễ</span><span><i className="mark c-khac long" />Kéo dài nhiều ngày</span>
          <span className="cut"><i className="pg-key" />Từ ngày ký đến hạn</span><span><i className="pg-key over" />Quá hạn</span>{rows.some(r => r.stage === 'tamdung') && <span><i className="pg-key paused" />Tạm dừng</span>}
        </p>
      </div>}
      <div className="scroll" tabIndex={0} role="region" aria-label="Tiến độ dự án" hidden={!rows.length}>
        <div className={dense ? 'gantt pan dense' : 'gantt pan'} style={{ minWidth: __WEB__ ? undefined : 860 }} {...pan} onContextMenu={onMenu}>
          <div className="grow ghead">
            <div className="gname">Dự án</div>
            <TimeHead at={head} view={view} width={width} />
          </div>
          <TimeGrid view={view} width={width} />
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
