import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { today } from '../logic';
import { around, dayOf, fit, MIN_DAYS, num, ticks, zoom, type View } from '../timeline';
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

/** Lăn chuột để co giãn, lăn ngang để di chuyển. `strip` là dải mà phần tử đang vẽ, không có thì phần tử vẽ đúng khung đang xem.
    React gắn wheel kiểu passive nên phải tự gắn mới chặn được cuộn trang. */
export function useWheel(ref: RefObject<HTMLElement | null>, view: View, onChange: (v: View) => void, strip?: (v: View) => View) {
  const now = useRef({ view, onChange, strip });
  useEffect(() => { now.current = { view, onChange, strip }; });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: globalThis.WheelEvent) => {
      const { view: v, strip: s } = now.current, box = el.getBoundingClientRect(), all = s ? s(v) : v;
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

/** Dải thời gian không có điểm đầu, điểm cuối. Khung sáng ở giữa là phần đang xem: nắm dải kéo sang hai bên để đi tới ngày khác,
    kéo hai mép khung hoặc lăn chuột để co giãn, bấm ngoài khung để nhảy tới đó. */
export function TimeBar({ all, view, home, onChange }: { all: View; view: View; home: View; onChange: (v: View) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref, 900);
  const drag = useRef<{ x: number; view: View; strip: View; part: 'move' | 'left' | 'right'; moved: boolean } | null>(null);
  // Lúc kéo mép khung thì dải đứng yên để mép đi theo con trỏ, thả ra khung mới về lại giữa.
  const [held, setHeld] = useState<View | null>(null);
  const strip = held ?? around(view);
  useWheel(ref, view, onChange, around);
  const pct = (n: number) => `${(n / strip.days) * 100}%`;
  const now = num(today());

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const part = ((e.target as HTMLElement).dataset.part ?? 'move') as 'move' | 'left' | 'right';
    drag.current = { x: e.clientX, view, strip, part, moved: false };
    if (part !== 'move') setHeld(strip);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.x) > 3) d.moved = true;
    if (!d.moved) return;
    const by = ((e.clientX - d.x) / width) * d.strip.days, { at, days } = d.view;
    if (d.part === 'move') onChange(fit({ days, at: at - by }));
    else if (d.part === 'right') onChange(fit({ at, days: days + by }));
    else {
      const wide = fit({ at, days: Math.max(MIN_DAYS, days - by) }).days;
      onChange(fit({ at: at + days - wide, days: wide }));
    }
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    setHeld(null);
    if (!d || d.moved || d.part !== 'move') return;
    const box = e.currentTarget.getBoundingClientRect(), at = d.strip.at + ((e.clientX - box.left) / box.width) * d.strip.days;
    if (at < d.view.at || at > d.view.at + d.view.days) onChange(fit({ ...d.view, at: at - d.view.days / 2 }));
  };
  const key = (e: KeyboardEvent) => {
    const go: Record<string, () => View> = {
      ArrowLeft: () => fit({ ...view, at: view.at - view.days / 10 }), ArrowRight: () => fit({ ...view, at: view.at + view.days / 10 }),
      PageUp: () => fit({ ...view, at: view.at - view.days }), PageDown: () => fit({ ...view, at: view.at + view.days }),
      ArrowUp: () => zoom(view, 0.8, 0.5), ArrowDown: () => zoom(view, 1.25, 0.5),
      '+': () => zoom(view, 0.8, 0.5), '-': () => zoom(view, 1.25, 0.5), Home: () => home,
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
        <button type="button" onClick={() => onChange(fit(all))}>Toàn bộ</button>
      </div>
      <div className="tl-bar" ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setHeld(null); }}>
        {ticks(strip, width).major.map(t => <span key={t.label + t.x} style={{ left: `${t.x}%` }}>{t.label}</span>)}
        {now >= strip.at && now <= strip.at + strip.days && <i className="tl-now" style={{ left: pct(now + 0.5 - strip.at) }} />}
        <div className="tl-view" data-part="move" role="slider" tabIndex={0} aria-label="Khoảng thời gian đang xem" aria-valuetext={label}
          aria-valuemin={Math.round(strip.at)} aria-valuemax={Math.round(strip.at + strip.days)} aria-valuenow={Math.round(view.at)} onKeyDown={key}
          style={{ left: pct(view.at - strip.at), width: pct(view.days) }}>
          <i data-part="left" /><i data-part="right" />
        </div>
      </div>
    </div>
  );
}
