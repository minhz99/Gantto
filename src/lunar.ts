// Âm lịch Việt Nam (múi giờ 7), theo thuật toán của Hồ Ngọc Đức. Lịch Trung Quốc có năm lệch một ngày nên không dùng Intl được.
const ZONE = 7, { floor, sin, PI } = Math;
/** Số ngày Julius của 1970-01-01. */
const EPOCH = 2440588;
const toDay = (d: string) => Date.parse(d) / 864e5 + EPOCH;
const toDate = (n: number) => new Date((n - EPOCH) * 864e5).toISOString().slice(0, 10);

/** Ngày sóc thứ k kể từ sóc 1/1/1900. */
function newMoon(k: number): number {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
  const mean = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3 + 0.00033 * sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = (359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3) * dr;
  const N = (306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3) * dr;
  const F = (21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3) * dr;
  const shift = (0.1734 - 0.000393 * T) * sin(M) + 0.0021 * sin(2 * M) - 0.4068 * sin(N) + 0.0161 * sin(2 * N) - 0.0004 * sin(3 * N)
    + 0.0104 * sin(2 * F) - 0.0051 * sin(M + N) - 0.0074 * sin(M - N) + 0.0004 * sin(2 * F + M) - 0.0004 * sin(2 * F - M)
    - 0.0006 * sin(2 * F + N) + 0.001 * sin(2 * F - N) + 0.0005 * sin(2 * N + M);
  const delta = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return floor(mean + shift - delta + 0.5 + ZONE / 24);
}
/** Mặt trời đang ở cung nào trong 12 cung, lúc bắt đầu ngày này. */
function sunAt(day: number): number {
  const T = (day - 0.5 - ZONE / 24 - 2451545) / 36525, T2 = T * T, dr = PI / 180;
  const M = (357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2) * dr;
  const L = (280.46645 + 36000.76983 * T + 0.0003032 * T2 + (1.9146 - 0.004817 * T - 0.000014 * T2) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.00029 * sin(3 * M)) * dr;
  return floor((L - 2 * PI * floor(L / (2 * PI))) / PI * 6);
}
/** Sóc của tháng 11 âm trong năm dương này, tháng có Đông chí. */
function month11(year: number): number {
  const k = floor((toDay(`${year}-12-31`) - 2415021) / 29.530588853);
  return sunAt(newMoon(k)) >= 9 ? k - 1 : k;
}
const starts = new Map<number, number[]>();
/** Ngày đầu của tháng 1 đến 12 âm trong năm, thêm ngày đầu tháng liền sau mỗi tháng để biết tháng dài mấy ngày. Bỏ tháng nhuận. */
function monthsOf(year: number): number[] {
  const had = starts.get(year);
  if (had) return had;
  const out: number[] = [];
  const walk = (y: number, take: (month: number) => boolean) => { // các tháng từ tháng 11 năm y - 1 tới tháng 10 năm y
    const a = month11(y - 1), leap = month11(y) - a > 12;
    let skip = 0;
    if (leap) for (let i = 1; !skip; i++) if (sunAt(newMoon(a + i)) === sunAt(newMoon(a + i + 1))) skip = i;
    for (let i = 0, n = 0; n < 12; i++) {
      if (leap && i === skip) continue;
      const month = (n++ + 10) % 12 + 1;
      if (take(month)) { out[month * 2 - 2] = newMoon(a + i); out[month * 2 - 1] = newMoon(a + i + 1); }
    }
  };
  walk(year, m => m <= 10);
  walk(year + 1, m => m > 10);
  starts.set(year, out);
  return out;
}
/** Ngày dương của mùng 1 Tết. */
export const tet = (year: number) => toDate(monthsOf(year)[0]);
/** Ngày dương của một ngày âm. Tháng thiếu không có ngày 30 thì lấy ngày 29. */
export function fromLunar(year: number, month: number, day: number): string {
  const [a, b] = monthsOf(year).slice(month * 2 - 2, month * 2);
  return toDate(Math.min(a + day - 1, b - 1));
}
/** Ngày và tháng âm của một ngày dương. Tháng nhuận tính theo tháng cùng số. */
export function toLunar(date: string): { month: number; day: number } {
  const at = toDay(date), y = Number(date.slice(0, 4)), year = date < tet(y) ? y - 1 : y, all = monthsOf(year);
  let month = 12;
  while (month > 1 && all[month * 2 - 2] > at) month--;
  const [a, b] = [all[month * 2 - 2], all[month * 2 - 1]];
  return { month, day: (at < b ? at - a : at - b) + 1 };
}
