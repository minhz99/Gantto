// Chạy nền ở mọi trang: biết hôm nay người dùng đã mở máy chưa, và gọi phần tự chấm công.
import { useEffect, useState } from 'react';
import { justUpdated } from './desktop';
import { today } from './logic';
import { EVENTS, SLEPT_MS } from './quiet';
import { autoDuties, useStore } from './store';

/** Trước giờ này máy tự thức hoặc tự cài bản mới thì chưa phải là có người đi làm. */
const DAWN = 5;
/** Theo dõi ngày gần nhất có người mở máy: mở phần mềm, máy ngủ dậy, hoặc chạm vào phần mềm. Để máy chạy qua đêm thì không tính là ngày mới đã mở. */
export function presence(start: number, launched: boolean) {
  let day = '', looked = start;
  const mark = (now: number) => { const d = new Date(now); if (d.getHours() >= DAWN) day = today(d); };
  if (launched) mark(start);
  return {
    use: mark,
    /** Gọi đều đặn mỗi phút. */
    look(now: number) { if (now - looked > SLEPT_MS) mark(now); looked = now; },
    here: (now: number) => day === today(new Date(now)),
  };
}

const seat = presence(Date.now(), !justUpdated());
const MINUTE = 60_000, SETTLE = 3000;
export function AutoDuty() {
  const { db, user, online, unsaved } = useStore();
  /** Ngày hôm nay và đã mở máy chưa, đổi thì xét lại. */
  const [at, setAt] = useState('');
  useEffect(() => {
    const look = () => { const now = Date.now(); seat.look(now); setAt(`${today()} ${seat.here(now)}`); };
    const use = () => { if (!seat.here(Date.now())) { seat.use(Date.now()); look(); } };
    look();
    const timer = setInterval(look, MINUTE);
    EVENTS.forEach(e => addEventListener(e, use, { passive: true }));
    return () => { clearInterval(timer); EVENTS.forEach(e => removeEventListener(e, use)); };
  }, []);
  // Đợi dữ liệu yên một lúc, để không chen vào giữa lúc người khác đang lưu hoặc khôi phục nhiều mục.
  useEffect(() => {
    if (!at || !user || !online || unsaved) return;
    const t = setTimeout(() => autoDuties(seat.here(Date.now())), SETTLE);
    return () => clearTimeout(t);
  }, [db, user, online, unsaved, at]);
  return null;
}
