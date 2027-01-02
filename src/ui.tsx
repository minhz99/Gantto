import './palette.css';
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ConflictError } from './changes';
import { COLORS, HUES, hueName, TONES } from './settings';
import { addMonths, monthDays, parseDate, today, weekday } from './logic';
import { dmy } from './dates';
import { pageZoom } from './personal';
import { usePhone } from './phone';

export { dm, dmy, wd, leftText } from './dates';

/** Bỏ chữ đầu giống nhau của tên khách hàng, để thanh ngắn vẫn đọc được. */
export const briefName = (name: string) => name.replace(/^(Nhà máy|Công ty TNHH|Công ty CP|Công ty|Toà nhà|Bệnh viện|Khách sạn|Trung tâm)\s+/i, '');

/** Lớp nổi trên trang đóng lại thì đưa con trỏ về chỗ đứng trước khi mở. React gỡ hẳn hộp thoại khỏi trang nên trình duyệt không tự làm việc này. Gọi trước khi con trỏ vào lớp nổi. */
export function useReturn() {
  const before = useRef<Element | null>(null);
  useEffect(() => {
    before.current ??= document.activeElement;
    return () => { const at = before.current; if (at instanceof HTMLElement && at.isConnected && document.activeElement === document.body) at.focus({ preventScroll: true }); };
  }, []);
}

/** Cú thứ hai của bấm đúp. Nút hỏi lại hiện ra đúng chỗ nút vừa bấm, nên không bỏ qua cú này thì bấm đúp là đồng ý luôn mà chưa kịp đọc. */
export const secondClick = (e: { detail: number }) => e.detail > 1;
/** Hộp thoại, menu, thẻ nổi đóng ngay ở cú bấm đầu, nên cú thứ hai của bấm đúp trúng thứ nằm bên dưới, như ô ngày của lịch, và mở thêm một hộp khác. Hộp thoại vừa mở thì cú đó trúng một ô trong hộp. Bỏ cú đó và các cú liền sau. */
export function swallowSecond() {
  const stop = (e: globalThis.MouseEvent) => { if (secondClick(e)) { e.preventDefault(); e.stopPropagation(); } else off(); };
  // Danh sách chọn mở ngay từ lúc nhấn xuống, trước khi có click.
  const off = () => ['mousedown', 'click'].forEach(x => removeEventListener(x, stop as EventListener, true));
  ['mousedown', 'click'].forEach(x => addEventListener(x, stop as EventListener, true));
  setTimeout(off, 600);
}

/** Đến ngày bị đẩy khi Từ ngày vượt qua nó. Sửa năm trước rồi mới tới ngày, tháng thì giữa chừng là một ngày xa hơn hẳn, nên nhớ Đến ngày chưa bị đẩy để tính lại từ đó. */
export function useEnd(end: string): (from: string) => string {
  const [last, setLast] = useState({ real: end, shown: end }), real = last.shown === end ? last.real : end;
  return from => { const shown = real && from > real ? from : real; setLast({ real, shown }); return shown; };
}

/** `guard` là hộp thoại có gì để mất: đã sửa mà đóng thì hỏi lại. `dirty` báo thêm những thay đổi không qua ô nhập.
 * `busy` là máy chủ đang làm việc không rút lại được, đóng lúc này là mất kết quả chỉ hiện một lần, nên chưa cho đóng. */
/** Các hộp thoại đang mở, hộp sau nằm trên. Hộp thoại che mọi thứ ngoài nó, nên thẻ báo phải nằm trong hộp trên cùng mới đọc và bấm được. */
let opened: HTMLDialogElement[] = [];
const watching = new Set<() => void>(), setOpened = (list: HTMLDialogElement[]) => { opened = list; watching.forEach(f => f()); };
const watchOpened = (f: () => void) => { watching.add(f); return () => { watching.delete(f); }; };
export function Toast({ role, children }: { role: 'alert' | 'status'; children: ReactNode }) {
  const top = useSyncExternalStore(watchOpened, () => opened.at(-1)), box = <div className="toast" role={role}>{children}</div>;
  return top ? createPortal(box, top) : box;
}

