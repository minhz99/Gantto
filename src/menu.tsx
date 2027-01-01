// Menu chuột phải và hộp thoại mở từ menu. Cả ứng dụng chỉ có một chỗ hiện, là <MenuHost /> trong App.
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { pageZoom } from './personal';
import { usePhone } from './phone';
import { secondClick, swallowSecond } from './ui';

export interface Action {
  label: string; run?: () => void;
  /** Mở tiếp một danh sách. `title` là dòng đầu của danh sách đó. */
  items?: Entry[]; title?: string;
  danger?: boolean; checked?: boolean; off?: boolean;
  /** Nhãn màu đứng trước tên. */
  icon?: ReactNode;
  /** Các nút nhỏ cùng dòng. `name` là tên đầy đủ cho trình đọc màn hình. */
  parts?: { label: string; name: string; checked: boolean; run: () => void }[];
}
/** '-' là đường kẻ. Giá trị rỗng bị bỏ qua, để viết điều kiện ngay trong danh sách. */
export type Entry = Action | '-' | false | null | undefined | '';

/** `top` là mép trên của chỗ vừa bấm: bên dưới không đủ chỗ thì menu nằm phía trên nó. `within` là hộp thoại chứa chỗ đó: hộp thoại che và khoá mọi thứ ở ngoài, nên menu phải nằm trong nó. */
interface Shown { x: number; y: number; top?: number; within?: Element | null; title: string; items: Entry[]; closed?: () => void; /** Nút đã mở danh sách này. */ from?: HTMLElement }
/** Nút vừa được bấm lại lúc danh sách của nó đang mở: cú bấm đó là để đóng. */
let shut: { from: HTMLElement; at: number } | null = null;
let show: (m: Shown | null) => void = () => {};
let showDialog: (d: ((close: () => void) => ReactNode) | null) => void = () => {};

/** Bỏ mục rỗng, và những đường kẻ thừa ở đầu, cuối hoặc liền nhau. */
export function tidy(items: Entry[]): (Action | '-')[] {
  const list = items.filter((x): x is Action | '-' => !!x && (x === '-' || !x.items || tidy(x.items).length > 0));
  return list.filter((x, i) => x !== '-' || (i > 0 && list[i - 1] !== '-' && list.slice(i).some(y => y !== '-')));
}

interface Click { clientX: number; clientY: number; preventDefault: () => void }
export function openMenu(e: Click, title: string, items: Entry[]) {
  e.preventDefault();
  if (tidy(items).length) show({ x: e.clientX, y: e.clientY, title, items });
}
/** Mở danh sách ngay dưới nút vừa bấm. `closed` chạy khi danh sách đóng lại. */
export function dropMenu(e: { currentTarget: HTMLElement; preventDefault: () => void }, title: string, items: Entry[], closed?: () => void) {
  const from = e.currentTarget, b = from.getBoundingClientRect(), again = shut?.from === from && performance.now() - shut.at < 700;
  e.preventDefault();
  shut = null;
  if (again) return closed?.();
  if (!tidy(items).length) return;
  from.setAttribute('aria-expanded', 'true');
  show({ x: b.left, y: b.bottom + 4, top: b.top - 4, within: from.closest('dialog'), title, items, from, closed: () => { from.setAttribute('aria-expanded', 'false'); closed?.(); } });
}
export const openDialog = (render: (close: () => void) => ReactNode) => showDialog(render);

/** Mục xoá: bấm vào thì hỏi lại ngay trong menu. */
export const askFirst = (label: string, question: string, run: () => void): Action =>
  ({ label, danger: true, title: question, items: [{ label: 'Xoá', danger: true, run }, { label: 'Giữ lại', run: () => {} }] });

export function MenuHost() {
  const [menu, setMenu] = useState<Shown | null>(null);
  const [dialog, setDialog] = useState<{ render: (close: () => void) => ReactNode; id: number } | null>(null);
  useEffect(() => {
    let id = 0, last: Shown | null = null;
    show = m => { const before = last; last = m; setMenu(m); before?.closed?.(); };
    showDialog = render => setDialog(render && { render, id: ++id });
    return () => { show = () => {}; showDialog = () => {}; };
  }, []);
  const list = menu && <Menu key={`${menu.x} ${menu.y} ${menu.title}`} {...menu} onClose={() => show(null)} />;
  return (
    <>
      {menu?.within ? createPortal(list, menu.within) : list}
      {dialog && <Fragment key={dialog.id}>{dialog.render(() => setDialog(null))}</Fragment>}
    </>
  );
}

