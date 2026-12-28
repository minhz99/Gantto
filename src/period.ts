// Khoảng thời gian đang xem ở các biểu đồ: tuần, tháng, quý, năm. Luôn khớp với lịch, không phải "30 ngày gần đây".
import { settingsOf } from './settings';
import { addDays, addMonths, datesOf, dueOf, isOpen, monday, monthDays, today } from './logic';
import type { Db, Project } from './types';

export type Unit = 'tuan' | 'haituan' | 'sautuan' | 'muoihaituan' | 'thang' | 'quy' | 'nam';
export const UNITS: Record<Unit, string> = { tuan: 'Tuần', haituan: '2 tuần', sautuan: '6 tuần', muoihaituan: '12 tuần', thang: 'Tháng', quy: 'Quý', nam: 'Năm' };
/** `at` là một ngày bất kỳ trong khoảng. */
export interface Period { unit: Unit; at: string }
export interface Span { start: string; end: string }

const MONTHS = { thang: 1, quy: 3, nam: 12 };
const firstMonth = (at: string, n: number) => `${at.slice(0, 4)}-${String(Math.floor((Number(at.slice(5, 7)) - 1) / n) * n + 1).padStart(2, '0')}`;

export function spanOf({ unit, at }: Period): Span {
  if (unit === 'tuan' || unit === 'haituan') { const start = monday(at); return { start, end: addDays(start, unit === 'tuan' ? 6 : 13) }; }
  if (unit === 'sautuan') { const start = addDays(monday(at), -7); return { start, end: addDays(start, 41) }; } // thấy cả tuần vừa qua
  if (unit === 'muoihaituan') { const start = monday(at); return { start, end: addDays(start, 83) }; } // chỉ nhìn về phía trước
  const n = MONTHS[unit], from = firstMonth(at, n);
  return { start: `${from}-01`, end: monthDays(addMonths(from, n - 1)).at(-1)! };
}
export function move({ unit, at }: Period, by: number): Period {
  if (unit === 'tuan' || unit === 'haituan') return { unit, at: addDays(monday(at), 7 * by) };
  if (unit === 'sautuan') return { unit, at: addDays(monday(at), 14 * by) };
  if (unit === 'muoihaituan') return { unit, at: addDays(monday(at), 28 * by) };
  const n = MONTHS[unit];
  return { unit, at: `${addMonths(firstMonth(at, n), n * by)}-01` };
}
/** Đổi đơn vị mà vẫn ở quanh chỗ đang xem. Khoảng đang xem có hôm nay thì khoảng mới cũng có. */
export function change(p: Period, unit: Unit, now = today()): Period {
  const { start, end } = spanOf(p);
  return { unit, at: now >= start && now <= end ? now : unit === 'sautuan' ? addDays(monday(start), 7) : start };
}
const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
export function labelOf(p: Period): string {
  const { start, end } = spanOf(p), y = start.slice(0, 4), m = Number(start.slice(5, 7));
  if (p.unit === 'thang') return `Tháng ${m}/${y}`;
  if (p.unit === 'quy') return `Quý ${(m + 2) / 3}/${y}`;
  if (p.unit === 'nam') return `Năm ${y}`;
  return `${dm(start)} – ${dm(end)}`;
}
export const monthsIn = ({ start, end }: Span) => {
  const out: string[] = [];
  for (let m = start.slice(0, 7); m <= end.slice(0, 7); m = addMonths(m, 1)) out.push(m);
  return out;
};
export const weeksIn = ({ start, end }: Span) => {
  const out: string[] = [];
  for (let d = monday(start); d <= end; d = addDays(d, 7)) out.push(d);
  return out;
};

/** Dự án có chạy trong khoảng này không: từ ngày ký tới hạn hoặc mốc cuối, chưa xong mà quá hạn thì tính tới hôm nay. Không có ngày nào thì không biết, coi như có. */
export function during(db: Db, p: Project, { start, end }: Span, now = today()): boolean {
  const dates = [p.signed, dueOf(p, settingsOf(db)), ...datesOf(db, p)].filter(Boolean).sort();
  if (!dates.length) return true;
  const from = p.signed || dates[0], last = dates[dates.length - 1], to = isOpen(p) && last < now ? now : last;
  return from <= end && to >= start;
}