export function Modal({ title, onClose, children, guard, dirty, busy }: { title: string; onClose: () => void; children: ReactNode; guard?: boolean; dirty?: boolean; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), phone = usePhone();
  const id = useId();
  const [touched, setTouched] = useState(false);
  const [asking, setAsking] = useState(false);
  /** Chỗ đang sửa lúc bị hỏi có bỏ thay đổi không. */
  const stood = useRef<Element | null>(null);
  useReturn();
  useEffect(() => {
    const el = ref.current;
    if (!el || el.open) return;
    el.showModal();
    // Trình duyệt tự chọn nút "Đóng" vì nó đứng đầu. Ô cần nhập trước thì tiện hơn.
    el.querySelector<HTMLElement>('[data-first]')?.focus();
  }, []);
  useEffect(() => { const el = ref.current!; setOpened([...opened, el]); return () => setOpened(opened.filter(x => x !== el)); }, []);
  useEffect(() => { swallowSecond(); return swallowSecond; }, []);
  // Nút vừa bấm bị khoá nên con trỏ ra khỏi hộp thoại, lúc đó bấm Esc hai lần là trình duyệt tự đóng hộp mà không hỏi.
  useEffect(() => {
    if (!busy) return;
    const stay = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault(); };
    addEventListener('keydown', stay, true);
    return () => removeEventListener('keydown', stay, true);
  }, [busy]);
  const leave = () => { if (busy) return; if (guard && (touched || dirty)) { stood.current = document.activeElement; setAsking(true); } else onClose(); };
  // Chọn sửa tiếp thì về đúng chỗ đang sửa. Đã bấm nút "Đóng" thì nút đó vừa được vẽ lại.
  useEffect(() => {
    const at = stood.current;
    if (asking || !at) return;
    stood.current = null;
    (at.isConnected ? at as HTMLElement : ref.current?.querySelector<HTMLElement>('header button'))?.focus();
  }, [asking]);
  const escape = () => {
    // Esc đóng danh sách đang thả xuống trước, rồi mới tới hộp thoại.
    const list = ref.current?.querySelector<HTMLElement>('.pick-open[aria-expanded=true]');
    if (list) { list.click(); list.focus(); } else if (asking) setAsking(false); else leave();
  };
  /** Trên điện thoại, chạm ra ngoài hộp thoại là đóng. */
  const outside = (e: MouseEvent) => {
    const b = ref.current?.getBoundingClientRect();
    if (b && e.target === ref.current && (e.clientY < b.top || e.clientX < b.left || e.clientX > b.right)) leave();
  };
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onInput={e => { if ((e.target as HTMLInputElement).type !== 'search') setTouched(true); }} onClick={phone ? outside : undefined}
      onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); escape(); } }}
      onCancel={e => { if (e.target === ref.current) { e.preventDefault(); escape(); } }}>
      {asking ? <header className="asking" role="alertdialog" aria-label="Chưa lưu thay đổi">
        <h2 id={id}>Chưa lưu thay đổi</h2>
        <div className="row"><button type="button" autoFocus onClick={() => setAsking(false)}>Sửa tiếp</button><button type="button" className="danger" disabled={busy} onClick={e => { if (!secondClick(e)) onClose(); }}>Bỏ thay đổi</button></div>
      </header> : <header>
        <h2 id={id}>{title}</h2>
        <button type="button" className="ghost" disabled={busy} onClick={leave}>Đóng</button>
      </header>}
      {children}
    </dialog>
  );
}

