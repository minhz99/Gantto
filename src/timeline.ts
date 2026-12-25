// Phép tính cho biểu đồ theo thời gian: khung đang xem, co giãn, vạch chia và xếp nhãn không đè nhau.
import { addDays, addMonths, diffDays } from './logic';

const EPOCH = '2000-01-01';
/** Ngày thành số, để khung xem co giãn mượt mà không bị làm tròn. */
export const num = (d: string) => diffDays(EPOCH, d);
export const dayOf = (n: number) => addDays(EPOCH, Math.floor(n));

/** Khung đang xem: từ ngày thứ `at`, rộng `days` ngày. */
export interface View { at: number; days: number }
export const MIN_DAYS = 14;

const MAX_DAYS = 3660;
const FIRST = num('1000-01-01'), LAST = num('9000-01-01');

/** Độ rộng có giới hạn để còn đọc được. Vị trí thì đi bao xa cũng được, chỉ dừng ở nơi lịch không còn viết được năm. */
export function fit(v: View): View {
  const days = Math.min(Math.max(v.days, MIN_DAYS), MAX_DAYS);
  return { days, at: Math.min(Math.max(v.at, FIRST), LAST) };
}
/** Co giãn quanh một điểm của khung, 0 là mép trái, 1 là mép phải. Điểm đó đứng yên trên màn hình. */
export function zoom(v: View, factor: number, point: number): View {
  const days = fit({ ...v, days: v.days * factor }).days;
  return fit({ at: v.at + (v.days - days) * point, days });
}
/** Dải thời gian quanh khung đang xem, khung luôn nằm giữa. */
export const around = (v: View): View => ({ at: v.at - v.days, days: v.days * 3 });

/** Dải của thanh ngang khi khung đổi. Dải đứng yên để khung chạy trên đó, chỉ trôi theo khi khung chạm mép,
    và giãn ra hay co lại khi khung chiếm quá nhiều hoặc quá ít chỗ. */
export function follow(strip: View, v: View): View {
  const days = Math.min(Math.max(strip.days, v.days / 0.6), v.days / 0.12);
  const middle = v.at + v.days / 2, at = days === strip.days ? strip.at : middle - ((middle - strip.at) / strip.days) * days;
  const inside = Math.min(v.at, Math.max(v.at + v.days - days, at));
  return days === strip.days && inside === strip.at ? strip : { at: inside, days };
}

/** `n` là ngày của vạch, không trùng nhau nên dùng làm khoá khi vẽ. Nhãn thì có thể trùng: năm nào cũng có T3. */
export interface Tick { n: number; x: number; label: string }
/** Vạch chia theo bề rộng thật: `major` là tháng hoặc năm, `minor` là ngày hoặc đầu tuần. */
export function ticks(v: View, width: number): { major: Tick[]; minor: Tick[] } {
  const day = width / v.days, month = day * 30.4;
  const x = (d: string) => ((num(d) - v.at) / v.days) * 100;
  const every = month >= 34 ? 1 : month >= 12 ? 3 : month >= 3.6 ? 12 : 60;
  const major: Tick[] = [], minor: Tick[] = [], last = v.at + v.days;
  for (let m = dayOf(v.at).slice(0, 7); num(`${m}-01`) < last; m = addMonths(m, 1)) {
    const n = Number(m.slice(5)), past = (Number(m.slice(0, 4)) * 12 + n - 1) % every, first = num(`${m}-01`) < v.at;
    if (past && !(first && every > 1)) continue;
    // Tháng đầu bị cắt thì nhãn dời vào mép trái, trừ khi sẽ đè lên nhãn kế tiếp.
    const next = addMonths(m, every - past);
    if (first && (num(`${next}-01`) - v.at) * day < 100) continue;
    major.push({ n: num(`${m}-01`), x: Math.max(0, x(`${m}-01`)), label: every >= 12 ? m.slice(0, 4)
      : month >= 84 ? `Tháng ${n}/${m.slice(0, 4)}` : n === 1 || (!major.length && month * every >= 44) ? `${n}/${m.slice(month * every >= 52 ? 0 : 2, 4)}` : `T${n}` });
  }
  const step = day >= 20 ? 1 : day >= 3.6 ? 7 : 0;
  // 2000-01-03 là thứ 2.
  if (step) for (let n = step === 1 ? Math.ceil(v.at) : Math.ceil((v.at - 2) / 7) * 7 + 2; n < last; n += step) minor.push({ n, x: x(dayOf(n)), label: String(Number(dayOf(n).slice(8))) });
  return { major, minor };
}

/** Xếp mỗi đoạn vào làn trên cùng còn trống. Trả về số thứ tự làn theo đúng thứ tự đầu vào. */
export function lanes(items: { left: number; right: number }[]): number[] {
  const ends: number[] = [], out = items.map(() => 0);
  items.map((s, i) => ({ ...s, i })).sort((a, b) => a.left - b.left).forEach(s => {
    let lane = ends.findIndex(e => e <= s.left);
    if (lane < 0) lane = ends.length;
    ends[lane] = s.right;
    out[s.i] = lane;
  });
  return out;
}
