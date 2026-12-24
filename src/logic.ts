// Quy tắc nghiệp vụ. Không đụng tới giao diện hay nơi lưu dữ liệu, nên kiểm thử được bằng máy.
import type { Assignment, Conflict, Db, Duty, Kind, Place, Project, Status } from './types';

export const LIMIT = 6; // "Hạn chế phụ trách vượt 6 dự án"

export const TYPES = ['KTNL', 'KKKNK', 'KTNL+KKKNK', 'Khác'];
export const STATUS: Record<Status, string> = {
  chuanbi: 'Chuẩn bị', hientruong: 'Hiện trường', baocao: 'Làm báo cáo',
  tamdung: 'Tạm dừng', xong: 'Hoàn thành',
};
export const PLACES: Record<Place, string> = { CT: 'Công tác', VP1: 'Văn phòng 1', VP2: 'Văn phòng 2' };
// Giữ thứ tự mã 1.1 đến 7.7 của sheet "Lịch CT".
export const KINDS: Record<Kind, { label: string; short: string; away?: boolean; project?: boolean }> = {
  khaosat: { label: 'Khảo sát', short: 'KS', away: true, project: true },
  hientruong: { label: 'Hiện trường', short: 'HT', away: true, project: true },
  nghi: { label: 'Nghỉ', short: 'Nghỉ' },
  trong: { label: 'Khoảng trống công tác', short: 'Trống' },
  dichuyen: { label: 'Di chuyển', short: 'DC', away: true, project: true },
  baocao: { label: 'Báo cáo', short: 'BC', project: true },
  dihoc: { label: 'Đi học', short: 'Học', away: true },
};