function Menu({ x, y, top, title, items, from, onClose }: Shown & { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null), phone = usePhone();
  /** Chỗ đang đứng trước khi mở, đóng menu thì quay về đó. */
  const opener = useRef(document.activeElement as HTMLElement | null), button = useRef(from);
  const [path, setPath] = useState<{ title: string; items: Entry[] }[]>([{ title, items }]);
  const [pos, setPos] = useState({ left: x, top: y });
  const page = path[path.length - 1], list = tidy(page.items);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  // Luôn nằm trọn trong cửa sổ, kể cả khi mở danh sách dài hơn.
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    const z = pageZoom();
    if (box) {
      const above = top !== undefined && y + box.height > innerHeight - 8 && top - box.height >= 8;
      setPos({ left: Math.max(8, Math.min(x, innerWidth - box.width - 8)) / z, top: above ? (top - box.height) / z : Math.max(8, Math.min(y, innerHeight - box.height - 8)) / z });
    }
    ref.current?.focus();
  }, [x, y, top, path]);
  useEffect(() => {
    const before = opener.current;
    // Tấm nền trên điện thoại tự đóng menu khi nhấc ngón tay. Đóng sớm hơn thì cú chạm lọt xuống trang.
    const away = (e: Event) => {
      if (button.current && e.type === 'pointerdown' && e.target instanceof Node && button.current.contains(e.target)) shut = { from: button.current, at: performance.now() };
      if (!(e.target instanceof Element && (ref.current?.contains(e.target) || e.target.matches('.menu-shade')))) close.current();
    };
    const gone = () => close.current();
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('scroll', away, true);
    document.addEventListener('wheel', away, true);
    addEventListener('resize', gone);
    addEventListener('blur', gone);
    addEventListener('hashchange', gone);
    const el = ref.current;
    el?.addEventListener('cancel', gone); // bấm lùi trang, xem back.ts
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('scroll', away, true);
      document.removeEventListener('wheel', away, true);
      removeEventListener('resize', gone);
      removeEventListener('blur', gone);
      removeEventListener('hashchange', gone);
      el?.removeEventListener('cancel', gone);
      if (before?.isConnected && document.activeElement === document.body) before.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => swallowSecond, []);

  const back = () => setPath(path.slice(0, -1));
  const pick = (a: Action, e: { detail: number }) => {
    if (secondClick(e)) return; // danh sách vừa hiện ra đúng chỗ vừa bấm, chưa kịp đọc. Quay lại danh sách trước cũng vậy
    if (a.items) return setPath([...path, { title: a.title ?? a.label, items: a.items }]);
    onClose();
    a.run?.();
  };
  const key = (e: KeyboardEvent) => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>('.menu-back, [role=none] > :first-child:not(:disabled)') ?? [])];
    const on = document.activeElement as HTMLElement, row = on.closest('.menu-row');
    const at = all.indexOf((row?.firstElementChild ?? on) as HTMLElement);
    const beside = (el?: Element | null) => (el as HTMLElement | null)?.focus();
    const go: Record<string, () => void> = {
      ArrowDown: () => all[(at + 1) % all.length]?.focus(), ArrowUp: () => all[at <= 0 ? all.length - 1 : at - 1]?.focus(),
      Home: () => all[0]?.focus(), End: () => all.at(-1)?.focus(),
      ArrowRight: () => { if (row) beside(on.nextElementSibling); else if (all[at]?.dataset.more) all[at].click(); },
      ArrowLeft: () => { if (row) beside(on.previousElementSibling); else if (path.length > 1) back(); },
      Escape: () => (path.length > 1 ? back() : onClose()), Tab: onClose,
    };
    if (!go[e.key]) return;
    e.preventDefault();
    go[e.key]();
  };
  return (
    <>
    {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events -- tấm nền chỉ để chạm ra ngoài, bàn phím dùng Esc */}
    {phone && <div className="menu-shade" onClick={onClose} />}
    <div className="menu" role="menu" aria-label={page.title} tabIndex={-1} ref={ref} style={pos} onKeyDown={key} onContextMenu={e => e.preventDefault()}>
      {path.length > 1 ? <button type="button" role="menuitem" className="menu-back" onClick={back}><span aria-hidden="true">‹</span>{page.title}</button>
        : page.title && <div className="menu-title">{page.title}</div>}
      {list.map((a, i) => (a === '-' ? <hr key={i} /> : (
        <div key={i} role="none" className={a.parts && 'menu-row'}>
          <button type="button" role={a.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={a.checked} data-more={a.items ? 1 : undefined}
            className={a.danger ? 'danger' : ''} disabled={a.off} onClick={e => pick(a, e)}>
            <span>{a.icon}{a.label}</span>{a.items ? <b aria-hidden="true">›</b> : a.checked ? <b aria-hidden="true">✓</b> : null}
          </button>
          {a.parts?.map(p => <button type="button" key={p.label} role="menuitemradio" aria-checked={p.checked} aria-label={p.name} onClick={e => { if (secondClick(e)) return; onClose(); p.run(); }}>{p.label}</button>)}
        </div>
      )))}
    </div>
    </>
  );
}