/** Người khác vừa sửa đúng chỗ này trong lúc biểu mẫu đang mở. */
export function Clash({ on, gone }: { on: boolean; /** Mục này không còn nữa. */ gone?: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  // `on` là vừa bấm Lưu mà không lưu được: hộp dài thì câu báo nằm ngoài chỗ đang thấy, tưởng là bấm không ăn.
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'nearest' }); }, [on]);
  return gone || on ? <p className="warn wide" role="alert" ref={ref}>{gone ? 'Người khác vừa xoá mục này.' : 'Người khác vừa sửa đúng phần này. Đóng rồi mở lại để xem bản mới nhất.'}</p> : null;
}
/** Thêm một dòng rồi đưa con trỏ vào ô tên còn trống của nó (`data-name`), để gõ luôn. */
export function addRow(box: Element | null | undefined, add: () => void) {
  add();
  requestAnimationFrame(() => [...box?.querySelectorAll<HTMLInputElement>('input[data-name]') ?? []].filter(x => !x.value).at(-1)?.focus());
}
/** Chạy `make`, trả về null nếu hai người cùng sửa một chỗ. */
export function unlessClash<T>(make: () => T): T | null {
  try { return make(); } catch (e) { if (e instanceof ConflictError) return null; throw e; }
}

/** Nút xoá hỏi lại ngay tại chỗ. */
export function DeleteButton({ label, name, sure, busy, onDelete }: { label: string; /** Tên đầy đủ cho trình đọc màn hình khi nhãn ngắn. */ name?: string; sure: string; /** Đang xoá. */ busy?: boolean; onDelete: () => void }) {
  /** null là chưa hỏi lần nào. Giữ lại thì con trỏ về nút xoá. */
  const [ask, setAsk] = useState<boolean | null>(null);
  if (!ask) return <button type="button" className="danger" aria-label={name} autoFocus={ask === false} disabled={busy} onClick={() => setAsk(true)}>{label}</button>;
  return <div className="row"><button type="button" className="danger solid" disabled={busy} onClick={e => { if (!secondClick(e)) onDelete(); }}>{sure}</button><button type="button" autoFocus disabled={busy} onClick={() => setAsk(false)}>Giữ lại</button></div>;
}

/** Xoá một dòng trong danh sách sửa được. Con trỏ đang ở dòng đó thì sang nút xoá của dòng kế, hết dòng thì về nút thêm (`data-add`) hoặc ô đầu của biểu mẫu bên dưới (`data-first`), nếu không thì nó rơi về đầu trang. */
export function dropRow(drop: () => void) {
  const row = document.activeElement?.closest<HTMLElement>('li, .trip-gear > div'), list = row?.parentElement, box = list?.parentElement;
  const at = row && list ? [...list.children].indexOf(row) : 0;
  const add = row && [...box?.querySelectorAll<HTMLElement>('[data-add], [data-first]') ?? []].find(x => row.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
  drop();
  if (!row || !list || !box) return;
  requestAnimationFrame(() => {
    if (box.contains(document.activeElement)) return;
    const next = list.isConnected ? list.children[Math.min(at, list.children.length - 1)] : undefined;
    const to = next?.querySelector<HTMLElement>('button:is(.danger, .ghost):not(:disabled)') ?? next?.querySelector<HTMLElement>(':is(input, select, button):not(:disabled)') ?? add;
    to?.focus();
  });
}
/** Đi giữa các thẻ bằng phím mũi tên, gắn vào khung `role="tablist"`. `down` là các thẻ có thể xếp dọc. */
export function tabKeys(e: KeyboardEvent<HTMLElement>, down = false) {
  const by = e.key === 'ArrowRight' || (down && e.key === 'ArrowDown') ? 1 : e.key === 'ArrowLeft' || (down && e.key === 'ArrowUp') ? -1 : 0;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')], to = all[all.indexOf(e.target as HTMLElement) + by];
  if (!by || !to) return;
  e.preventDefault();
  to.focus();
  to.click();
}

/** Bấm hoặc chuyển sang chỗ khác thì đóng khung đang thả xuống: danh sách chọn, lịch, bảng màu. */
export function useOutside(box: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => {
      const at = e.target as Node, me = box.current;
      // Bấm vào nhãn thì hộp thoại chứa danh sách được trỏ tới, không phải là rời đi.
      if (!me?.contains(at) && !(e.type === 'focusin' && at.contains(me))) close();
    };
    document.addEventListener('pointerdown', out);
    document.addEventListener('focusin', out);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('focusin', out); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}

/** Khung thả xuống của lịch và danh sách chọn. Nằm ở lớp trên cùng của trang nên hộp thoại và hàng nút dính ở đáy không che mất. Đứng dưới phần tử chứa nó, dưới đó hết chỗ thì đứng phía trên, và luôn trọn trong cửa sổ. `wide` là rộng bằng phần tử chứa. */
export function Drop({ className, label, wide, children }: { className: string; label: string; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, z = pageZoom();
    let up: boolean | undefined; // chọn một lần lúc mở, để gõ tìm cho danh sách ngắn lại thì khung không nhảy chỗ
    const place = () => {
      const a = el.parentElement!.getBoundingClientRect();
      if (wide) el.style.width = `${a.width / z}px`;
      const b = el.getBoundingClientRect(), under = a.bottom + 4, over = a.top - 4 - b.height;
      up ??= under + b.height > innerHeight - 8 && over >= 8;
      el.style.top = `${Math.max(8, Math.min(up ? over : under, innerHeight - b.height - 8)) / z}px`;
      el.style.left = `${Math.max(8, Math.min(a.left, innerWidth - b.width - 8)) / z}px`;
    };
    el.togglePopover?.(true); // trình duyệt cũ không có thì khung vẫn hiện, chỉ là nằm trong hộp thoại
    place();
    const size = new ResizeObserver(place);
    size.observe(el);
    addEventListener('scroll', place, true);
    addEventListener('resize', place);
    return () => { size.disconnect(); removeEventListener('scroll', place, true); removeEventListener('resize', place); };
  }, [wide]);
  return <div className={`drop-box ${className}`} role="group" aria-label={label} popover="manual" ref={ref}>{children}</div>;
}

