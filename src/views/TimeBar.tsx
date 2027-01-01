import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { today } from '../logic';
import type { Span } from '../period';
import { useKept } from '../kept';
import { usePersonal } from '../personal';
import { usePhone } from '../phone';
import { around, dayOf, fit, follow, MIN_DAYS, num, ticks, zoom, type View } from '../timeline';
import { dm, dmy } from '../ui';

/** Bề rộng thật của một phần tử, cập nhật khi cửa sổ đổi cỡ. */
export function useWidth(ref: RefObject<HTMLElement | null>, fallback: number) {
  const [width, setWidth] = useState(fallback);
  // Đo trước lần vẽ đầu tiên, để biểu đồ không vẽ theo bề rộng tạm rồi mới giãn ra.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => { if (el.clientWidth) setWidth(el.clientWidth); };
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, [ref]);
  return width;
}

/** Khung đang xem, `name` để nhớ riêng cho từng biểu đồ. Chọn tháng, quý, năm thì khung nhảy tới đó, sau đó vẫn kéo và co giãn tự do. */
export function useSpanView(name: string, span: Span | null, today: number) {
  const { span: usual } = usePersonal(), days = usePhone() ? Math.min(usual, 84) : usual; // điện thoại hẹp, 12 tuần thì vạch tuần còn đọc được
  const home: View = span ? { at: num(span.start), days: num(span.end) + 1 - num(span.start) } : { at: today - days / 4, days };
  const [chosen, setChosen] = useKept<View | null>(name, null);
  const spanKey = span ? span.start + span.end : '', [shownSpan, setShownSpan] = useState(spanKey);
  if (shownSpan !== spanKey) { setShownSpan(spanKey); setChosen(null); }
  return { home, view: fit(chosen ?? home), setChosen, spanKey };
}

/** Lăn chuột để co giãn, lăn ngang để di chuyển. `strip` là dải mà phần tử đang vẽ, không có thì phần tử vẽ đúng khung đang xem.
    React gắn wheel kiểu passive nên phải tự gắn mới chặn được cuộn trang. */
export function useWheel(ref: RefObject<HTMLElement | null>, view: View, onChange: (v: View) => void, strip?: View) {
  const now = useRef({ view, onChange, strip });
  useEffect(() => { now.current = { view, onChange, strip }; });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: globalThis.WheelEvent) => {
      const { view: v, strip: s } = now.current, box = el.getBoundingClientRect(), all = s ?? v;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 30 : 1;
      let next: View;
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) next = fit({ ...v, at: v.at + ((e.deltaX || e.deltaY) * unit / 800) * v.days });
      else {
        const point = (all.at + ((e.clientX - box.left) / box.width) * all.days - v.at) / v.days;
        next = zoom(v, Math.exp(Math.max(-150, Math.min(150, e.deltaY * unit)) * 0.0018), Math.min(1, Math.max(0, point)));
      }
      // Nhiều nấc lăn có thể tới trước khi vẽ lại, nên phải cộng dồn ngay.
      now.current.view = next;
      now.current.onChange(next);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [ref]);
}

/** Nắm chỗ trống của biểu đồ để kéo cả dòng thời gian, như kéo lịch. Trên màn cảm ứng thì kéo ở hàng ngày tháng, phần còn lại để cuộn trang.
    Bản web chỉ xem, không có mốc nào để kéo, nên vuốt ngang ở đâu trong biểu đồ cũng được. */
export function usePan(view: View, width: number, onChange: (v: View) => void) {
  const pan = useRef<{ x: number; at: number; on: boolean } | null>(null);
  const end = () => { pan.current = null; };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const el = e.target as HTMLElement;
      const touch = e.pointerType !== 'mouse';
      if (e.button !== 0 || !el.closest('.gtrack') || (el.closest('button') && !(__WEB__ && touch)) || (touch && !__WEB__ && !el.closest('.ghead'))) return;
      pan.current = { x: e.clientX, at: view.at, on: false };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = pan.current;
      if (!d) return;
      if (!d.on) {
        if (Math.abs(e.clientX - d.x) < 4) return;
        d.on = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      onChange(fit({ days: view.days, at: d.at - ((e.clientX - d.x) / width) * view.days }));
    },
    onPointerUp: end, onPointerCancel: end,
  };
}

