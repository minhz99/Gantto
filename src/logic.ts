// Quy tắc nghiệp vụ. Không đụng tới giao diện hay nơi lưu dữ liệu, nên kiểm thử được bằng máy.
import type { Assignment, Conflict, Db, Duty, Kind, Milestone, Place, Project, Stage, Status } from './types';

export const LIMIT = 6; // "Hạn chế phụ trách vượt 6 dự án"

export const TYPES = ['KTNL', 'KKKNK', 'KTNL+KKKNK', 'Khác'];
export const STAGE: Record<Stage, string> = {
  sap: 'Sắp làm', lam: 'Đang làm', viet: 'Đang viết báo cáo', tamdung: 'Tạm dừng', xong: 'Hoàn thành',
};
export const STATUS: Record<Status, string> = { auto: 'Tự động theo mốc và lịch', ...STAGE };
export const defaultMilestones = (): Milestone[] => [
  { key: 'khaosat', name: 'Khảo sát', plan: '', done: '' },
  { key: 'mem', name: 'Gửi bản mềm', plan: '', done: '' },
  { key: 'cung', name: 'Xuất bản cứng', plan: '', done: '' },
];
export const blankProject = (): Project => ({
  id: '', code: '', company: '', type: TYPES[0], status: 'auto', tech: '', sales: '', helpers: [], signed: '', deadline: '',
  milestones: defaultMilestones(), industry: '', address: '', contact: '', phone: '', auditYear: '', auditBy: '', firstAudit: false,
  copies: 0, note: '', toe: 0, proposed: '', applied: '', shared: false, viewers: [],
});
/** Khoảng thời gian thiếu ngày cuối, hoặc ngày cuối sớm hơn ngày đầu. */
export const badRange = (m: Milestone) => !!m.from && m.from > m.plan;
export const PLACES: Record<Place, string> = { CT: 'Công tác', VP1: 'Văn phòng 1', VP2: 'Văn phòng 2', VP: 'Văn phòng', NP: 'Nghỉ phép' };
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

// Map.groupBy chưa có ở các trình duyệt cũ.
export function groupBy<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x), group = out.get(k);
    if (group) group.push(x); else out.set(k, [x]);
  }
  return out;
}

// Khảo sát có thể chỉ nằm trên lịch, nên không bắt buộc phải nhập ngày xong mới tính là hoàn thành.
const allDone = (p: Project) => p.milestones.every(m => m.done || m.key === 'khaosat');
export const isOpen = (p: Project) => p.status !== 'xong' && !(p.status === 'auto' && allDone(p));
export const openCount = (db: Db, person: string) => db.projects.filter(p => isOpen(p) && p.tech === person).length;

// 'qua' = quá hạn, 'sap' = còn tối đa 14 ngày. Dự án đã xong hoặc tạm dừng thì không báo.
export const deadlineState = (p: Project, now: string): '' | 'qua' | 'sap' => {
  if (!p.deadline || !isOpen(p) || p.status === 'tamdung') return '';
  const left = diffDays(now, p.deadline);
  return left < 0 ? 'qua' : left <= 14 ? 'sap' : '';
};

/** `from` khác rỗng là một khoảng, kết thúc ở `plan`. */
export interface Step { key: string; name: string; from: string; plan: string; done: string; state: 'done' | 'late' | 'todo' }

/** Các mốc theo thứ tự: ngày ký, mốc giữa chừng, thời hạn. Ngày khảo sát lấy từ lịch nếu chưa nhập. */
export function steps(db: Db, p: Project, now: string): Step[] {
  const step = (key: string, name: string, plan: string, done: string, from = ''): Step =>
    ({ key, name, from, plan, done, state: done ? 'done' : plan && plan < now ? 'late' : 'todo' });
  const surveys = db.assignments.filter(a => a.project === p.id && a.kind === 'khaosat').map(a => a.date).sort();
  const middle = p.milestones.map(m => {
    if (m.key !== 'khaosat') return step(m.key, m.name, m.plan, m.done, m.from);
    return step(m.key, m.name, m.plan || surveys.find(d => d >= now) || '', m.done || surveys.findLast(d => d < now) || '', m.from);
  });
  const signed = p.signed && p.signed <= now;
  return [
    step('ky', 'Ký hợp đồng', p.signed, signed ? p.signed : ''),
    ...middle,
    step('han', 'Thời hạn hợp đồng', p.deadline, isOpen(p) ? '' : p.deadline),
  ];
}
/** Mốc cần làm kế tiếp: chưa xong và có ngày dự kiến sớm nhất. */
export function nextStep(list: Step[]): Step | undefined {
  const left = list.filter(s => s.state !== 'done');
  return left.filter(s => s.plan).sort((a, b) => a.plan.localeCompare(b.plan))[0] ?? left[0];
}

