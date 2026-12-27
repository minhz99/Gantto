// Menu chuột phải và hộp thoại mở từ menu. Cả ứng dụng chỉ có một chỗ hiện, là <MenuHost /> trong App.
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { pageZoom } from './personal';

export interface Action {
  label: string; run?: () => void;
  /** Mở tiếp một danh sách. `title` là dòng đầu của danh sách đó. */
  items?: Entry[]; title?: string;
  danger?: boolean; checked?: boolean; off?: boolean;
}
/** '-' là đường kẻ. Giá trị rỗng bị bỏ qua, để viết điều kiện ngay trong danh sách. */
export type Entry = Action | '-' | false | null | undefined | '';

interface Shown { x: number; y: number; title: string; items: Entry[] }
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
/** Mở danh sách ngay dưới nút vừa bấm. */
export function dropMenu(e: { currentTarget: HTMLElement; preventDefault: () => void }, title: string, items: Entry[]) {
  const b = e.currentTarget.getBoundingClientRect();
  openMenu({ clientX: b.left, clientY: b.bottom + 4, preventDefault: () => e.preventDefault() }, title, items);
}
export const openDialog = (render: (close: () => void) => ReactNode) => showDialog(render);

/** Mục xoá: bấm vào thì hỏi lại ngay trong menu. */
export const askFirst = (label: string, question: string, run: () => void): Action =>
  ({ label, danger: true, title: question, items: [{ label: 'Xoá', danger: true, run }, { label: 'Giữ lại', run: () => {} }] });

export function MenuHost() {
  const [menu, setMenu] = useState<Shown | null>(null);
  const [dialog, setDialog] = useState<{ render: (close: () => void) => ReactNode; id: number } | null>(null);
  useEffect(() => {
    let id = 0;
    show = setMenu;
    showDialog = render => setDialog(render && { render, id: ++id });
    return () => { show = () => {}; showDialog = () => {}; };
  }, []);
  return (
    <>
      {menu && <Menu key={`${menu.x} ${menu.y} ${menu.title}`} {...menu} onClose={() => setMenu(null)} />}
      {dialog && <Fragment key={dialog.id}>{dialog.render(() => setDialog(null))}</Fragment>}
    </>
  );
}

function Menu({ x, y, title, items, onClose }: Shown & { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [path, setPath] = useState<{ title: string; items: Entry[] }[]>([{ title, items }]);
  const [pos, setPos] = useState({ left: x, top: y });
  const page = path[path.length - 1], list = tidy(page.items);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  // Luôn nằm trọn trong cửa sổ, kể cả khi mở danh sách dài hơn.
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    const z = pageZoom();
    if (box) setPos({ left: Math.max(8, Math.min(x, innerWidth - box.width - 8)) / z, top: Math.max(8, Math.min(y, innerHeight - box.height - 8)) / z });
    ref.current?.focus();
  }, [x, y, path]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const away = (e: Event) => { if (!(e.target instanceof Node && ref.current?.contains(e.target))) close.current(); };
    const gone = () => close.current();
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('scroll', away, true);
    document.addEventListener('wheel', away, true);
    addEventListener('resize', gone);
    addEventListener('blur', gone);
    addEventListener('hashchange', gone);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('scroll', away, true);
      document.removeEventListener('wheel', away, true);
      removeEventListener('resize', gone);
      removeEventListener('blur', gone);
      removeEventListener('hashchange', gone);
      if (before?.isConnected && document.activeElement === document.body) before.focus({ preventScroll: true });
    };
  }, []);

  const back = () => setPath(path.slice(0, -1));
  const pick = (a: Action) => {
    if (a.items) return setPath([...path, { title: a.title ?? a.label, items: a.items }]);
    onClose();
    a.run?.();
  };
  const key = (e: KeyboardEvent) => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>('[role^=menuitem]:not(:disabled)') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go: Record<string, () => void> = {
      ArrowDown: () => all[(at + 1) % all.length]?.focus(), ArrowUp: () => all[at <= 0 ? all.length - 1 : at - 1]?.focus(),
      Home: () => all[0]?.focus(), End: () => all.at(-1)?.focus(),
      ArrowRight: () => { if (all[at]?.dataset.more) all[at].click(); },
      ArrowLeft: () => { if (path.length > 1) back(); },
      Escape: () => (path.length > 1 ? back() : onClose()), Tab: onClose,
    };
    if (!go[e.key]) return;
    e.preventDefault();
    go[e.key]();
  };
  return (
    <div className="menu" role="menu" aria-label={page.title} tabIndex={-1} ref={ref} style={pos} onKeyDown={key} onContextMenu={e => e.preventDefault()}>
      {path.length > 1 ? <button type="button" role="menuitem" className="menu-back" onClick={back}><span aria-hidden="true">‹</span>{page.title}</button>
        : page.title && <div className="menu-title">{page.title}</div>}
      {list.map((a, i) => (a === '-' ? <hr key={i} /> : (
        <button type="button" key={i} role={a.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={a.checked} data-more={a.items ? 1 : undefined}
          className={a.danger ? 'danger' : ''} disabled={a.off} onClick={() => pick(a)}>
          <span>{a.label}</span>{a.items ? <b aria-hidden="true">›</b> : a.checked ? <b aria-hidden="true">✓</b> : null}
        </button>
      )))}
    </div>
  );
}