/** Tên của ô nằm trong Field. Ô ngày cần tới vì trong nhãn của nó còn có nút lịch, trình duyệt gộp cả chữ của nút vào tên. */
const FieldName = createContext<string | undefined>(undefined);
/** Ô ngày luôn hiện ngày/tháng/năm. Ô có sẵn của trình duyệt theo ngôn ngữ của Windows, máy tiếng Anh sẽ hiện tháng trước ngày. `label` là tên cho trình đọc màn hình khi ô không nằm trong Field. */
export function DateInput({ label, value, onChange, min = '', max = '', required, disabled }: { label?: string; value: string; onChange: (d: string) => void; min?: string; max?: string; required?: boolean; disabled?: boolean }) {
  const named = useContext(FieldName);
  /** Chữ đang gõ, và ngày lúc gõ. Ngày đổi từ chỗ khác thì bỏ chữ gõ dở. */
  const [draft, setDraft] = useState<{ text: string; of: string } | null>(null);
  /** Tháng đang mở trên lịch, null là lịch đang đóng. */
  const [month, setMonth] = useState<string | null>(null);
  const text = useRef<HTMLInputElement>(null), box = useRef<HTMLSpanElement>(null);
  const typed = draft && (draft.of === value || parseDate(draft.text, today()) === value) ? draft.text : null, read = typed === null ? value : parseDate(typed, today());
  const error = read === null ? 'Ngày không đúng' : read && min && read < min ? `Phải từ ${dmy(min)}` : read && max && read > max ? `Không được sau ${dmy(max)}` : '';
  useEffect(() => text.current?.setCustomValidity(error), [error]);
  useOutside(box, !!month, () => setMonth(null));
  const finish = () => { if (typed !== null && read !== null) { if (read !== value) onChange(read); setDraft(null); } };
  return (
    <span className="date" ref={box} onKeyDown={e => { if (e.key === 'Escape' && month) { e.preventDefault(); e.stopPropagation(); setMonth(null); text.current?.focus(); } }}>
      <input ref={text} aria-label={label} aria-labelledby={label ? undefined : named} disabled={disabled} inputMode="numeric" autoComplete="off" placeholder="dd/mm/yyyy" required={required} aria-invalid={error ? true : undefined} value={typed ?? dmy(value)}
        onChange={e => {
          setDraft({ text: e.target.value, of: value });
          // Gõ đủ năm thì ghi ngay, gõ tắt thì đợi rời ô. Gõ liền thì đủ 8 số mới là đủ năm: 2012 có thể là đoạn đầu của 20122026.
          const d = parseDate(e.target.value, today());
          if (d !== null && (!d || /\D\d{4}$|^\d{8}$|^\d{4}-/.test(e.target.value.trim())) && d !== value) onChange(d);
        }}
        onBlur={finish} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' && read !== null && read !== value) { e.preventDefault(); finish(); } }} />
      <button type="button" disabled={disabled} tabIndex={-1} aria-label="Chọn trên lịch" aria-expanded={!!month} onClick={() => setMonth(month ? null : (value || today()).slice(0, 7))}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11v9.5h-11zM2.5 7h11M5.5 2v3M10.5 2v3" /></svg></button>
      {month && <Calendar month={month} value={value} min={min} max={max} onMonth={setMonth} onPick={d => { setDraft(null); onChange(d); setMonth(null); text.current?.focus(); }} />}
    </span>
  );
}

