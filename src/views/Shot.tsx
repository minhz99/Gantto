import { useEffect, useRef, useState, type PointerEvent } from 'react';
import '../shot.css';
import { today } from '../logic';
import { DESKTOP } from '../backend';
import { reveal } from '../docs';
import { pageZoom } from '../personal';
import { pickShots, saveShot, shotsDir } from '../pictures';
import { between, scrolls, shoot, whole, type Corner, type Shot } from '../shot';
import { swallowSecond, useReturn } from '../ui';

/** Những khung chụp riêng được. Ngoài các khung này thì tính là cả trang. */
const BLOCKS = '.scroll, .trip-scroll, .trip-tray, .panel, .board, .stats, .legend';
const page = () => document.querySelector('main')!;
interface Box { left: number; top: number; width: number; height: number }
/** Phần đang nhìn thấy của một khung, trừ thanh cuộn. */
const seen = (el: HTMLElement): Box => {
  const b = el.getBoundingClientRect(), z = pageZoom(), left = Math.max(0, b.left), top = Math.max(0, b.top);
  return { left, top, width: Math.min(innerWidth, el === page() ? b.right : b.left + (el.clientLeft + el.clientWidth) * z) - left, height: Math.min(innerHeight, el === page() ? b.bottom : b.top + (el.clientTop + el.clientHeight) * z) - top };
};
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

interface Done { url: string; blob: Blob; name: string; copied: boolean; /** Đã bấm Chép lại. */ again?: boolean; /** Đường dẫn đã lưu, rỗng là trình duyệt tự tải về. */ saved?: string; /** Thư mục không lưu được. */ failed?: string }
type Take = (el: HTMLElement, shot: Shot) => void;

export function ShotButton({ label }: { label: string }) {
  const [on, setOn] = useState(false);
  const [done, setDone] = useState<Done | 'busy' | 'bad' | null>(null);
  const [saving, setSaving] = useState(false);
  /** Con trỏ đang ở trên thẻ báo. */
  const [held, setHeld] = useState(false);
  const url = done && typeof done === 'object' ? done.url : '';
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => {
    if (!done || done === 'busy' || saving || held) return;
    const t = setTimeout(() => setDone(null), 20_000);
    return () => clearTimeout(t);
  }, [done, saving, held]);
  const take: Take = (el, shot) => {
    setOn(false);
    setDone('busy');
    const at = new Date(), two = (n: number) => String(n).padStart(2, '0');
    const picture = shoot(el, shot);
    // Phải xin chép ngay trong lúc bấm, trình duyệt không cho chép muộn hơn. Ảnh xong thì tự vào bộ nhớ tạm.
    const copied = copy(picture).then(async ok => ok || copy(Promise.resolve(await picture)));
    copied.catch(() => {});
    picture.then(async blob => setDone({ blob, url: URL.createObjectURL(blob), copied: await copied, name: `${label} ${today()} ${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}.png` }), () => setDone('bad'));
  };
  const save = async (d: Done, choose = false) => {
    setSaving(true);
    // Trong lúc lưu người dùng có thể đã đóng thông báo hoặc chụp tấm khác.
    const show = (more: Partial<Done>) => setDone(now => (now && typeof now === 'object' && now.url === d.url ? { ...now, saved: undefined, failed: undefined, ...more } : now));
    try { if (!choose || await pickShots()) show({ saved: await saveShot(d.blob, d.name) }); } catch { show({ failed: await shotsDir().catch(() => 'thư mục đã chọn') }); }
    setSaving(false);
  };
  return (
    <>
      <button type="button" className="shot-open" onClick={() => { swallowSecond(); setDone(null); setOn(true); }}><svg viewBox="0 0 18 16" aria-hidden="true"><path d="M1.5 4.5h3.2L6 2.5h6l1.3 2h3.2v9h-15z" /><circle cx="9" cy="8.8" r="2.7" /></svg>Chụp</button>
      {on && <Picker onTake={take} onClose={() => setOn(false)} />}
      {done && <div className="shot-done" role="status" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
        {typeof done === 'object' && <img src={done.url} alt="" />}
        <b>{done === 'busy' ? 'Đang chụp' : done === 'bad' ? 'Không chụp được' : done.copied ? 'Đã chép ảnh vào clipboard' : done.again ? 'Vẫn chưa chép được, bấm Lưu file' : 'Chưa chép được ảnh vào clipboard'}</b>
        {typeof done === 'object' && done.saved !== undefined && <p className="shot-path">{done.saved ? <>Đã lưu vào thư mục <b title={done.saved}>{done.saved.replace(/[\\/][^\\/]*$/, '')}</b></> : 'Đã lưu vào thư mục tải xuống của trình duyệt'}</p>}
        {typeof done === 'object' && done.failed && <p className="shot-path warn" role="alert">Không lưu được vào {done.failed}</p>}
        {done !== 'busy' && <div className="row">
          {typeof done === 'object' && !done.copied && <button type="button" onClick={() => void copy(Promise.resolve(done.blob)).then(copied => setDone(now => (now && typeof now === 'object' && now.url === done.url ? { ...now, copied, again: true } : now)))}>Chép lại</button>}
          {typeof done === 'object' && (done.failed ? <button type="button" disabled={saving} onClick={() => void save(done, true)}>Chọn thư mục khác</button>
            : done.saved === undefined ? <button type="button" disabled={saving} onClick={() => void save(done)}>Lưu file</button>
              : DESKTOP && <button type="button" onClick={() => void reveal(done.saved!).catch(() => {})}>Mở thư mục</button>)}
          <button type="button" onClick={() => { setHeld(false); setDone(null); }}>Đóng</button>
        </div>}
      </div>}
    </>
  );
}

