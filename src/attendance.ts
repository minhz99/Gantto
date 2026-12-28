// Quy tắc chấm công. Mức công của từng công ty nằm trong Cài đặt.
import { addDays, groupBy, isPlanned, markOfWork, monthDays, surveyWork, weekday, withTrips } from './logic';
import { isOff, markAt, markOfJob, openMarks, settingsOf } from './settings';
import type { Db, Duty, Settings, Shift } from './types';

const isSaturday = (date: string) => weekday(date) === 6;
/** Số công của một buổi. Ngày thường, mỗi buổi là nửa ngày. */
export function credit(d: Duty, s: Settings): number {
  const m = markAt(s, d.place);
  return isSaturday(d.date) ? m.sat : m.day / 2;
}

export const SHIFTS: Shift[] = ['S', 'C'];

interface Total { person: string; score: number; away: number; leave: number }
/** Tổng tháng của từng người. `away` và `leave` tính bằng ngày, mỗi buổi là nửa ngày. */
export function totals(db: Db, month: string): Map<string, Total> {
  const out = new Map<string, Total>(), s = settingsOf(db);
  for (const d of db.duties) {
    if (!d.date.startsWith(month)) continue;
    let t = out.get(d.person);
    if (!t) out.set(d.person, (t = { person: d.person, score: 0, away: 0, leave: 0 }));
    t.score = Math.round((t.score + credit(d, s)) * 1000) / 1000;
    const { base } = markAt(s, d.place);
    if (base === 'di') t.away += 0.5;
    if (base === 'nghi') t.leave += 0.5;
  }
  return out;
}

export interface Cell { person: string; date: string }
/** Ghi `mark` cho các ô, thay những gì đang có ở đúng buổi đó. `mark` rỗng là xoá. */
export function setMarks(db: Db, cells: Cell[], shifts: Shift[], mark: string, id: () => string): Db {
  const s = settingsOf(db);
  const key = (c: Cell, s: Shift) => `${c.person}|${c.date}|${s}`;
  const target = new Set(cells.flatMap(c => shifts.map(x => key(c, x))));
  const kept = new Set<string>();
  const duties = db.duties.filter(d => {
    const k = key(d, d.shift);
    if (!target.has(k)) return true;
    if (markAt(s, d.place).key !== mark || kept.has(k)) return false;
    kept.add(k);
    return true;
  });
  if (mark) for (const c of cells) for (const shift of shifts) {
    if (!kept.has(key(c, shift))) duties.push({ id: id(), person: c.person, date: c.date, place: mark, shift });
  }
  return { ...db, duties };
}

/** Mọi ô đều đã ghi đúng loại `mark` ở các buổi này. */
export function allMarked(db: Db, cells: Cell[], shifts: Shift[], mark: string): boolean {
  const s = settingsOf(db), has = new Set(db.duties.filter(d => markAt(s, d.place).key === mark).map(d => `${d.person}|${d.date}|${d.shift}`));
  return cells.every(c => shifts.every(x => has.has(`${c.person}|${c.date}|${x}`)));
}

/** Lịch của các ngày `from` tới `to`, gom theo người và ngày: việc xếp theo ngày, chuyến đi, mốc. */
function planned(db: Db, from: string, to: string) {
  const s = settingsOf(db), all = withTrips(db).assignments, list = [...all, ...surveyWork(db.projects, all, from, to, s)];
  const work = groupBy(list.filter(a => !isPlanned(a) || a.step), a => a.person + a.date);
  const usual = openMarks(s).find(m => m.base === 'lam') ?? markOfJob(s, 'baocao');
  /** Việc phải đi công tác được tính trước, rồi tới nghỉ, rồi tới việc được gán loại khác thường ngày. */
  return (c: Cell) => {
    const marks = (work.get(c.person + c.date) ?? []).map(a => markOfWork(s, a));
    return (marks.find(m => m.base === 'di') ?? marks.find(m => m.base === 'nghi') ?? marks.find(m => m.key !== usual.key) ?? usual).key;
  };
}
/** Loại công gợi ý cho một ngày theo lịch, để chấm trên điện thoại chỉ cần một lần bấm. */
export const suggest = (db: Db, c: Cell): string => planned(db, c.date, c.date)(c);

/** Điền các ngày làm việc còn trống, tới hết `until`, dựa vào lịch điều phối. Ngày đã chấm thì giữ nguyên.
    Mốc được gán loại chấm công thì tính luôn, chuyến không gắn với mốc nào thì phải là kế hoạch chính thức. */
export function fillFromSchedule(db: Db, month: string, until: string, id: () => string): Db {
  const s = settingsOf(db), days = monthDays(month);
  const marked = new Set(db.duties.map(d => d.person + d.date));
  const markFor = planned(db, days[0], days.at(-1)!);
  const cells = days.filter(d => d <= until && !isOff(s, d)).flatMap(date => db.people.filter(p => p.active && !marked.has(p.id + date)).map(p => ({ person: p.id, date })));
  let out = db;
  for (const [mark, list] of groupBy(cells, markFor)) out = setMarks(out, list, SHIFTS, mark, id);
  return out;
}

/** Trên điện thoại chỉ chấm được hôm nay và hôm qua. Database cũng chặn đúng như vậy, xem 20261227070000_cham_cong_dien_thoai.sql. */
export const phoneDays = (now: string) => [now, addDays(now, -1)];
