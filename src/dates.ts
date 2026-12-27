// Viết ngày kiểu Việt Nam. Tách khỏi ui.tsx để hàm push trên Supabase dùng được mà không kéo theo React.
import { diffDays, weekday } from './logic';

export const dm = (d: string) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : '');
export const dmy = (d: string) => (d ? `${dm(d)}/${d.slice(0, 4)}` : '');
export const wd = (d: string) => ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][weekday(d)];
export const leftText = (d: string, now: string) => {
  const n = diffDays(now, d);
  return n < 0 ? `Trễ ${-n} ngày` : n === 0 ? 'Hôm nay' : `Còn ${n} ngày`;
};