export function stageOf(db: Db, p: Project, now: string): Stage {
  if (p.status !== 'auto') return p.status;
  if (!isOpen(p)) return 'xong';
  const list = steps(db, p, now);
  const done = (key: string) => list.some(s => s.key === key && s.state === 'done');
  const visits = db.assignments.filter(a => a.project === p.id && a.kind === 'hientruong').map(a => a.date);
  const visited = visits.some(d => d < now);
  if (done('mem')) return 'viet';
  if (!done('khaosat') && !visited) return 'sap';
  return visited && !visits.some(d => d >= now) ? 'viet' : 'lam';
}

// Hai việc cùng người, cùng ngày có vướng nhau không.
export const clash = (a: Assignment, b: Assignment) => {
  if (a.kind === 'nghi' || b.kind === 'nghi') return true;
  if (!KINDS[a.kind].away || !KINDS[b.kind].away) return false;
  return a.kind === 'dihoc' || b.kind === 'dihoc' || a.project !== b.project;
};
// Trực văn phòng thì không thể đang đi công tác; trực "Công tác" thì chỉ vướng ngày nghỉ hoặc đi học.
export const dutyClash = (duty: Duty, a: Assignment) =>
  a.kind === 'nghi' || a.kind === 'dihoc' || (duty.place !== 'CT' && !!KINDS[a.kind].away);
// Chấm công ngày khác: lịch chỉ ghi theo ngày, nên nửa ngày văn phòng nửa ngày công tác vẫn là khớp.
const markClash = (marks: Duty[], a: Assignment) => {
  if (a.kind === 'nghi') return marks.some(d => d.place !== 'NP');
  if (!KINDS[a.kind].away) return false;
  return a.kind === 'dihoc' ? marks.every(d => d.place === 'NP') : !marks.some(d => d.place === 'CT');
};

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
    const duty = s.duty.length > 0 && s.work.some(a => (weekday(s.date) === 6 ? s.duty.some(d => dutyClash(d, a)) : markClash(s.duty, a)));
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
      .filter(d => d.person === p.id && d.date.startsWith(month) && weekday(d.date) === 6)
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
  const lists = ['people', 'projects', 'assignments', 'duties', 'groups'] as const;
  if (!db || typeof db !== 'object' || lists.some(k => !Array.isArray(db[k]))) return 'Thiếu danh sách dữ liệu.';
  const TEXT = ['id', 'code', 'company', 'type', 'tech', 'sales', 'signed', 'deadline', 'industry', 'address', 'contact', 'phone', 'auditYear', 'auditBy', 'proposed', 'applied', 'note'] as const;
  const str = (v: unknown): v is string => typeof v === 'string';
  const day = (v: unknown) => str(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const optDay = (v: unknown) => v === undefined || v === '' || day(v);
  const ids = (v: unknown) => Array.isArray(v) && v.every(str);
  const people = new Set(db.people.map(p => p && p.id));
  const projects = new Set(db.projects.map(p => p && p.id));
  if (!db.people.every(p => p && str(p.id) && str(p.name) && str(p.short) && typeof p.active === 'boolean' && ['KT', 'KD'].includes(p.dept))) return 'Danh sách nhân sự không hợp lệ.';
  if (!db.projects.every(p => p && typeof p.toe === 'number' && TEXT.every(k => str(p[k])) && Object.hasOwn(STATUS, p.status)
    && optDay(p.signed) && optDay(p.deadline)
    && typeof p.shared === 'boolean' && ids(p.viewers) && ids(p.helpers)
    && typeof p.firstAudit === 'boolean' && Number.isInteger(p.copies) && p.copies >= 0 && /^(\d{4})?$/.test(p.auditYear)
    && Array.isArray(p.milestones) && new Set(p.milestones.map(m => m?.key)).size === p.milestones.length
    && p.milestones.every(m => m && str(m.key) && str(m.name) && optDay(m.plan) && optDay(m.done) && optDay(m.from) && !badRange(m))
    && [p.tech, p.sales].every(x => !x || people.has(x)))) return 'Danh sách dự án không hợp lệ.';
  if (!db.assignments.every(a => a && str(a.id) && str(a.project) && day(a.date) && Object.hasOwn(KINDS, a.kind)
    && people.has(a.person) && (!a.project || projects.has(a.project)))) return 'Lịch phân công không hợp lệ.';
  if (!db.duties.every(d => d && str(d.id) && day(d.date) && people.has(d.person)
    && Object.hasOwn(PLACES, d.place) && ['S', 'C'].includes(d.shift))) return 'Bảng chấm công không hợp lệ.';
  if (!db.groups.every(g => g && str(g.id) && str(g.name) && ids(g.members))) return 'Danh sách nhóm không hợp lệ.';
  return '';
}
