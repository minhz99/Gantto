import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { today } from '../logic';
import { dayOf, fit, num, ticks, zoom, type View } from '../timeline';
import { dmy } from '../ui';

/** Bề rộng thật của một phần tử, cập nhật khi cửa sổ đổi cỡ. */
export function useWidth(ref: RefObject<HTMLElement | null>, fallback: number) {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(() => { if (el.clientWidth) setWidth(el.clientWidth); });
    o.observe(el);
    return () => o.disconnect();
  }, [ref]);
  return width;
}

/** Lăn chuột để co giãn, lăn ngang để di chuyển. React gắn wheel kiểu passive nên phải tự gắn mới chặn được cuộn trang. */
export function useWheel(ref: RefObject<HTMLElement | null>, all: View, view: View, onChange: (v: View) => void, whole = false) {
  const now = useRef({ all, view, onChange });
  useEffect(() => { now.current = { all, view, onChange }; });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: globalThis.WheelEvent) => {
      const { all: a, view: v } = now.current, box = el.getBoundingClientRect();
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 30 : 1;
      let next: View;
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) next = fit({ ...v, at: v.at + ((e.deltaX || e.deltaY) * unit / 800) * v.days }, a);
      else {
        const x = (e.clientX - box.left) / box.width;
        const point = whole ? (a.at + x * a.days - v.at) / v.days : x;
        next = zoom(v, Math.exp(Math.max(-150, Math.min(150, e.deltaY * unit)) * 0.0018), Math.min(1, Math.max(0, point)), a);
      }
      // Nhiều nấc lăn có thể tới trước khi vẽ lại, nên phải cộng dồn ngay.
      now.current.view = next;
      now.current.onChange(next);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [ref, whole]);
}

/** Thanh ngang thu nhỏ của cả dòng thời gian. Khung sáng là phần đang xem: kéo để di chuyển, kéo hai mép hoặc lăn chuột để co giãn. */
export function TimeBar({ all, view, home, onChange }: { all: View; view: View; home: View; onChange: (v: View) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref, 900);
  const drag = useRef<{ x: number; view: View; part: 'move' | 'left' | 'right' } | null>(null);
  useWheel(ref, all, view, onChange, true);
  const pct = (n: number) => `${(n / all.days) * 100}%`;
  const now = num(today());

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const box = e.currentTarget.getBoundingClientRect(), part = (e.target as HTMLElement).dataset.part as 'move' | 'left' | 'right' | undefined;
    let from = view;
    if (!part) { // bấm ngoài khung thì đưa khung tới đó
      from = fit({ ...view, at: all.at + ((e.clientX - box.left) / box.width) * all.days - view.days / 2 }, all);
      onChange(from);
    }
    drag.current = { x: e.clientX, view: from, part: part ?? 'move' };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const by = ((e.clientX - d.x) / width) * all.days, end = d.view.at + d.view.days;
    if (d.part === 'move') onChange(fit({ ...d.view, at: d.view.at + by }, all));
    else if (d.part === 'right') {
      const days = Math.min(all.at + all.days - d.view.at, Math.max(14, d.view.days + by));
      onChange(fit({ at: d.view.at, days }, all));
    } else {
      const at = Math.max(all.at, Math.min(end - 14, d.view.at + by));
      onChange(fit({ at, days: end - at }, all));
    }
  };
  const key = (e: KeyboardEvent) => {
    const go: Record<string, () => View> = {
      ArrowLeft: () => fit({ ...view, at: view.at - view.days / 10 }, all), ArrowRight: () => fit({ ...view, at: view.at + view.days / 10 }, all),
      ArrowUp: () => zoom(view, 0.8, 0.5, all), ArrowDown: () => zoom(view, 1.25, 0.5, all),
      '+': () => zoom(view, 0.8, 0.5, all), '-': () => zoom(view, 1.25, 0.5, all), Home: () => home,
    };
    if (!go[e.key]) return;
    e.preventDefault();
    onChange(go[e.key]());
  };
  const label = `${dmy(dayOf(view.at))} đến ${dmy(dayOf(view.at + view.days - 0.01))}`;
  return (
    <div className="tl">
      <div className="tl-head">
        <strong>{label}</strong>
        <button type="button" onClick={() => onChange(home)}>Hiện tại</button>
        <button type="button" onClick={() => onChange(all)}>Toàn bộ</button>
      </div>
      <div className="tl-bar" ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        {ticks(all, width).major.map(t => <span key={t.x} style={{ left: `${t.x}%` }}>{t.label}</span>)}
        {now >= all.at && now <= all.at + all.days && <i className="tl-now" style={{ left: pct(now + 0.5 - all.at) }} />}
        <div className="tl-view" data-part="move" role="slider" tabIndex={0} aria-label="Khoảng thời gian đang xem" aria-valuetext={label}
          aria-valuemin={Math.round(all.at)} aria-valuemax={Math.round(all.at + all.days)} aria-valuenow={Math.round(view.at)} onKeyDown={key}
          style={{ left: pct(view.at - all.at), width: pct(view.days) }}>
          <i data-part="left" /><i data-part="right" />
        </div>
      </div>
    </div>
  );
}