function Calendar({ month, value, min, max, onMonth, onPick }: { month: string; value: string; min: string; max: string; onMonth: (m: string) => void; onPick: (d: string) => void }) {
  const days = monthDays(month), now = today();
  return (
    <Drop className="cal" label="Chọn ngày">
      <div className="cal-head">
        <button type="button" aria-label="Tháng trước" onClick={() => onMonth(addMonths(month, -1))}>‹</button>
        <b>Tháng {Number(month.slice(5))}/{month.slice(0, 4)}</b>
        <button type="button" aria-label="Tháng sau" onClick={() => onMonth(addMonths(month, 1))}>›</button>
      </div>
      <div className="cal-grid">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(w => <small key={w}>{w}</small>)}
        {Array.from({ length: (weekday(days[0]) + 6) % 7 }, (_, i) => <span key={i} />)}
        {days.map(d => <button key={d} type="button" disabled={(!!min && d < min) || (!!max && d > max)} aria-pressed={d === value} className={d === now ? 'today' : undefined} onClick={() => onPick(d)}>{Number(d.slice(8))}</button>)}
      </div>
    </Drop>
  );
}

/** Ô màu, bấm vào thì mở bảng màu. Hàng đầu là 6 màu có sẵn, dưới là bảng màu đầy đủ, phím mũi tên để đi giữa các ô. */
export function ColorPick({ label, value, disabled, onChange }: { label: string; value: number; disabled?: boolean; onChange: (n: number) => void }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLSpanElement>(null), first = COLORS.length + 1;
  const close = () => { setOpen(false); box.current?.querySelector('button')?.focus(); };
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('.palette [tabindex="0"]')?.focus();
  }, [open]);
  useOutside(box, open, () => setOpen(false));
  const rows = [COLORS.map((_, i) => i + 1), ...Array.from({ length: TONES }, (_, t) => Array.from({ length: HUES }, (_, h) => first + h * TONES + t))];
  const move = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(); }
    const [dr, dc] = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, number[]>)[e.key] ?? [0, 0];
    if (!dr && !dc) return;
    e.preventDefault();
    const at = Number((e.target as HTMLElement).dataset.n), r = rows.findIndex(x => x.includes(at)), row = rows[r + dr] ?? rows[r];
    box.current?.querySelector<HTMLElement>(`.palette [data-n="${row[Math.min(Math.max(rows[r].indexOf(at) + dc, 0), row.length - 1)]}"]`)?.focus();
  };
  return (
    <span className="color-pick" ref={box}>
      <button type="button" disabled={disabled} aria-label={`${label}: ${hueName(value)}`} aria-expanded={open} onClick={() => setOpen(!open)}><i className={`dot w-${value}`} /></button>
      {open && <div onKeyDown={move}><Drop className="palette" label={label}>{rows.map((row, r) => (
        <div key={r}>{row.map(n => <button key={n} type="button" data-n={n} className={`w-${n}`} aria-label={hueName(n)} aria-pressed={n === value} tabIndex={n === (value || 1) ? 0 : -1} onClick={() => { onChange(n); close(); }} />)}</div>
      ))}</Drop></div>}
    </span>
  );
}

