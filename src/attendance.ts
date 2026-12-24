// Quy tắc chấm công. Muốn đổi mức công thì chỉ sửa ở đây.
import { groupBy, KINDS, monthDays, weekday } from './logic';
import type { Db, Duty, Place, Shift } from './types';

/** Số công của mỗi buổi. Thứ 7 giữ cách tính của file trực thứ 7 cũ. */
const WEEKDAY: Partial<Record<Place, number>> = { VP: 0.5, CT: 0.55, NP: 0 };
const SATURDAY: Partial<Record<Place, number>> = { CT: 1, VP1: 0.5, VP2: 0.5 };
export const isSaturday = (date: string) => weekday(date) === 6;
export const credit = (d: Duty) => (isSaturday(d.date) ? SATURDAY : WEEKDAY)[d.place] ?? 0;

export const SHIFTS: Shift[] = ['S', 'C'];
/** Loại công chấm được ngoài thứ 7. */
export const MARKS = { VP: 'Văn phòng', CT: 'Công tác', NP: 'Nghỉ phép' } as const;
export type Mark = keyof typeof MARKS;

export interface Total { person: string; score: number; away: number; leave: number }
/** Tổng tháng của từng người. `away` và `leave` tính bằng ngày, mỗi buổi là nửa ngày. */
export function totals(db: Db, month: string): Map<string, Total> {
  const out = new Map<string, Total>();
  for (const d of db.duties) {
    if (!d.date.startsWith(month)) continue;
    let t = out.get(d.person);
    if (!t) out.set(d.person, (t = { person: d.person, score: 0, away: 0, leave: 0 }));
    t.score = Math.round((t.score + credit(d)) * 100) / 100;
    if (d.place === 'CT') t.away += 0.5;
    if (d.place === 'NP') t.leave += 0.5;
  }
  return out;
}

export interface Cell { person: string; date: string }
/** Ghi `mark` cho các ô, thay những gì đang có ở đúng buổi đó. `mark` rỗng là xoá. Không đụng tới thứ 7. */
export function setMarks(db: Db, cells: Cell[], shifts: Shift[], mark: Mark | '', id: () => string): Db {
  const open = cells.filter(c => !isSaturday(c.date));
  const key = (c: Cell, s: Shift) => `${c.person}|${c.date}|${s}`;
  const target = new Set(open.flatMap(c => shifts.map(s => key(c, s))));
  const kept = new Set<string>();
  const duties = db.duties.filter(d => {
    const k = key(d, d.shift);
    if (!target.has(k)) return true;
    if (d.place !== mark || kept.has(k)) return false;
    kept.add(k);
    return true;
  });
  if (mark) for (const c of open) for (const shift of shifts) {
    if (!kept.has(key(c, shift))) duties.push({ id: id(), person: c.person, date: c.date, place: mark, shift });
  }
  return { ...db, duties };
}

/** Điền các ngày thứ 2 đến thứ 6 còn trống, tới hết `until`, dựa vào lịch điều phối. Ngày đã chấm thì giữ nguyên. */
export function fillFromSchedule(db: Db, month: string, until: string, id: () => string): Db {
  const marked = new Set(db.duties.map(d => d.person + d.date));
  const work = groupBy(db.assignments, a => a.person + a.date);
  let out = db;
  for (const mark of Object.keys(MARKS) as Mark[]) {
    const cells = monthDays(month).filter(d => d <= until && weekday(d) % 6 !== 0).flatMap(date =>
      db.people.filter(p => p.active && !marked.has(p.id + date)).map(p => ({ person: p.id, date })))
      .filter(c => {
        const kinds = (work.get(c.person + c.date) ?? []).map(a => a.kind);
        // Đi học không phải công tác dự án nên tính như ngày làm việc bình thường.
        const away = kinds.some(k => KINDS[k].away && KINDS[k].project);
        return mark === (away ? 'CT' : kinds.includes('nghi') ? 'NP' : 'VP');
      });
    out = setMarks(out, cells, SHIFTS, mark, id);
  }
  return out;
}