// Ngày luôn là chuỗi YYYY-MM-DD, tính bằng UTC để không lệch múi giờ.
const toUTC = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const addDays = (d: string, n: number) => new Date(toUTC(d) + n * 864e5).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
export const weekday = (d: string) => new Date(toUTC(d)).getUTCDay(); // 0 = Chủ nhật
export const monday = (d: string) => addDays(d, -((weekday(d) + 6) % 7));
export const today = (n = new Date()) =>
  `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
export const range = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
export const monthDays = (m: string) => {
  const n = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
  return range(`${m}-01`, `${m}-${String(n).padStart(2, '0')}`);
};
export const addMonths = (m: string, n: number) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
export const saturdays = (m: string) => monthDays(m).filter(d => weekday(d) === 6);

export const isOpen = (p: Project) => p.status !== 'xong';
export const openCount = (db: Db, person: string) => db.projects.filter(p => isOpen(p) && p.tech === person).length;

// 'qua' = quá hạn, 'sap' = còn tối đa 14 ngày. Dự án đã xong hoặc tạm dừng thì không báo.
export const deadlineState = (p: Pick<Project, 'deadline' | 'status'>, now: string): '' | 'qua' | 'sap' => {
  if (!p.deadline || p.status === 'xong' || p.status === 'tamdung') return '';
  const left = diffDays(now, p.deadline);
  return left < 0 ? 'qua' : left <= 14 ? 'sap' : '';
};

// Hai việc cùng người, cùng ngày có vướng nhau không.
export const clash = (a: Assignment, b: Assignment) => {
  if (a.kind === 'nghi' || b.kind === 'nghi') return true;
  if (!KINDS[a.kind].away || !KINDS[b.kind].away) return false;
  return a.kind === 'dihoc' || b.kind === 'dihoc' || a.project !== b.project;
};
// Trực văn phòng thì không thể đang đi công tác; trực "Công tác" thì chỉ vướng ngày nghỉ hoặc đi học.
export const dutyClash = (duty: Duty, a: Assignment) =>
  a.kind === 'nghi' || a.kind === 'dihoc' || (duty.place !== 'CT' && !!KINDS[a.kind].away);

export function conflicts(db: Db): Conflict[] {
  interface Slot { person: string; date: string; work: Assignment[]; duty: Duty[] }
  const by = new Map<string, Slot>();
  const slot = (person: string, date: string) => {
    const k = person + '|' + date;
    let s = by.get(k);
    if (!s) by.set(k, (s = { person, date, work: [], duty: [] }));
    return s;
  };
  db.assignments.forEach(a => slot(a.person, a.date).work.push(a));
  db.duties.forEach(d => slot(d.person, d.date).duty.push(d));
  const out: Conflict[] = [];
  for (const s of by.values()) {
    const work = s.work.some((a, i) => s.work.slice(i + 1).some(b => clash(a, b)));
    const duty = s.duty.some(d => s.work.some(a => dutyClash(d, a)));
    const shift = s.duty.some((d, i) => s.duty.slice(i + 1).some(e => e.shift === d.shift));
    if (work || duty || shift) out.push({ person: s.person, date: s.date, reason: work ? 'work' : duty ? 'duty' : 'shift' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// Những ngày sẽ bị trùng nếu thêm các dòng mới vào lịch.
export function newConflicts(db: Db, added: Assignment[]) {
  const keys = new Set(added.map(a => a.person + '|' + a.date));
  return conflicts({ ...db, assignments: [...db.assignments, ...added] })
    .filter(c => keys.has(c.person + '|' + c.date));
}

export const sameWork = (a: Assignment, b: Assignment) =>
  a.person === b.person && a.date === b.date && a.kind === b.kind && (a.project || '') === (b.project || '');

// Theo công thức trong file trực: mỗi ca công tác 1 công, mỗi ca văn phòng 0,5 công.
// Đủ công khi đạt ít nhất một nửa số thứ 7 trong tháng.
export function dutyScore(db: Db, month: string) {
  const need = saturdays(month).length / 2;
  return db.people.filter(p => p.active && p.dept === 'KT').map(p => {
    const score = db.duties
      .filter(d => d.person === p.id && d.date.startsWith(month))
      .reduce((s, d) => s + (d.place === 'CT' ? 1 : 0.5), 0);
    return { person: p.id, score, need, ok: score >= need };
  });
}

// Mức bận của một người trong tuần bắt đầu từ thứ 2 `monday`.
// Chỉ so trên thứ 2 đến thứ 6; ngày nghỉ được trừ khỏi số ngày có thể làm. Việc cuối tuần đếm riêng.
export function weekLoad(db: Db, person: string, monday: string) {
  const end = addDays(monday, 6);
  const mine = db.assignments.filter(a => a.person === person && a.date >= monday && a.date <= end);
  const off = new Set(mine.filter(a => a.kind === 'nghi').map(a => a.date));
  const busy = new Set(mine.filter(a => a.kind !== 'nghi' && a.kind !== 'trong').map(a => a.date));
  const workdays = range(monday, addDays(monday, 4)).filter(d => !off.has(d));
  const used = workdays.filter(d => busy.has(d)).length;
  const weekend = [addDays(monday, 5), end].filter(d => busy.has(d)).length;
  return { used, capacity: workdays.length, free: workdays.length - used, weekend };
}

// Kiểm tra bản sao lưu trước khi ghi đè dữ liệu đang có.
export function validate(input: unknown): string {
  // Dữ liệu từ bên ngoài, chưa biết hình dạng nên kiểm tra từng phần.
  const db = input as Db;
  const lists = ['people', 'projects', 'assignments', 'duties'] as const;
  if (!db || typeof db !== 'object' || lists.some(k => !Array.isArray(db[k]))) return 'Thiếu danh sách dữ liệu.';
  const str = (v: unknown): v is string => typeof v === 'string';
  const day = (v: unknown) => str(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const optDay = (v: unknown) => v === undefined || v === '' || day(v);
  const people = new Set(db.people.map(p => p && p.id));
  const projects = new Set(db.projects.map(p => p && p.id));
  if (!db.people.every(p => p && str(p.id) && str(p.name) && ['KT', 'KD'].includes(p.dept))) return 'Danh sách nhân sự không hợp lệ.';
  if (!db.projects.every(p => p && str(p.id) && str(p.company) && Object.hasOwn(STATUS, p.status)
    && (['signed', 'deadline', 'fileDate', 'reportDate', 'printDate'] as const).every(k => optDay(p[k]))
    && [p.tech, p.sales].every(x => !x || people.has(x)))) return 'Danh sách dự án không hợp lệ.';
  if (!db.assignments.every(a => a && str(a.id) && day(a.date) && Object.hasOwn(KINDS, a.kind)
    && people.has(a.person) && (!a.project || projects.has(a.project)))) return 'Lịch phân công không hợp lệ.';
  if (!db.duties.every(d => d && str(d.id) && day(d.date) && people.has(d.person)
    && ['CT', 'VP1', 'VP2'].includes(d.place) && ['S', 'C'].includes(d.shift))) return 'Lịch trực thứ 7 không hợp lệ.';
  return '';
}
