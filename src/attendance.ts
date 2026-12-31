// Quy tắc chấm công. Mức công của từng công ty nằm trong Cài đặt.
import { addDays, groupBy, isPlanned, markOfWork, monthDays, range, surveyWork, today, weekday, withTrips } from './logic';
import { autoOf, BLANK, BY_WORK, isOff, markAt, markOfJob, openMarks, settingsOf, staffMay } from './settings';
import type { Db, Duty, Mark, Person, Settings, Shift } from './types';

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
/** Các buổi có ghi công, không kể buổi đã xoá tay. */
export const punched = (duties: Duty[]) => duties.filter(d => d.place !== BLANK);
/** Ghi `mark` cho các ô, thay những gì đang có ở đúng buổi đó. `mark` rỗng là xoá: ngày thuộc phần tự chấm thì giữ dấu để trống, để không bị điền lại. */
export function setMarks(db: Db, cells: Cell[], shifts: Shift[], mark: string, id: () => string, now = today()): Db {
  const s = settingsOf(db), auto = autoOf(s), stay = !mark && auto ? cells.filter(c => c.date >= auto.from && c.date <= now) : [];
  if (stay.length) {
    const held = new Set(db.duties.map(d => `${d.person}|${d.date}|${d.shift}`));
    let out = setMarks(db, cells.filter(c => !stay.includes(c)), shifts, '', id, '');
    for (const x of shifts) out = setMarks(out, stay.filter(c => held.has(`${c.person}|${c.date}|${x}`)), [x], BLANK, id, now);
    return out;
  }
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

/** Một người ở một nơi trong ngày. `shift` là chỉ một buổi, không có là cả ngày. */
export interface Here { person: string; shift?: Shift }
/** Xếp công theo loại rồi theo ngày. Loại đã ngừng chỉ có mặt khi còn buổi công. `missing` là người chưa chấm buổi nào của ngày làm việc đã tới. */
export function byPlace(db: Db, people: Person[], days: string[], now = today()): { rows: { mark: Mark; days: Map<string, Here[]> }[]; missing: Map<string, string[]> } {
  const s = settingsOf(db), show = new Set(days), at = groupBy(punched(db.duties).filter(d => show.has(d.date)), d => d.person + d.date);
  const rows = new Map(openMarks(s).map(mark => [mark.key, { mark, days: new Map<string, Here[]>() }])), missing = new Map<string, string[]>();
  for (const date of days) for (const p of people) {
    const list = at.get(p.id + date);
    if (!list) {
      if (p.active && date <= now && !isOff(s, date) && date >= addedOn(p.id, now)) missing.set(date, [...(missing.get(date) ?? []), p.id]);
      continue;
    }
    for (const [key, same] of groupBy(list, d => markAt(s, d.place).key)) {
      const row = rows.get(key) ?? { mark: markAt(s, same[0].place), days: new Map<string, Here[]>() }, whole = SHIFTS.every(x => same.some(d => d.shift === x));
      rows.set(key, row);
      row.days.set(date, [...(row.days.get(date) ?? []), whole ? { person: p.id } : { person: p.id, shift: same[0].shift }]);
    }
  }
  return { rows: [...rows.values()], missing };
}

const usualMark = (s: Settings) => openMarks(s).find(m => m.base === 'lam') ?? markOfJob(s, 'baocao');
/** Loại công theo lịch của các ngày `from` tới `to`: việc xếp theo ngày, chuyến đi, mốc. Lịch không có gì khác ngày thường thì không có loại nào. */
function special(db: Db, from: string, to: string) {
  const s = settingsOf(db), all = withTrips(db).assignments, list = [...all, ...surveyWork(db.projects, all, db.trips, from, to, s)];
  const work = groupBy(list.filter(a => !isPlanned(a) || a.step), a => a.person + a.date);
  const usual = usualMark(s);
  /** Việc phải đi công tác được tính trước, rồi tới nghỉ, rồi tới việc được gán loại khác thường ngày. */
  return (c: Cell): Mark | undefined => {
    const marks = (work.get(c.person + c.date) ?? []).map(a => markOfWork(s, a));
    return marks.find(m => m.base === 'di') ?? marks.find(m => m.base === 'nghi') ?? marks.find(m => m.key !== usual.key);
  };
}
function planned(db: Db, from: string, to: string) {
  const at = special(db, from, to), usual = usualMark(settingsOf(db)).key;
  return (c: Cell) => at(c)?.key ?? usual;
}
/** Loại công gợi ý cho một ngày theo lịch, để chấm trên điện thoại chỉ cần một lần bấm. */
export const suggest = (db: Db, c: Cell): string => planned(db, c.date, c.date)(c);

/** Người và ngày nào đang hiện trong bảng chấm công. */
type Shown = (p: Person, date: string) => boolean;
/** Các ngày làm việc còn trống tới hết `until`. Ngày trước khi người đó được thêm vào Nhân sự thì không tính, như tự chấm và bảng Theo nơi, để không ghi thừa công: `early` là những ai còn ngày trống như vậy. */
function blanks(db: Db, month: string, until: string, shown: Shown = () => true) {
  const s = settingsOf(db), marked = new Set(punched(db.duties).map(d => d.person + d.date)), cells: Cell[] = [], early = new Set<string>();
  for (const date of monthDays(month)) if (date <= until && !isOff(s, date)) for (const p of db.people) {
    if (!p.active || marked.has(p.id + date) || !shown(p, date)) continue;
    if (date < addedOn(p.id, until)) early.add(p.id); else cells.push({ person: p.id, date });
  }
  return { cells, early };
}
/** Những người còn ngày trống mà fillFromSchedule không điền, vì khi đó chưa có tên trong Nhân sự. */
export const tooEarly = (db: Db, month: string, until: string, shown?: Shown): string[] => [...blanks(db, month, until, shown).early];
/** Điền các ngày làm việc còn trống, tới hết `until`, dựa vào lịch điều phối. Bảng đang lọc thì chỉ điền phần đang hiện. Ngày đã chấm thì giữ nguyên.
    Mốc được gán loại chấm công thì tính luôn, chuyến không gắn với mốc nào thì phải là kế hoạch chính thức. */
export function fillFromSchedule(db: Db, month: string, until: string, id: () => string, shown?: Shown): Db {
  const days = monthDays(month), markFor = planned(db, days[0], days.at(-1)!);
  let out = db;
  for (const [mark, list] of groupBy(blanks(db, month, until, shown).cells, markFor)) out = setMarks(out, list, SHIFTS, mark, id);
  return out;
}

/** Tự chấm nhìn lại tối đa chừng này ngày, để máy lâu ngày mới mở không điền cả một quãng dài. */
const BACK = 14;
/** Ngày thêm người này vào Nhân sự, đọc từ mã của newId trong store.ts. Mã kiểu khác thì không biết. */
function addedOn(id: string, now: string): string {
  const at = /^n([0-9a-z]{8})[0-9a-z]{6,}$/.exec(id), d = at ? today(new Date(parseInt(at[1], 36))) : '';
  return d >= '2024-01-01' && d <= now ? d : '';
}
/** Loại công tự chấm của một ngày, rỗng là không tự chấm. */
function autoMark(s: Settings, how: 'plan' | 'open', at: Mark | undefined, off: boolean): string {
  const rule = autoOf(s)?.[how] ?? {}, away = at?.base === 'di';
  // Đã xếp nghỉ trên lịch thì theo lịch là nghỉ. Mở máy trong ngày xếp nghỉ thì để người đó tự chấm.
  if (at?.base === 'nghi') return how === 'plan' && !off && Object.keys(rule).length ? at.key : '';
  const pick = rule[off ? (away ? 'dile' : 'le') : away ? 'di' : 'thuong'];
  if (!pick) return '';
  if (at && (pick === BY_WORK || !away)) return at.key;
  return openMarks(s).some(m => m.key === pick) ? pick : '';
}
/** Tự chấm các ngày còn trống từ ngày bật tới hôm nay, theo Cài đặt công ty. Ngày đã có công, dù chỉ một buổi, thì giữ nguyên.
    `me` là người đang dùng máy, `opened` là hôm nay họ đã mở máy. `all` là điền cho mọi người, không thì chỉ cho `me`. `open` là ngày sớm nhất còn được chấm.
    Loại công khi mở máy đi trước: ngày có loại đó thì phần theo lịch đợi hết ngày mới điền.
    Mã của mỗi buổi suy ra từ người và ngày, nên hai máy cùng điền một buổi thì ra đúng một dòng. */
export function autoFill(db: Db, { me, all, opened, now = today(), open = '' }: { me: string; all: boolean; opened: boolean; now?: string; open?: string }): Db {
  const s = settingsOf(db), auto = autoOf(s);
  if (!auto) return db;
  const start = [auto.from, addDays(now, -BACK), open].sort().at(-1)!;
  if (start > now) return db;
  const days = range(start, now), at = special(db, start, now), old = addDays(now, -BACK);
  const lately = db.duties.filter(d => d.date >= old && d.date <= now), marked = new Set(lately.map(d => d.person + d.date)), known = new Map<string, string>();
  for (const d of lately) if (d.date < (known.get(d.person) ?? '9')) known.set(d.person, d.date);
  let last = addDays(now, -1);
  while (isOff(s, last) && last > old) last = addDays(last, -1);
  const added: Duty[] = [];
  for (const p of db.people) {
    if (!p.active || (!all && p.id !== me)) continue;
    // Không điền những ngày trước buổi công gần đây đầu tiên, để người vừa thêm hoặc vừa làm lại không bị ghi thừa công.
    const first = [addedOn(p.id, now), known.get(p.id) ?? last].sort().at(-1)!;
    for (const date of days) {
      if (date < first || marked.has(p.id + date)) continue;
      const work = at({ person: p.id, date }), off = isOff(s, date), onOpen = date === now && staffMay(s, 'cong') ? autoMark(s, 'open', work, off) : '';
      const mark = !onOpen ? autoMark(s, 'plan', work, off) : opened && p.id === me ? onOpen : '';
      if (mark) added.push(...SHIFTS.map(shift => ({ id: `tu-${p.id}-${date}-${shift}`, person: p.id, date, place: mark, shift })));
    }
  }
  return added.length ? { ...db, duties: [...db.duties, ...added] } : db;
}

/** Trên điện thoại chỉ chấm được hôm nay và hôm qua. Database cũng chặn đúng như vậy, xem private.phone_days trong supabase/migrations. */
export const phoneDays = (now: string) => [now, addDays(now, -1)];
