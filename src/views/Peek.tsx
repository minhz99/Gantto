import { useEffect, useRef, useState, type ReactNode } from 'react';
import '../project.css';
import { pageZoom } from '../personal';
import { useStore } from '../store';

/** Thẻ thông tin hiện khi rê chuột dừng lại trên một ô. Màn cảm ứng không có, bấm vào ô đã mở đủ thông tin. */
export function usePeek() {
  const [card, setCard] = useState<{ left: number; top: number; up: boolean; body: ReactNode } | null>(null);
  const wait = useRef(0), over = useRef<Element | null>(null);
  const hide = () => { clearTimeout(wait.current); over.current = null; setCard(null); };
  // Dữ liệu vừa đổi thì thẻ đang hiện là bản cũ.
  const { db } = useStore();
  useEffect(() => hide, [db]);
  useEffect(() => {
    addEventListener('scroll', hide, true);
    addEventListener('pointerdown', hide, true);
    // Thẻ che các dòng bên dưới, nên phải tắt được mà không cần dời chuột (WCAG 1.4.13).
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { clearTimeout(wait.current); setCard(null); } };
    addEventListener('keydown', key, true);
    return () => { clearTimeout(wait.current); removeEventListener('scroll', hide, true); removeEventListener('pointerdown', hide, true); removeEventListener('keydown', key, true); };
  }, []);
  /** `body` rỗng là chỗ này không có gì để hiện. */
  const point = (e: { pointerType: string; buttons: number }, el: Element, body: () => ReactNode) => {
    if (el === over.current) return;
    hide();
    if (e.pointerType !== 'mouse' || e.buttons) return;
    over.current = el;
    wait.current = window.setTimeout(() => {
      const b = el.getBoundingClientRect(), z = pageZoom(), up = b.bottom > innerHeight * 0.65, shown = body();
      if (el.isConnected && shown) setCard({ left: Math.max(8, Math.min(b.left, innerWidth - 336 * z)) / z, top: (up ? b.top - 6 : b.bottom + 6) / z, up, body: shown });
    }, 250);
  };
  return { point, hide, card: card && <div className="peek" role="tooltip" style={{ left: card.left, top: card.top, transform: card.up ? 'translateY(-100%)' : undefined }}>{card.body}</div> };
}