async function copy(picture: Promise<Blob>) {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture })]); return true; } catch { return false; }
}

/** Bấm vào một khung là chụp cả khung, kéo là chụp vùng kéo. Kéo sát mép hoặc lăn chuột thì cuộn tiếp. */
function Picker({ onTake, onClose }: { onTake: Take; onClose: () => void }) {
  const cover = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [dragging, setDragging] = useState(false), since = useRef(0);
  useEffect(() => { since.current = performance.now(); }, []);
  const live = useRef<{ x: number; y: number; from: { x: number; y: number; el: HTMLElement; frame: HTMLElement; corner: Corner; on: boolean } | null }>({ x: -1, y: -1, from: null });

  const under = (x: number, y: number): HTMLElement => {
    const hit = document.elementsFromPoint(x, y).find(e => !cover.current?.contains(e));
    return (page().contains(hit ?? null) && hit!.closest<HTMLElement>(BLOCKS)) || page();
  };
  const corner = (el: HTMLElement, x: number, y: number): Corner => {
    const v = seen(el), b = el.getBoundingClientRect(), z = pageZoom(), inner = el !== page();
    const left = inner ? el.scrollLeft : 0, top = inner ? el.scrollTop : 0;
    return { x: (clamp(x, v.left, v.left + v.width) - b.left) / z + left, y: (clamp(y, v.top, v.top + v.height) - b.top) / z + top, left, top };
  };
  /** Vẽ lại khung sáng theo chỗ chuột và chỗ đang cuộn. */
  const draw = () => {
    const { x, y, from } = live.current;
    if (x < 0) return;
    if (!from?.on) return setBox(seen(from?.el ?? under(x, y)));
    const { frame } = from, { area } = between(from.corner, corner(frame, x, y)), v = seen(frame), b = frame.getBoundingClientRect(), z = pageZoom(), inner = frame !== page();
    const left = b.left + (area.x - (inner ? frame.scrollLeft : 0)) * z, top = b.top + (area.y - (inner ? frame.scrollTop : 0)) * z;
    const l = clamp(left, v.left, v.left + v.width), t = clamp(top, v.top, v.top + v.height);
    setBox({ left: l, top: t, width: clamp(left + area.w * z, l, v.left + v.width) - l, height: clamp(top + area.h * z, t, v.top + v.height) - t });
  };
  const roll = (el: HTMLElement, dx: number, dy: number) => {
    const was = [el.scrollLeft, el.scrollTop];
    if (el !== page()) el.scrollBy(dx, dy);
    if (el === page() || (el.scrollLeft === was[0] && el.scrollTop === was[1])) scrollBy(dx, dy);
  };
  const now = useRef({ draw, roll, under, onClose });
  useEffect(() => { now.current = { draw, roll, under, onClose }; });
  useReturn();

  useEffect(() => {
    const el = cover.current!;
    el.querySelector('button')?.focus({ preventScroll: true });
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const f = live.current.from, k = e.deltaMode ? 24 : 1;
      now.current.roll(f?.on ? f.frame : now.current.under(e.clientX, e.clientY), (e.shiftKey ? e.deltaY : e.deltaX) * k, (e.shiftKey ? 0 : e.deltaY) * k);
      now.current.draw();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); now.current.onClose(); }
      if (e.key !== 'Tab' || document.querySelector('dialog[open]')) return; // màn hình khoá hiện lên trên thì phím là của nó
      // Các nút của trang đang nằm dưới lớp này, nên Tab chỉ đi quanh các nút ở đây.
      e.preventDefault();
      const all = [...el.querySelectorAll('button')], at = all.findIndex(b => b === document.activeElement);
      all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    };
    const again = () => now.current.draw(), gone = () => now.current.onClose();
    el.addEventListener('wheel', wheel, { passive: false });
    addEventListener('keydown', key);
    addEventListener('resize', again);
    addEventListener('hashchange', gone);
    // Kéo sát mép thì cuộn tiếp, càng ra ngoài càng nhanh.
    let frame = requestAnimationFrame(function step() {
      frame = requestAnimationFrame(step);
      const { x, y, from } = live.current;
      if (!from?.on) return;
      const v = seen(from.frame), push = (at: number, a: number, b: number) => (at > b - 20 ? Math.min(24, (at - b + 20) / 2) : at < a + 20 ? -Math.min(24, (a + 20 - at) / 2) : 0);
      const dx = push(x, v.left, v.left + v.width), dy = push(y, v.top, v.top + v.height);
      if (dx || dy) { now.current.roll(from.frame, dx, dy); now.current.draw(); }
    });
    return () => {
      el.removeEventListener('wheel', wheel);
      removeEventListener('keydown', key);
      removeEventListener('resize', again);
      removeEventListener('hashchange', gone);
      cancelAnimationFrame(frame);
    };
  }, []);

  const down = (e: PointerEvent) => {
    // Cú thứ hai của bấm đúp nút Chụp.
    if (e.button !== 0 || (e.target as Element).closest('.shot-bar') || performance.now() - since.current < 350) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = under(e.clientX, e.clientY), frame = scrolls(el) ? el : page();
    live.current = { x: e.clientX, y: e.clientY, from: { x: e.clientX, y: e.clientY, el, frame, corner: corner(frame, e.clientX, e.clientY), on: false } };
  };
  const move = (e: PointerEvent) => {
    const l = live.current;
    l.x = e.clientX; l.y = e.clientY;
    if (l.from && !l.from.on && Math.hypot(l.x - l.from.x, l.y - l.from.y) > 5) { l.from.on = true; setDragging(true); }
    draw();
  };
  const up = (e: PointerEvent) => {
    const { from } = live.current;
    live.current.from = null;
    if (!from) return;
    swallowSecond();
    if (!from.on) return onTake(from.el, whole(from.el));
    const s = between(from.corner, corner(from.frame, e.clientX, e.clientY));
    if (s.area.w < 8 || s.area.h < 8) { setDragging(false); return draw(); }
    onTake(from.frame, s);
  };
  const z = pageZoom();
  return (
    <div className="shot-cover" ref={cover} role="dialog" aria-modal="true" aria-label="Chụp ảnh" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={onClose}
      onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onClose(); }}>
      {box && <i className={dragging ? 'on' : ''} style={{ left: box.left / z, top: box.top / z, width: box.width / z, height: box.height / z }} />}
      <div className="shot-bar"><button type="button" onClick={() => onTake(page(), whole(page()))}>Cả trang</button><button type="button" onClick={onClose}>Huỷ</button></div>
    </div>
  );
}
