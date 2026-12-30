// Viết ngày kiểu Việt Nam. Tách khỏi ui.tsx để hàm push trên Supabase dùng được mà không kéo theo React.
import { diffDays, today, weekday } from './logic';

export const dm = (d: string) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : '');
export const dmy = (d: string) => (d ? `${dm(d)}/${d.slice(0, 4)}` : '');
/** Ngày và giờ của một thời điểm, như 30/12 10:22. Định dạng ngắn của trình duyệt cho tiếng Việt lại là 10:22 30-12. */
export const dmTime = (at: string) => { const d = new Date(at); return `${dm(today(d))} ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`; };
export const wd = (d: string) => ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][weekday(d)];
export const leftText = (d: string, now: string) => {
  const n = diffDays(now, d);
  return n < 0 ? `Trễ ${-n} ngày` : n === 0 ? 'Hôm nay' : `Còn ${n} ngày`;
};
