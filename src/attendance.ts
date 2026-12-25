// Quy tắc chấm công. Mức công của từng công ty nằm trong Cài đặt.
import { groupBy, isPlanned, KINDS, monthDays, weekday, withTrips } from './logic';
import { settingsOf } from './settings';
import type { Db, Duty, Settings, Shift } from './types';

const isSaturday = (date: string) => weekday(date) === 6;
/** Số công của một buổi. Ngày thường, mỗi buổi là nửa ngày. */
export function credit(d: Duty, s: Settings): number {
  if (d.place === 'NP') return 0;
  const trip = d.place === 'CT';
  return isSaturday(d.date) ? (trip ? s.satTrip : s.satOffice) : (trip ? s.trip : s.office) / 2;
}

export const SHIFTS: Shift[] = ['S', 'C'];
/** Loại công chấm được. */
export const MARKS = { VP: 'Văn phòng', CT: 'Công tác', NP: 'Nghỉ phép' } as const;
export type Mark = keyof typeof MARKS;
/** VP1, VP2 là hai văn phòng của ca thứ 7 nhập từ trước, tính như văn phòng. */
export const markOf = (d: Duty): Mark => (d.place === 'CT' || d.place === 'NP' ? d.place : 'VP');

export interface Total { person: string; score: number; away: number; leave: number }
/** Tổng tháng của từng người. `away` và `leave` tính bằng ngày, mỗi buổi là nửa ngày. */
export function totals(db: Db, month: string): Map<string, Total> {
  const out = new Map<string, Total>(), s = settingsOf(db);
  for (const d of db.duties) {
    if (!d.date.startsWith(month)) continue;
    let t = out.get(d.person);
    if (!t) out.set(d.person, (t = { person: d.person, score: 0, away: 0, leave: 0 }));
    t.score = Math.round((t.score + credit(d, s)) * 1000) / 1000;
    if (d.place === 'CT') t.away += 0.5;
    if (d.place === 'NP') t.leave += 0.5;
  }
  return out;
}

export interface Cell { person: string; date: string }
/** Ghi `mark` cho các ô, thay những gì đang có ở đúng buổi đó. `mark` rỗng là xoá. */
export function setMarks(db: Db, cells: Cell[], shifts: Shift[], mark: Mark | '', id: () => string): Db {
  const key = (c: Cell, s: Shift) => `${c.person}|${c.date}|${s}`;
  const target = new Set(cells.flatMap(c => shifts.map(s => key(c, s))));
  const kept = new Set<string>();
  const duties = db.duties.filter(d => {
    const k = key(d, d.shift);
    if (!target.has(k)) return true;
    if (markOf(d) !== mark || kept.has(k)) return false;
    kept.add(k);
    return true;
  });
  if (mark) for (const c of cells) for (const shift of shifts) {
    if (!kept.has(key(c, shift))) duties.push({ id: id(), person: c.person, date: c.date, place: mark, shift });
  }
  return { ...db, duties };
}

/** Điền các ngày thứ 2 đến thứ 6 còn trống, tới hết `until`, dựa vào lịch điều phối. Ngày đã chấm thì giữ nguyên. */
export function fillFromSchedule(db: Db, month: string, until: string, id: () => string): Db {
  const marked = new Set(db.duties.map(d => d.person + d.date));
  const work = groupBy(withTrips(db).assignments.filter(a => !isPlanned(a)), a => a.person + a.date);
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
