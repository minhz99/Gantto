import { useEffect, useRef, useState, type PointerEvent } from 'react';

/** Một ô ngày có `data-day`, ở lịch theo người thì có thêm `data-row` là người của dòng đó. */
export interface Spot { day: string; row: string }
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
      let to: Spot | null = null;
      const move = (m: globalThis.PointerEvent) => {
        if (!moved.current && Math.hypot(m.clientX - x, m.clientY - y) < 6) return;
        moved.current = true;
        const at = spotAt(m.clientX, m.clientY);
        if (at?.day === to?.day && at?.row === to?.row && to) return;
        to = at;
        setLive({ item, from, to });
      };
      const end = () => {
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
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', end);
      addEventListener('keydown', key, true);
    },
  };
}