/** Hàng ngày tháng trên đầu biểu đồ. */
export function TimeHead({ at, view, width }: { at: RefObject<HTMLDivElement | null>; view: View; width: number }) {
  const { major, minor } = ticks(view, width), now = today(), x = ((num(now) + 0.5 - view.at) / view.days) * width, inside = num(now) >= view.at && num(now) <= view.at + view.days;
  return (
    <div className="gtrack" ref={at}>
      {major.map(t => <span key={t.n} className="pg-month" style={{ left: `${t.x}%` }}>{t.label}</span>)}
      {minor.filter(t => !inside || Math.abs((t.x / 100) * width + 10 - x) > 34).map(t => <span key={t.n} className="pg-week" style={{ left: `${t.x}%` }}>{t.label}</span>)}
      {inside && <b className="pg-today" style={{ left: x }}>{dm(now)}</b>}
    </div>
  );
}
/** Vạch dọc chung cho mọi dòng của biểu đồ. */
export function TimeGrid({ view, width }: { view: View; width: number }) {
  const { major, minor } = ticks(view, width);
  return (
    <div className="pg-grid" aria-hidden="true">
      {minor.map(t => <i key={t.n} className="week" style={{ left: `${t.x}%` }} />)}
      {major.map(t => t.x > 0 && <i key={t.n} style={{ left: `${t.x}%` }} />)}
    </div>
  );
}

/** Thanh ngang của dòng thời gian. Khung xanh là phần đang xem: nắm khung để kéo đi, chạm mép thì thời gian tự trôi tiếp, không có điểm cuối.
    Kéo hai mép khung hoặc lăn chuột để co giãn. Kéo chỗ ngoài khung để trượt cả dải, bấm vào đó để nhảy tới. */
