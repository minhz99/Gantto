import { useEffect, useRef, useState, type PointerEvent } from 'react';

/** Một ô ngày có `data-day`, ở lịch theo người thì có thêm `data-row` là người của dòng đó. */
interface Spot { day: string; row: string }
/** Kéo sát mép trên hoặc dưới cửa sổ thì trang cuộn theo, càng sát càng nhanh. */
const EDGE = 60;
const spotAt = (x: number, y: number): Spot | null => {
  const el = document.elementsFromPoint(x, y).find((e): e is HTMLElement => e instanceof HTMLElement && !!e.dataset.day);
  return el ? { day: el.dataset.day!, row: el.dataset.row ?? '' } : null;
};

/** Kéo một thanh sang ngày khác bằng chuột. Không dùng kéo thả có sẵn của trình duyệt vì cửa sổ Tauri trên Windows chặn nó.
    `onDrop` nhận ô lúc nhấc (null nếu thanh nằm ngoài lịch) và ô lúc thả. */
export function useDrag<T>(onDrop: (item: T, from: Spot | null, to: Spot) => void) {
  const [live, setLive] = useState<{ item: T; from: Spot | null; to: Spot | null } | null>(null);
  const drop = useRef(onDrop), moved = useRef(false), cancel = useRef<(() => void) | null>(null);
  useEffect(() => { drop.current = onDrop; });
  useEffect(() => () => cancel.current?.(), []);
  return {
    live,
    /** Vừa kéo xong thì cú bấm theo sau không tính. */
    dragged: () => moved.current,
    grab: (e: PointerEvent, item: T) => {
      e.stopPropagation(); // không để ô bên dưới bắt đầu quét
      moved.current = false;
      if (e.button !== 0 || e.pointerType !== 'mouse') return;
      const { clientX: x, clientY: y } = e, from = spotAt(x, y);
      let to: Spot | null = null, px = x, py = y, frame = 0;
      const look = () => {
        const at = spotAt(px, py);
        if (at?.day === to?.day && at?.row === to?.row && to) return;
        to = at;
        setLive({ item, from, to });
      };
      const roll = () => {
        frame = requestAnimationFrame(roll);
        const by = py < EDGE ? py - EDGE : py > innerHeight - EDGE ? py - innerHeight + EDGE : 0, was = scrollY;
        if (by) scrollBy(0, Math.max(-EDGE, Math.min(EDGE, by)) / 4);
        if (scrollY !== was) look();
      };
      const move = (m: globalThis.PointerEvent) => {
        if (!moved.current && Math.hypot(m.clientX - x, m.clientY - y) < 6) return;
        if (!moved.current) frame = requestAnimationFrame(roll);
        moved.current = true;
        px = m.clientX; py = m.clientY;
        look();
      };
      const end = () => {
        cancelAnimationFrame(frame);
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', end);
        removeEventListener('keydown', key, true);
        cancel.current = null;
        setLive(null);
      };
      const up = () => { end(); if (moved.current && to) drop.current(item, from, to); };
      const key = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); end(); } };
      cancel.current = end;
      addEventListener('pointerup', () => setTimeout(() => { moved.current = false; }), { once: true }); // cú bấm theo sau đã qua, từ đây Enter lại mở được
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', end);
      addEventListener('keydown', key, true);
    },
  };
}