/** Biểu mẫu dài trong trang vừa đóng thì trang ngắn lại và chỗ đang xem trôi sang phần khác: đưa phần chứa nó về trước mắt. */
export function useStay<T extends HTMLElement>(open: boolean) {
  const box = useRef<T>(null), was = useRef(open);
  useEffect(() => {
    if (was.current && !open) box.current?.scrollIntoView({ block: 'nearest' });
    was.current = open;
  }, [open]);
  return box;
}

/** Bảng rộng hơn màn hình thì mở ra là thấy cột hiện tại. `key` đổi thì cuộn lại. */
export function useNowShown(key: string) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, at = el?.querySelector<HTMLElement>('thead .now'), name = el?.querySelector<HTMLElement>('thead .name');
    if (!el) return;
    if (!at || !name) { el.scrollLeft = 0; return; }
    /** Cuộn tới đâu thì cột này nằm sát cột tên. Trừ lề của bảng so với khung ngoài. */
    const edge = (x: HTMLElement) => x.offsetLeft - (x.closest('table')?.offsetLeft ?? 0) - name.offsetWidth;
    const want = Math.min(el.scrollWidth - el.clientWidth, edge(at) - (el.clientWidth - name.offsetWidth - at.offsetWidth) / 2);
    // Dừng ở mép một cột, kẻo cột cạnh cột tên bị che mất một phần, như 25 đọc thành 5. Hôm nay nằm sát mép phải thì vẫn phải thấy đủ.
    const to = Math.max(0, ...[...el.querySelectorAll<HTMLElement>('thead th:not(.name)')].map(edge).filter(x => x <= want));
    el.scrollLeft = edge(at) + name.offsetWidth + at.offsetWidth > to + el.clientWidth ? want : to;
  }, [key]);
  return box;
}

/** Nhấn giữ chuột rồi quét qua nhiều ô. Bấm một ô thì vẫn là bấm bình thường. */
export function useSweep(onDone: (from: string, to: string) => void) {
  const [span, setSpan] = useState<[string, string] | null>(null);
  const live = useRef<[string, string] | null>(null), done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  return {
    span,
    start: (e: PointerEvent, at: string) => {
      if (e.button !== 0 || e.pointerType !== 'mouse') return;
      live.current = [at, at];
      const end = () => {
        removeEventListener('pointerup', end);
        removeEventListener('pointercancel', end);
        const s = live.current;
        live.current = null;
        setSpan(null);
        if (s && s[0] !== s[1]) done.current(...s);
      };
      addEventListener('pointerup', end);
      addEventListener('pointercancel', end);
    },
    over: (at: string) => { if (live.current && live.current[1] !== at) { live.current = [live.current[0], at]; setSpan(live.current); } },
  };
}

/** Ô tên bắt buộc mà chỉ gõ dấu cách thì trình duyệt vẫn coi là đã điền. Thêm vào ô để bị chặn như ô trống. */
export const NOT_BLANK = { pattern: '.*\\S.*', title: 'Tên phải có ít nhất một chữ' };
export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  const id = useId();
  return <label className={wide ? 'field wide' : 'field'}><span id={id}>{label}</span><FieldName value={id}>{children}</FieldName></label>;
}

export function Stepper({ label, onPrev, onNow, onNext, now }: {
  label: string; onPrev: () => void; onNow: () => void; onNext: () => void; now: string;
}) {
  return (
    <div className="stepper">
      <button type="button" onClick={onPrev} aria-label="Lùi">‹</button>
      <strong>{label}</strong>
      <button type="button" onClick={onNext} aria-label="Tiến">›</button>
      <button type="button" onClick={onNow}>{now}</button>
    </div>
  );
}

export function Copy({ text, label = 'Sao chép' }: { text: string; label?: string }) {
  const [done, setDone] = useState<boolean | null>(null);
  return <button type="button" onClick={() => void toClipboard(text).then(setDone)}>{done ? 'Đã sao chép' : done === false ? NO_COPY : label}</button>;
}
export const NO_COPY = 'Máy không cho chép';
/** Chép chữ, trả về có chép được không. Trang không chạy qua https thì trình duyệt không có `clipboard`. */
export async function toClipboard(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