export function TimeBar({ all, view, home, onChange, children }: { all: View; view: View; home: View; onChange: (v: View) => void; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref, 900);
  const [kept, setKept] = useState(() => around(view));
  const strip = follow(kept, view);
  if (strip !== kept) setKept(strip);
  useWheel(ref, view, onChange, strip);
  const now = useRef({ view, strip, onChange });
  useEffect(() => { now.current = { view, strip, onChange }; });
  /** `grab` là khoảng cách từ con trỏ tới mép trái khung lúc bắt đầu nắm. */
  const drag = useRef<{ x: number; px: number; grab: number; view: View; strip: View; part: 'move' | 'left' | 'right' | 'strip'; moved: boolean } | null>(null);
  /** Các ngón đang chạm, và khoảng cách lúc bắt đầu chụm hai ngón để co giãn. */
  const touches = useRef(new Map<number, number>()), pinch = useRef<{ gap: number; view: View } | null>(null);
  const gapNow = () => { const [a, b] = touches.current.values(); return Math.max(20, Math.abs(a - b)); };
  const [on, setOn] = useState(false);
  const pct = (n: number) => `${(n / strip.days) * 100}%`;
  const today0 = num(today());
  const jump = (v: View) => { setKept(around(v)); onChange(v); };

  /** Đặt khung theo con trỏ. Trả về số điểm ảnh mà khung muốn vượt ra ngoài mép dải. */
  const place = () => {
    const d = drag.current, box = ref.current?.getBoundingClientRect();
    if (!d || !box) return 0;
    const { view: v, strip: s } = now.current, left = d.px - box.left - d.grab, most = box.width * (1 - v.days / s.days);
    const next = fit({ days: v.days, at: s.at + (Math.min(most, Math.max(0, left)) / box.width) * s.days });
    if (Math.abs(next.at - v.at) > 1e-6) { now.current.view = next; now.current.onChange(next); }
    return left < 0 ? left : Math.max(0, left - most);
  };
  // Giữ khung ở mép thì thời gian trôi tiếp, đẩy càng xa trôi càng nhanh.
  useEffect(() => {
    if (!on) return;
    let last = performance.now(), id = 0;
    const tick = (t: number) => {
      const gone = Math.min(50, t - last), d = drag.current;
      last = t;
      if (d?.moved && d.part === 'move') {
        const over = place();
        if (over) {
          const { view: v } = now.current, speed = Math.sign(over) * (0.2 + Math.min(1, Math.abs(over) / 140) * 1.1);
          const next = fit({ ...v, at: v.at + ((speed * gone) / 1000) * v.days });
          now.current.view = next;
          now.current.strip = follow(now.current.strip, next);
          now.current.onChange(next);
        }
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [on]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (e.isPrimary) { touches.current.clear(); pinch.current = null; }
    touches.current.set(e.pointerId, e.clientX);
    if (touches.current.size > 1) {
      drag.current = null;
      setOn(false);
      if (touches.current.size === 2) { pinch.current = { gap: gapNow(), view }; e.currentTarget.setPointerCapture(e.pointerId); }
      return;
    }
    const part = ((e.target as HTMLElement).dataset.part ?? 'strip') as 'move' | 'left' | 'right' | 'strip';
    const box = e.currentTarget.getBoundingClientRect();
    drag.current = { x: e.clientX, px: e.clientX, grab: e.clientX - box.left - ((view.at - strip.at) / strip.days) * box.width, view, strip, part, moved: false };
    setOn(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, e.clientX);
    if (pinch.current) return onChange(zoom(pinch.current.view, pinch.current.gap / gapNow(), 0.5));
    const d = drag.current;
    if (!d) return;
    d.px = e.clientX;
    if (Math.abs(e.clientX - d.x) > 3) d.moved = true;
    if (!d.moved || d.part === 'move') return;
    const by = ((e.clientX - d.x) / width) * d.strip.days, { at, days } = d.view;
    if (d.part === 'strip') {
      setKept({ ...d.strip, at: d.strip.at - by });
      onChange(fit({ days, at: at - by }));
    } else if (d.part === 'right') onChange(fit({ at, days: days + by }));
    else {
      const wide = fit({ at, days: Math.max(MIN_DAYS, days - by) }).days;
      onChange(fit({ at: at + days - wide, days: wide }));
    }
  };
  const lift = (e: PointerEvent<HTMLDivElement>) => { touches.current.delete(e.pointerId); if (touches.current.size < 2) pinch.current = null; };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    lift(e);
    const d = drag.current;
    if (d?.moved && d.part === 'move') place();
    drag.current = null;
    setOn(false);
    if (!d || d.moved || d.part !== 'strip') return;
    const box = e.currentTarget.getBoundingClientRect(), at = d.strip.at + ((e.clientX - box.left) / box.width) * d.strip.days;
    onChange(fit({ ...d.view, at: at - d.view.days / 2 }));
  };
  const key = (e: KeyboardEvent) => {
    const go: Record<string, () => View> = {
      ArrowLeft: () => fit({ ...view, at: view.at - view.days / 10 }), ArrowRight: () => fit({ ...view, at: view.at + view.days / 10 }),
      PageUp: () => fit({ ...view, at: view.at - view.days }), PageDown: () => fit({ ...view, at: view.at + view.days }),
      ArrowUp: () => zoom(view, 0.8, 0.5), ArrowDown: () => zoom(view, 1.25, 0.5),
      '+': () => zoom(view, 0.8, 0.5), '-': () => zoom(view, 1.25, 0.5), Home: () => home,
    };
    if (e.altKey || e.ctrlKey || e.metaKey || !go[e.key]) return;
    e.preventDefault();
    onChange(go[e.key]());
  };
  const label = `${dmy(dayOf(view.at))} đến ${dmy(dayOf(view.at + view.days - 0.01))}`;
  return (
    <div className="tl">
      <strong>{label}</strong>
      <div className={on ? 'tl-bar on' : 'tl-bar'} ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={e => { lift(e); drag.current = null; setOn(false); }}>
        {ticks(strip, width).major.map(t => <span key={t.n} style={{ left: `${t.x}%` }}>{t.label}</span>)}
        {today0 >= strip.at && today0 <= strip.at + strip.days && <i className="tl-now" style={{ left: pct(today0 + 0.5 - strip.at) }} />}
        <div className="tl-view" data-part="move" role="slider" tabIndex={0} aria-label="Khoảng thời gian đang xem" aria-valuetext={label}
          aria-valuemin={Math.round(strip.at)} aria-valuemax={Math.round(strip.at + strip.days)} aria-valuenow={Math.round(view.at)} onKeyDown={key}
          style={{ left: pct(view.at - strip.at), width: pct(view.days) }}>
          <i data-part="left" /><i data-part="right" />
        </div>
      </div>
      <div className="tl-side">
        {children}
        <button type="button" onClick={() => jump(home)}>Hiện tại</button>
        <button type="button" onClick={() => jump(fit(all))}>Toàn bộ</button>
      </div>
    </div>
  );
}
