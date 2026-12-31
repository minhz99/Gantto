// Quy tắc nghiệp vụ. Không đụng tới giao diện hay nơi lưu dữ liệu, nên kiểm thử được bằng máy.
import { BLANK, goersOf, rightsOk, DEFAULTS, isOff, jobName, markAt, markOfJob, markOfStep, markOfWorks, nearOf, newSteps, ownWork, allStages, setStage, settingsError, settingsOf, stageAfter, stepLook, tabOn, usedStage, worksOf } from './settings';
import { isTask, leadsIn, leadsOf, newUnits } from './units';
import type { Assignment, Conflict, Db, Duty, Kind, Mark, Milestone, Project, Settings, Site, Stage, Status, Trip } from './types';

export const STAGE: Record<Stage, string> = {
  sap: 'Sắp làm', lam: 'Đang làm', viet: 'Đang viết báo cáo', duyet: 'Chờ nghiệm thu', tamdung: 'Tạm dừng', xong: 'Hoàn thành',
};
export const STATUS: Record<Status, string> = { auto: 'Tự động theo mốc và lịch', ...STAGE };
/** Các loại mốc phần mềm hiểu được, theo thứ tự công việc. Dự án mới chỉ có sẵn các mốc `base`, còn lại là của dữ liệu đã nhập trước đây.
    `range`: thường kéo dài nhiều ngày. `each`: mỗi sản phẩm bàn giao có riêng một mốc. `optional`: bỏ trống cũng không cản dự án hoàn thành. */
const KNOWN: { kind: string; name: string; base?: boolean; range?: boolean; each?: boolean; optional?: boolean }[] = [
  { kind: 'kehoach', name: 'Gửi kế hoạch', optional: true },
  { kind: 'khaosat', name: 'Khảo sát', base: true, range: true, optional: true },
  { kind: 'solieu', name: 'Nhận đủ số liệu', optional: true },
  { kind: 'mem', name: 'Gửi BC', base: true, each: true },
  { kind: 'gopy', name: 'Khách góp ý', range: true, each: true, optional: true },
  { kind: 'cung', name: 'In BC', base: true, each: true },
  { kind: 'nop', name: 'Nộp hồ sơ', each: true },
  { kind: 'thamdinh', name: 'Thẩm định', range: true, each: true },
  { kind: 'nghiemthu', name: 'Nghiệm thu' },
];
export const kindOf = (m: { key: string }) => m.key.split('@')[0];
const standard = (m: { key: string }) => KNOWN.find(s => s.kind === kindOf(m));
/** Mốc thường kéo dài nhiều ngày: theo Cài đặt, không có trong đó thì theo loại mốc. */
export const isRanged = (m: { key: string }, s: Settings) => s.steps.find(x => x.key === kindOf(m))?.range ?? !!standard(m)?.range;
export const newStep = (s: { kind: string; name: string }, product = ''): Milestone =>
  ({ key: product ? `${s.kind}@${product}` : s.kind, name: s.name, ...(product ? { product } : {}), plan: '', done: '' });
/** Ba mốc có sẵn của mọi dự án, các mốc khác thêm bằng tay. */
export const defaultMilestones = () => KNOWN.filter(s => s.base).map(s => newStep(s));
/** Thêm mốc vào đúng thứ tự công việc trong phạm vi của nó. */
function insertStep(list: Milestone[], m: Milestone): Milestone[] {
  const rank = (x: Milestone) => KNOWN.findIndex(s => s.kind === kindOf(x));
  const at = rank(m) < 0 ? -1 : list.findIndex(x => (x.product ?? '') === (m.product ?? '') && rank(x) > rank(m));
  return at < 0 ? [...list, m] : [...list.slice(0, at), m, ...list.slice(at)];
}

export const blankProject = (): Project => ({
  id: '', code: '', company: '', type: '', status: 'auto', phase: '', tech: '', sales: '', helpers: [], units: [], rights: {}, signed: '', deadline: '',
  milestones: defaultMilestones(), products: [], industry: '', address: '', contact: '', phone: '', auditYear: '', auditBy: '', firstAudit: false,
  copies: 0, note: '', extra: {}, toe: 0, proposed: '', applied: '', shared: false, viewers: [],
  waiting: '', waitingSince: '', data: [],
});
/** Dự án thêm mới thì mọi nhân viên xem được, dự án đặc biệt mới hạn chế. Dữ liệu cũ thiếu quyền xem vẫn coi là hạn chế, xem blankProject. */
export const newProject = (s: Settings, signed: string): Project => ({ ...blankProject(), shared: !s.rules.closed, units: newUnits(s), milestones: newSteps(s), signed });
/** Chuyến đi dài hơn chừng này ngày là do gõ nhầm. */
export const MAX_TRIP_DAYS = 92;
/** Biểu mẫu mở từ trước còn mốc của một sản phẩm mà người khác vừa xoá. `seen` là bản đang hiện trong biểu mẫu. */
export const lostProduct = (saved: Project, seen: Project) => saved.milestones.some(m => m.product && seen.products.some(x => x.id === m.product) && !saved.products.some(x => x.id === m.product));
/** Chỉ giữ `from` khi mốc kéo dài nhiều ngày. */
export const cleanStep = ({ from, ...m }: Milestone): Milestone => (from && from !== m.plan ? { ...m, from } : m);
/** Khoảng thời gian thiếu ngày cuối, hoặc ngày cuối sớm hơn ngày đầu. */
export const badRange = (m: Milestone) => !!m.from && m.from > m.plan;
/** Mốc kéo dài hơn chừng này là do gõ nhầm năm, năm năm. */
export const MAX_STEP_DAYS = 1826;
export const LONG_STEP = 'Mốc dài quá 5 năm. Hãy kiểm tra lại năm.';
/** Vừa đặt khoảng ngày quá dài. Khoảng dài có từ trước mà không đụng tới thì vẫn cho lưu phần khác. */
export const tooLong = (m: Milestone, was?: Milestone) => !!m.from && !!m.plan && diffDays(m.from, m.plan) > MAX_STEP_DAYS && !(was && (was.from ?? '') === m.from && was.plan === m.plan);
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
/** Cộng một thời hạn ghi trong hợp đồng, tính từ ngày hôm sau. Ngày làm việc bỏ những ngày `off`, không nói gì thì là thứ 7 và Chủ nhật. */
export type Unit = 'ngay' | 'lamviec' | 'thang';
export const UNITS: Record<Unit, string> = { ngay: 'ngày', lamviec: 'ngày làm việc', thang: 'tháng' };
export function addSpan(from: string, n: number, unit: Unit, off = (d: string) => weekday(d) % 6 === 0): string {
  if (unit === 'ngay') return addDays(from, n);
  if (unit === 'thang') { // 31/01 cộng 1 tháng là ngày cuối tháng 2
    const [y, m, d] = from.split('-').map(Number), last = new Date(Date.UTC(y, m - 1 + n + 1, 0));
    return new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d, last.getUTCDate()))).toISOString().slice(0, 10);
  }
  let day = from;
  for (let left = n, tries = 0; left > 0 && tries < 40_000; tries++) { day = addDays(day, 1); if (!off(day)) left--; } // cài đặt cho nghỉ quanh năm thì vẫn phải dừng
  return day;
}
export const weekday = (d: string) => new Date(toUTC(d)).getUTCDay(); // 0 = Chủ nhật
export const monday = (d: string) => addDays(d, -((weekday(d) + 6) % 7));
export const today = (n = new Date()) =>
  `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
/** Đọc ngày gõ tay kiểu Việt Nam: 5/1, 5/1/27, 05-01-2027, 050127. Thiếu năm thì lấy năm của `now`. Không đọc được thì trả về null. */
export function parseDate(text: string, now: string): string | null {
  const s = text.trim();
  if (!s) return '';
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const m = iso ? [s, iso[3], iso[2], iso[1]] : /^(\d{1,2})[/.\- ](\d{1,2})(?:[/.\- ](\d{4}|\d{2}))?$/.exec(s) ?? /^(\d{2})(\d{2})(\d{4}|\d{2})?$/.exec(s);
  if (!m) return null;
  const y = !m[3] ? now.slice(0, 4) : m[3].length === 2 ? `20${m[3]}` : m[3];
  const d = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return +y >= 1000 && !Number.isNaN(Date.parse(d)) && addDays(d, 0) === d ? d : null;
}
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

/** Có mốc nghiệm thu thì nghiệm thu mới là xong. Không có thì xong khi hết các mốc bắt buộc. */
const allDone = (p: Project) => {
  const last = p.milestones.filter(m => kindOf(m) === 'nghiemthu');
  if (last.length) return last.every(m => m.done);
  return p.milestones.length > 0 && p.milestones.every(m => m.done || standard(m)?.optional);
};
export const isOpen = (p: Project) => p.status !== 'xong' && !(p.status === 'auto' && allDone(p));
/** Giai đoạn xa nhất mà các mốc đã xong đưa tới, theo Cài đặt. Rỗng là chưa xong mốc nào như vậy, null là dự án không có mốc nào được gán. */
function reached(p: Project, s: Settings): string | null {
  const to = new Map(s.steps.flatMap(x => (x.stage ? [[x.key, stageAfter(s, x)] as const] : []))), order = allStages(s);
  const own = p.milestones.filter(m => to.has(kindOf(m)));
  if (!own.length) return null;
  return own.filter(m => own.every(o => kindOf(o) !== kindOf(m) || o.done)).map(m => to.get(kindOf(m))!).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0] ?? '';
}
/** Đã giao xong, chỉ còn chờ. Công ty gán giai đoạn cho mốc thì theo đó. Không thì là đã in hết báo cáo, chỉ còn các mốc sau đó: mốc thêm tay chưa xong, hoặc nộp, thẩm định, nghiệm thu. */
const delivered = (p: Project, s: Settings) => {
  if (p.status === 'duyet') return true;
  const at = reached(p, s);
  if (at !== null) return at === 'duyet';
  const hard = p.milestones.filter(m => kindOf(m) === 'cung');
  return (hard.length > 0 && hard.every(m => m.done) && p.milestones.some(m => (standard(m) ? ['nop', 'thamdinh', 'nghiemthu'].includes(kindOf(m)) : !m.done)));
};
/** Còn phải làm báo cáo. Mức dự án tối đa mỗi người và thời hạn hợp đồng chỉ tính tới lúc giao bản cứng. */
export const isWorking = (p: Project, s: Settings) => isOpen(p) && !delivered(p, s);
export const openCount = (db: Db, person: string) => { const s = settingsOf(db); return db.projects.filter(p => leadsIn(s, p, 'KT').includes(person) && isWorking(p, s)).length; };

export const productDone = (p: Project, id: string, s: Settings) => {
  const own = p.milestones.filter(m => m.product === id), hard = own.filter(m => kindOf(m) === 'cung');
  return !isWorking(p, s) || (hard.length ? hard.every(m => m.done) : own.length > 0 && own.every(m => m.done || standard(m)?.optional));
};
/** Hạn gần nhất còn phải lo. Có nhiều sản phẩm thì lấy hạn sớm nhất của sản phẩm chưa giao; những sản phẩm đó chưa có hạn riêng thì theo hạn chung; giao hết rồi thì lấy hạn cuối. */
export function dueOf(p: Project, s: Settings): string {
  if (!p.products.length) return p.deadline;
  const left = p.products.filter(x => !productDone(p, x.id, s));
  if (left.length) return left.map(x => x.deadline).filter(Boolean).sort()[0] ?? p.deadline;
  return [...p.products.map(x => x.deadline), p.deadline].filter(Boolean).sort().at(-1) ?? '';
}

/** Các loại hình của dự án, xem Project.type. */
export const partsOf = (type: string) => type.split('+').map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
/** Thêm một sản phẩm bàn giao. Lần đầu thì phần đang có của dự án thành sản phẩm thứ nhất, giữ nguyên các ngày. Mỗi sản phẩm lấy tên một loại hình của dự án, nếu còn. */
export function addProduct(p: Project, id: () => string, own: Settings['steps'] = DEFAULTS.steps): Project {
  let { products, milestones } = p;
  if (!products.length) {
    const first = id();
    products = [{ id: first, name: partsOf(p.type)[0] ?? '', deadline: p.deadline, copies: p.copies }];
    milestones = milestones.map(m => (standard(m)?.each ? { ...m, key: `${m.key}@${first}`, product: first } : m));
  }
  const next = id(), used = new Set(milestones.filter(m => m.product).map(kindOf));
  const steps = KNOWN.filter(s => s.each && (used.size ? used.has(s.kind) : own.some(x => x.key === s.kind))).map(s => {
    const like = milestones.find(m => kindOf(m) === s.kind);
    return { ...newStep({ ...s, name: like?.name ?? own.find(x => x.key === s.kind)?.name ?? s.name }, next), ...(like?.color ? { color: like.color, ...(like.tint ? { tint: like.tint } : {}) } : {}) };
  });
  return { ...p, deadline: p.products.length ? p.deadline : '', copies: 0, products: [...products, { id: next, name: partsOf(p.type).find(x => !products.some(y => y.name.trim() === x)) ?? '', deadline: '', copies: 0 }], milestones: [...milestones, ...steps] };
}
/** Khoá mốc chưa ai dùng, cùng loại với `key`. */
function freeKey(used: Set<string>, key: string): string {
  let out = key;
  for (let i = 2; used.has(out); i++) out = `${key}@${i}`;
  used.add(out);
  return out;
}
/** Sản phẩm phải làm lại hằng năm: thêm bản của năm sau, ngay sau bản này, chưa xong mốc nào. */
export function repeatProduct(p: Project, id: string, next: string): Project {
  const i = p.products.findIndex(x => x.id === id), old = p.products[i];
  if (!old) return p;
  const year = (d: string) => d && addSpan(d, 12, 'thang');
  const name = /20\d\d(?!.*20\d\d)/.test(old.name) ? old.name.replace(/20\d\d(?!.*20\d\d)/, y => String(Number(y) + 1)) : `${old.name} ${(year(old.deadline) || '').slice(0, 4)}`.trim();
  const used = new Set<string>();
  const steps = p.milestones.filter(m => m.product === id).map(m => ({ ...m, key: freeKey(used, `${kindOf(m)}@${next}`), product: next, ...(m.from ? { from: year(m.from) } : {}), plan: year(m.plan), done: '' }));
  return { ...p, products: [...p.products.slice(0, i + 1), { ...old, id: next, name, deadline: year(old.deadline) }, ...p.products.slice(i + 1)], milestones: [...p.milestones, ...steps] };
}

/** Hai lý do chờ có sẵn, xem waitsOf. */
export const WAITING = { khach: 'Chờ khách hàng', coquan: 'Chờ bên khác' };
/** Số ngày đã chờ, null là không chờ ai. Thiếu ngày bắt đầu thì tính là 0. */
export const waited = (p: Project, now: string) => (p.waiting && isOpen(p) ? Math.max(0, p.waitingSince ? diffDays(p.waitingSince, now) : 0) : null);

export const missingData = (p: Project) => p.data.filter(x => x.state === 'thieu').length;

/** Bỏ một sản phẩm. Chỉ còn một thì trở lại dự án một sản phẩm. Mốc chung cùng loại đang giữ khoá thì mốc của sản phẩm lấy khoá khác, vì database không nhận hai mốc trùng khoá. */
export function removeProduct(p: Project, id: string): Project {
  const products = p.products.filter(x => x.id !== id), milestones = p.milestones.filter(m => m.product !== id);
  if (products.length !== 1) return { ...p, products, milestones };
  const used = new Set(milestones.filter(m => !m.product).map(m => m.key));
  const plain = milestones.map(({ product, ...m }) => (product ? { ...m, key: freeKey(used, kindOf(m)) } : m));
  const own = plain.filter((_, i) => milestones[i].product), common = plain.filter((_, i) => !milestones[i].product);
  return { ...p, products: [], deadline: products[0].deadline || p.deadline, copies: products[0].copies, milestones: own.reduce(insertStep, common) };
}

// 'qua' = quá hạn, 'sap' = sắp đến hạn, xem nearOf. Dự án đã xong hoặc tạm dừng thì không báo.
export const deadlineState = (p: Project, now: string, s: Settings): '' | 'qua' | 'sap' => {
  const due = dueOf(p, s);
  if (!due || !isWorking(p, s) || p.status === 'tamdung') return '';
  const left = diffDays(now, due);
  return left < 0 ? 'qua' : left <= nearOf(s) ? 'sap' : '';
};

/** `from` khác rỗng là một khoảng, kết thúc ở `plan`. */
export interface Step { key: string; name: string; product: string; from: string; plan: string; done: string; state: 'done' | 'late' | 'todo'; color?: number; tint?: number }

/** Những ngày một mốc chiếm: đến ngày xong nếu đã xong, không thì đến ngày dự kiến. */
export const extent = (s: { from?: string; plan: string; done: string }) => {
  const to = s.done && (!s.from || s.done >= s.from) ? s.done : s.plan;
  return { from: s.from && s.from <= to ? s.from : to, to };
};
/** Tích "đã xong" thì ngày xong là ngày của mốc, vì thường việc xong rồi mới tích. Mốc chưa tới ngày hoặc chưa có ngày thì là hôm nay. */
export const doneDay = (m: { plan: string }, now: string) => (m.plan && m.plan < now ? m.plan : now);

/** Tên của mốc khi gắn với chuyến đi. Mốc khảo sát luôn là 'khaosat', kể cả khi là mốc riêng của một sản phẩm. */
export const boundKey = (m: { key: string }) => (kindOf(m) === 'khaosat' ? 'khaosat' : m.key);
/** Mốc mà chuyến đi này gắn vào, rỗng là không gắn. */
export const boundTo = (t: Pick<Trip, 'survey' | 'step'>) => t.step || (t.survey ? 'khaosat' : '');
type Days = Pick<Trip, 'from' | 'to'>;
type Dated = Pick<Milestone, 'key' | 'from' | 'plan' | 'done'>;
const undated = (m: Dated) => !m.done && !m.plan;
/** Mốc có ngày mang khoá này. Nhiều sản phẩm cùng có mốc khảo sát thì khoá giống nhau: lấy mốc có ngày gần `at` nhất, `at` chưa có ngày thì là của mốc chưa có ngày. */
function datedStep<M extends Dated>(p: { milestones: M[] }, key: string, at?: Days): M | undefined {
  const same = p.milestones.filter(m => boundKey(m) === key);
  if (same.length > 1 && at && !at.from && same.some(undated)) return;
  const far = (m: M) => { const x = extent(m); return Math.abs(diffDays(x.from, at!.from)) + Math.abs(diffDays(x.to, at!.to)); };
  const dated = same.filter(m => !undated(m));
  return at?.from && dated.length > 1 ? dated.reduce((a, b) => (far(b) < far(a) ? b : a)) : dated[0];
}
/** Khoá của mốc sau khi dự án tách thành nhiều sản phẩm: mốc cũ nay là của sản phẩm đầu tiên. */
const movedKey = (p: { milestones: { key: string }[] }, key: string) => (!key || key.includes('@') || p.milestones.some(m => boundKey(m) === key) ? key : p.milestones.find(m => kindOf(m) === key)?.key ?? key);
/** Mốc mà chuyến đi những ngày `at` lấy ngày, xem datedStep. */
export const stepAt = <M extends Dated>(p: { milestones: M[] }, key: string, at?: Days): M | undefined => datedStep(p, key, at) ?? p.milestones.find(m => boundKey(m) === key && undated(m));
/** Mốc mà chuyến này gắn vào. */
export const stepOf = <M extends Dated>(p: { milestones: M[] }, t: Trip): M | undefined => (boundTo(t) ? stepAt(p, movedKey(p, boundTo(t)), t) : undefined);
/** Các mốc có ngày và được gán loại chấm công trong Cài đặt, nên phải lên lịch. Dự án tạm dừng thì chỉ còn mốc đã xong. */
export const placedSteps = (p: Site | Project, s: Settings) => p.milestones.flatMap(m => {
  const mark = m.done || (m.plan && p.status !== 'tamdung') ? markOfStep(s, m) : undefined;
  return mark ? [{ m, mark }] : [];
});
/** Loại việc theo ngày gần nhất với một ngày chấm loại này, để tính trùng lịch, giai đoạn và chọn màu. */
const kindFor = (mark: Mark): Kind => (mark.base === 'di' ? 'hientruong' : 'baocao');

const SURVEY = 'moc:';
/** Ô suy ra từ mốc của dự án, không phải lịch người dùng đã xếp. */
export const isSurvey = (a: { id: string }) => a.id.startsWith(SURVEY);
/** Các mốc tự thành lịch vì chưa ai xếp: chưa chuyến nào gắn vào. Với khảo sát thì trong những ngày của mốc cũng chưa xếp tay ngày nào và chưa có chuyến khảo sát nào của dự án.
    Lịch, phần đếm ngày bận và chấm công cùng lấy từ đây. `days` và `trips` phải là toàn bộ, không chỉ khung đang xem. */
export function openSteps<P extends Site | Project>(sites: P[], trips: Trip[], days: Assignment[], s: Settings): { p: P; m: P['milestones'][number]; mark: Mark }[] {
  const id = (project: string, step: string, at: Days) => `${project} ${step} ${at.from} ${at.to}`, shown = trips.map(t => tripAt(t, sites));
  const taken = new Set(shown.filter(boundTo).map(t => id(t.project, boundTo(t), t)));
  const surveys = groupBy([...shown.filter(t => t.from && !boundTo(t) && t.works.includes('khaosat')), ...days.flatMap(a => (a.kind === 'khaosat' && !isTrip(a) ? [{ project: a.project, from: a.date, to: a.date }] : []))], x => x.project);
  return sites.flatMap(p => placedSteps(p, s).flatMap(({ m, mark }) => {
    const at = extent(m), key = id(p.id, boundKey(m), at);
    if (taken.has(key) || (boundKey(m) === 'khaosat' && surveys.get(p.id)?.some(x => x.from <= at.to && x.to >= at.from))) return [];
    taken.add(key);
    return [{ p, m, mark }];
  }));
}
/** Các mốc chưa ai xếp, xem openSteps, thành lịch của những vai được chọn cho mốc đó trong Cài đặt. Chỉ để hiện và tính, không lưu. */
export function surveyWork(sites: (Site | Project)[], assigned: Assignment[], trips: Trip[], start: string, end: string, s: Settings): Assignment[] {
  const have = new Set(assigned.filter(a => a.kind === 'khaosat').map(a => `${a.person} ${a.project} khaosat ${a.date}`)), out: Assignment[] = [];
  for (const { p, m, mark } of openSteps(sites, trips, assigned, s)) {
    const step = boundKey(m), survey = step === 'khaosat';
    const { from, to } = extent(m), last = addDays(from, MAX_STEP_DAYS), stop = to < last ? to : last, a = from > start ? from : start, b = stop < end ? stop : end;
    if (a > b) continue;
    for (const date of range(a, b)) for (const person of goersOf(s, p, m)) {
      const key = `${person} ${p.id} ${step} ${date}`;
      if (have.has(key)) continue;
      have.add(key);
      out.push({ id: `${SURVEY}${p.id}:${person}:${date}${survey ? '' : `:${step}`}`, person, date, kind: survey ? 'khaosat' : kindFor(mark), project: p.id, mark: mark.key, step, label: stepLook(s, m).name || jobName(s, 'khaosat') });
    }
  }
  return out;
}

const TRIP = 'chuyen:';
/** Ô suy ra từ chuyến đi, không phải lịch xếp theo ngày. */
export const isTrip = (a: { id: string }) => a.id.startsWith(TRIP);
export const tripId = (a: { id: string }) => a.id.split(':')[2];
export const isPlanned = (a: { id: string }) => a.id.startsWith(`${TRIP}p`);
/** Chuyến gắn với mốc của dự án thì ngày luôn theo mốc, khi mốc đang có ngày và dự án không tạm dừng. */
/** Những ngày của mốc này, không có là mốc đã bỏ hoặc chưa có ngày. */
export const extentOf = (p: Project, key: string, at?: Days) => { const m = datedStep(p, movedKey(p, key), at); return m && extent(m); };
export function tripAt(t: Trip, sites: (Site | Project)[]): Trip {
  const p = boundTo(t) ? sites.find(x => x.id === t.project) : undefined;
  if (!p) return t;
  const key = movedKey(p, boundTo(t)), step = datedStep(p, key, t), at = key === boundTo(t) ? t : { ...t, step: key };
  return step ? { ...at, ...extent(step), month: '' } : at;
}
/** Loại chấm công của những ngày đi: theo mốc nếu gắn với mốc, không thì theo loại việc. */
export const markOfTrip = (s: Settings, t: Trip): Mark => (boundTo(t) ? markOfStep(s, { key: boundTo(t) }) : undefined) ?? markOfWorks(s, t.works);
/** Chuyến đi thành việc của từng người từng ngày. */
export const tripWork = (trips: Trip[], s: Settings): Assignment[] => trips.filter(t => t.from && t.to).flatMap(t => {
  const step = boundTo(t), mark = markOfTrip(s, t), kind = step === 'khaosat' || t.works.includes('khaosat') ? 'khaosat' : kindFor(mark);
  const label = worksOf(s).filter(w => t.works.includes(w.key)).map(w => w.name).join(' + ') || (step && stepLook(s, { key: step }).name) || jobName(s, kind);
  const last = addDays(t.from, MAX_STEP_DAYS); // gõ nhầm năm thì không bung ra hàng trăm nghìn ngày
  return range(t.from, t.to < last ? t.to : last).flatMap(date => t.people.map((c): Assignment => ({ id: `${TRIP}${t.firm ? 'f' : 'p'}:${t.id}:${c.person}:${date}`, person: c.person, date, kind, project: t.project, mark: mark.key, step, label })));
});
/** Việc này phải chấm công loại nào. */
export const markOfWork = (s: Settings, a: Assignment): Mark => (a.mark ? markAt(s, a.mark) : ownWork(s, a) ? markOfWorks(s, [a.work!]) : markOfJob(s, a.kind));
/** Ngày đi công tác. Đi học không tính, dù cũng vắng mặt ở công ty. */
export const onTrip = (s: Settings, a: Assignment) => markOfWork(s, a).base === 'di';
const expanded = new WeakMap<Db, Db>();
/** Lịch gồm cả các chuyến đi, để tính trùng lịch, mức bận, chấm công. Không dùng để ghi. */
export function withTrips(db: Db): Db {
  if (!db.trips.length) return db;
  let out = expanded.get(db);
  if (!out) {
    out = { ...db, trips: [], assignments: [...db.assignments, ...tripWork(db.trips.map(t => tripAt(t, db.projects)), settingsOf(db))] };
    expanded.set(db, out);
  }
  return out;
}
const indexed = new WeakMap<object, Map<string, unknown[]>>();
/** Việc hoặc chuyến đi của một dự án. Danh sách trong Db không bao giờ bị sửa tại chỗ nên gom một lần là dùng được mãi. */
function ofProject<T extends { project: string }>(list: T[], project: string): T[] {
  let by = indexed.get(list);
  if (!by) indexed.set(list, (by = groupBy(list, x => x.project)));
  return (by.get(project) ?? []) as T[];
}
/** Những ngày đã đi thật của các chuyến chính thức. Chuyến đang đi thì chưa tính là xong. */
const tripDays = (db: Db, project: string, now: string) => ofProject(db.trips, project).filter(t => t.firm).map(t => tripAt(t, db.projects)).filter(t => t.from)
  .flatMap(t => tripWork([{ ...t, people: [{ person: '', role: '' }] }], settingsOf(db))).filter((a, _, all) => a.date >= now || all.every(b => b.id.split(':')[2] !== a.id.split(':')[2] || b.date < now));

/** Ngày ký và thời hạn không phải là mốc công việc. */
export const isEdge = (s: { key: string }) => s.key === 'ky' || kindOf(s) === 'han';
/** Các mốc theo thứ tự: ngày ký, mốc giữa chừng, thời hạn. Ngày khảo sát lấy từ lịch nếu chưa nhập. */
export function steps(db: Db, p: Project, now: string): readonly Step[] {
  let days = known.get(db);
  if (!days) known.set(db, (days = new Map()));
  let list = days.get(now);
  if (!list) days.set(now, (list = new WeakMap()));
  let out = list.get(p);
  if (!out) list.set(p, (out = findSteps(db, p, now)));
  return out;
}
/** Một trang hỏi các mốc của cùng dự án nhiều lần, nên giữ lại tới khi dữ liệu đổi. */
const known = new WeakMap<Db, Map<string, WeakMap<Project, readonly Step[]>>>();
function findSteps(db: Db, p: Project, now: string): Step[] {
  const step = (key: string, name: string, plan: string, done: string, from = '', product = ''): Step =>
    ({ key, name, product, from, plan, done, state: done ? 'done' : plan && plan < now ? 'late' : 'todo' });
  const surveys = [...ofProject(db.assignments, p.id), ...tripDays(db, p.id, now)].filter(a => a.kind === 'khaosat').map(a => a.date).sort();
  const label = (name: string, id = '') => (id ? `${name} ${p.products.find(x => x.id === id)?.name ?? ''}`.trim() : name);
  const printed = (id = '') => { const hard = p.milestones.filter(m => kindOf(m) === 'cung' && (!id || m.product === id)); return hard.length > 0 && hard.every(m => m.done); };
  /** Chuyến chính thức gắn với mốc này đã đi xong ngày nào. */
  const went = (m: Milestone) => (m.done || m.key === 'khaosat' ? '' : ofProject(db.trips, p.id).filter(t => t.firm && stepOf(p, t) === m).map(t => tripAt(t, [p]).to).find(d => d && d < now) ?? '');
  const middle = p.milestones.map((m): Step => ({ ...middleStep(m), ...(m.color ? { color: m.color, tint: m.tint } : {}) }));
  function middleStep(m: Milestone): Step {
    const s = step(m.key, label(m.name, m.product), m.plan, m.done || went(m), m.from, m.product);
    // Đã giao bản cứng thì những việc phụ trước đó coi như đã qua, không báo trễ nữa.
    if (m.key !== 'khaosat') return s.state !== 'done' && standard(m)?.optional && printed(m.product) ? { ...s, state: 'done' } : s;
    return step(m.key, m.name, m.plan || surveys.find(d => d >= now) || '', m.done || surveys.findLast(d => d < now) || '', m.from);
  }
  const signed = p.signed && p.signed <= now, set = settingsOf(db);
  return [
    step('ky', 'Ký hợp đồng', p.signed, signed ? p.signed : ''),
    ...middle,
    ...p.products.map(x => step(`han@${x.id}`, label('Hạn', x.id), x.deadline, productDone(p, x.id, set) ? x.deadline : '', '', x.id)),
    ...(p.products.length && !p.deadline ? [] : [step('han', 'Thời hạn hợp đồng', p.deadline, isWorking(p, set) ? '' : p.deadline)]),
  ];
}
/** Mọi ngày có ghi của một dự án: mốc, hạn, và những ngày có người làm. */
export const datesOf = (db: Db, p: Project): string[] => [
  p.deadline, ...p.products.map(x => x.deadline), ...p.milestones.flatMap(m => [m.from ?? '', m.plan, m.done]), ...withTrips(db).assignments.filter(a => a.project === p.id).map(a => a.date)];
/** Mọi mốc và hạn đã trễ hoặc đến trong `days` ngày, không để một mốc trễ che mất hạn khác. Dự án tạm dừng hoặc đã xong thì không có. */
export const dueSteps = (db: Db, p: Project, now: string, days: number) => (!isOpen(p) || p.status === 'tamdung' ? []
  : steps(db, p, now).filter(s => s.key !== 'ky' && s.state !== 'done' && s.plan && diffDays(now, s.plan) <= days).sort((a, b) => a.plan.localeCompare(b.plan)));
/** Số mốc trễ của từng người phụ trách kỹ thuật, chỉ tính mốc là việc của người đó như ở Việc của tôi. */
export function lateCounts(db: Db, now: string): Map<string, number> {
  const s = settingsOf(db), out = new Map<string, number>();
  for (const p of db.projects) for (const x of dueSteps(db, p, now, -1)) for (const id of leadsIn(s, p, 'KT')) if (isTask(s, p, x, id)) out.set(id, (out.get(id) ?? 0) + 1);
  return out;
}
/** Mốc cần làm kế tiếp: chưa xong và có ngày dự kiến sớm nhất. */
export function nextStep(list: readonly Step[]): Step | undefined {
  const left = list.filter(s => s.state !== 'done');
  return left.filter(s => s.plan).sort((a, b) => a.plan.localeCompare(b.plan))[0] ?? left[0];
}

export function stageOf(db: Db, p: Project, now: string): string {
  const s = settingsOf(db);
  return p.status === 'auto' ? usedStage(s, autoStage(db, p, now)) : setStage(s, p);
}
function autoStage(db: Db, p: Project, now: string): string {
  if (!isOpen(p)) return 'xong';
  const set = settingsOf(db), at = reached(p, set);
  if (at) return at;
  if (delivered(p, set)) return 'duyet';
  const list = steps(db, p, now);
  const done = (kind: string) => list.some(s => kindOf(s) === kind && s.state === 'done');
  const visits = [...ofProject(db.assignments, p.id), ...tripDays(db, p.id, now)].filter(a => a.kind === 'hientruong').map(a => a.date);
  const visited = visits.some(d => d < now);
  if (at === '') return visited || list.some(s => !isEdge(s) && s.state === 'done') ? 'lam' : 'sap';
  if (done('mem')) return 'viet';
  // Công ty tự đặt hết các mốc thì xong mốc đầu tiên là đang làm.
  if (!p.milestones.some(standard) && list.some(s => !isEdge(s) && s.state === 'done')) return 'lam';
  if (!done('khaosat') && !visited) return 'sap';
  return visited && !visits.some(d => d >= now) ? 'viet' : 'lam';
}

/** Vắng mặt cả ngày: đi công tác hoặc đi học. */
const isAway = (s: Settings, a: Assignment) => a.kind === 'dihoc' || onTrip(s, a);
// Hai việc cùng người, cùng ngày có vướng nhau không.
const clash = (s: Settings, a: Assignment, b: Assignment) => {
  if (a.kind === 'nghi' || b.kind === 'nghi') return true;
  if (!isAway(s, a) || !isAway(s, b)) return false;
  return a.kind === 'dihoc' || b.kind === 'dihoc' || a.project !== b.project;
};
// Lịch chỉ ghi theo ngày, nên nửa ngày văn phòng nửa ngày công tác vẫn là khớp.
const markClash = (s: Settings, marks: Duty[], a: Assignment) => {
  const base = (d: Duty) => markAt(s, d.place).base;
  if (a.kind === 'nghi') return marks.some(d => base(d) !== 'nghi');
  if (!isAway(s, a)) return false;
  return a.kind === 'dihoc' ? marks.every(d => base(d) === 'nghi') : !marks.some(d => base(d) === 'di');
};

/** Một ngày đã chấm nghỉ. `whole`: mọi buổi đã chấm trong ngày đều là nghỉ. */
interface Rest { name: string; whole: boolean }
const rests = new WeakMap<Db, Map<string, Map<string, Rest>>>();
const NONE: Map<string, Rest> = new Map();
/** Những ngày người này đã chấm nghỉ ở bảng công. Ngày có buổi đi công tác thì vẫn đi được, xem markClash. Nhiều trang hỏi cho từng người nên giữ lại tới khi dữ liệu đổi. */
export function restsOf(db: Db, person: string): Map<string, Rest> {
  let all = rests.get(db);
  if (!all) {
    rests.set(db, (all = new Map()));
    const s = settingsOf(db), marks = new Map<string, Mark[]>();
    if (tabOn(s, 'cham-cong')) for (const d of db.duties) if (d.place !== BLANK) { const k = `${d.date}|${d.person}`, had = marks.get(k); if (had) had.push(markAt(s, d.place)); else marks.set(k, [markAt(s, d.place)]); }
    for (const [k, list] of marks) {
      const off = list.find(m => m.base === 'nghi'), who = k.slice(11);
      if (!off || list.some(m => m.base === 'di')) continue;
      if (!all.has(who)) all.set(who, new Map());
      all.get(who)!.set(k.slice(0, 10), { name: off.name, whole: list.every(m => m.base === 'nghi') });
    }
  }
  return all.get(person) ?? NONE;
}

const clashes = new WeakMap<Db, Conflict[]>();
/** Mọi ngày bị trùng, gồm cả ngày suy ra từ mốc của dự án. Nhiều trang cùng hỏi nên giữ lại tới khi dữ liệu đổi. */
export function conflicts(db: Db): Conflict[] {
  let out = clashes.get(db);
  if (!out) clashes.set(db, (out = findConflicts(db)));
  return out;
}
function findConflicts(db: Db): Conflict[] {
  /** `steps` là ngày theo mốc: mới là dự kiến nên không so với chấm công. */
  interface Slot { person: string; date: string; work: Assignment[]; steps: Assignment[]; duty: Duty[] }
  const by = new Map<string, Slot>(), set = settingsOf(db);
  const slot = (person: string, date: string) => {
    const k = person + '|' + date;
    let s = by.get(k);
    if (!s) by.set(k, (s = { person, date, work: [], steps: [], duty: [] }));
    return s;
  };
  const assigned = withTrips(db).assignments;
  assigned.forEach(a => slot(a.person, a.date).work.push(a));
  surveyWork(db.projects, assigned, db.trips, '1000-01-01', '9000-01-01', set).forEach(a => slot(a.person, a.date).steps.push(a));
  if (tabOn(set, 'cham-cong')) db.duties.forEach(d => { if (d.place !== BLANK) slot(d.person, d.date).duty.push(d); });
  const out: Conflict[] = [];
  for (const s of by.values()) {
    const all = [...s.work, ...s.steps], works = all.filter(a => all.some(b => a !== b && clash(set, a, b))), work = works.length > 0;
    const duty = s.duty.length > 0 && s.work.some(a => markClash(set, s.duty, a));
    const shift = s.duty.some((d, i) => s.duty.slice(i + 1).some(e => e.shift === d.shift));
    if (work || duty || shift) out.push({ person: s.person, date: s.date, reason: work ? 'work' : duty ? 'duty' : 'shift', works });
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
  a.person === b.person && a.date === b.date && a.kind === b.kind && (a.work || '') === (b.work || '') && (a.project || '') === (b.project || '');

// Mức bận của một người từ ngày `start` đến ngày `end`.
// Chỉ so trên các ngày làm việc của công ty; ngày xin nghỉ được trừ khỏi số ngày có thể làm. Việc vào ngày nghỉ đếm riêng.
export function loadIn(db: Db, person: string, start: string, end: string) {
  const mine = withTrips(db).assignments.filter(a => a.person === person && a.date >= start && a.date <= end);
  const off = new Set(mine.filter(a => a.kind === 'nghi').map(a => a.date));
  restsOf(db, person).forEach((r, d) => { if (r.whole) off.add(d); });
  const busy = new Set(mine.filter(a => a.kind !== 'nghi' && a.kind !== 'trong').map(a => a.date));
  const s = settingsOf(db), days = range(start, end), workdays = days.filter(d => !isOff(s, d) && !off.has(d));
  const used = workdays.filter(d => busy.has(d)).length;
  const weekend = days.filter(d => isOff(s, d) && busy.has(d)).length;
  return { used, capacity: workdays.length, free: workdays.length - used, weekend };
}

/** Như private.units_ok() trong database. */
const unitsOk = (v: unknown) => Array.isArray(v) && v.length <= 50 && new Set(v.map(u => u?.key)).size === v.length
  && v.every(u => u && typeof u.key === 'string' && u.key && u.key.length <= 60 && Number.isInteger(u.n) && u.n >= 1 && u.n <= 20 && Array.isArray(u.people) && u.people.every((x: unknown) => typeof x === 'string'));
/** Như private.gear_ok() trong database. */
const gearOk = (v: unknown) => Array.isArray(v) && v.length <= 100 && v.every(g => g && typeof g.name === 'string' && g.name.trim().length >= 1 && g.name.trim().length <= 100
  && Number.isInteger(g.count) && g.count >= 1 && g.count <= 999);

// Kiểm tra bản sao lưu trước khi ghi đè dữ liệu đang có.
export function validate(input: unknown): string {
  // Dữ liệu từ bên ngoài, chưa biết hình dạng nên kiểm tra từng phần.
  const db = input as Db;
  const lists = ['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] as const;
  if (!db || typeof db !== 'object' || lists.some(k => !Array.isArray(db[k]))) return 'Thiếu danh sách dữ liệu.';
  const TEXT = ['id', 'code', 'company', 'type', 'tech', 'sales', 'signed', 'deadline', 'industry', 'address', 'contact', 'phone', 'auditYear', 'auditBy', 'proposed', 'applied', 'note'] as const;
  const str = (v: unknown): v is string => typeof v === 'string';
  const day = (v: unknown) => str(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const optDay = (v: unknown) => v === undefined || v === '' || day(v);
  const ids = (v: unknown) => Array.isArray(v) && v.every(str);
  const people = new Set(db.people.map(p => p && p.id));
  const projects = new Set(db.projects.map(p => p && p.id));
  if (!db.people.every(p => p && str(p.id) && str(p.name) && str(p.short) && typeof p.active === 'boolean' && (p.team === undefined || str(p.team)) && ['KT', 'KD'].includes(p.dept))) return 'Danh sách nhân sự không hợp lệ.';
  if (!db.projects.every(p => p && typeof p.toe === 'number' && TEXT.every(k => str(p[k])) && Object.hasOwn(STATUS, p.status) && str(p.phase) && p.phase.length <= 60
    && optDay(p.signed) && optDay(p.deadline)
    && typeof p.shared === 'boolean' && ids(p.viewers) && ids(p.helpers) && unitsOk(p.units)
    && !!p.rights && typeof p.rights === 'object' && !Array.isArray(p.rights) && Object.entries(p.rights).every(([k, v]) => k && k.length <= 60 && rightsOk(v))
    && typeof p.firstAudit === 'boolean' && Number.isInteger(p.copies) && p.copies >= 0 && /^(\d{4})?$/.test(p.auditYear)
    && !!p.extra && typeof p.extra === 'object' && !Array.isArray(p.extra) && Object.entries(p.extra).every(([k, v]) => k && k.length <= 60 && str(v) && v.length <= 2000)
    && Array.isArray(p.milestones) && new Set(p.milestones.map(m => m?.key)).size === p.milestones.length
    && p.milestones.every(m => m && str(m.key) && str(m.name) && optDay(m.plan) && optDay(m.done) && optDay(m.from) && !badRange(m))
    && Array.isArray(p.products) && new Set(p.products.map(x => x?.id)).size === p.products.length
    && p.products.every(x => x && str(x.id) && x.id && str(x.name) && optDay(x.deadline) && Number.isInteger(x.copies) && x.copies >= 0)
    && str(p.waiting) && p.waiting.length <= 60 && optDay(p.waitingSince)
    && Array.isArray(p.data) && p.data.every(x => x && str(x.name) && ['thieu', 'co', 'khong'].includes(x.state))
    && p.milestones.every(m => m.product === undefined || str(m.product)) // sản phẩm có thể vừa bị người khác xoá, database vẫn nhận nên bản sao lưu cũng phải mở được
    && leadsOf(p).every(x => people.has(x)))) return 'Danh sách dự án không hợp lệ.';
  if (!db.assignments.every(a => a && str(a.id) && str(a.project) && day(a.date) && Object.hasOwn(KINDS, a.kind) && (a.work === undefined || str(a.work))
    && people.has(a.person) && (!a.project || projects.has(a.project)))) return 'Lịch phân công không hợp lệ.';
  if (!db.duties.every(d => d && str(d.id) && day(d.date) && people.has(d.person)
    && str(d.place) && d.place && d.place.length <= 60 && ['S', 'C'].includes(d.shift))) return 'Bảng chấm công không hợp lệ.';
  if (!db.trips.every(t => t && str(t.id) && t.id && str(t.project) && typeof t.survey === 'boolean' && str(t.step) && typeof t.firm === 'boolean' && str(t.title) && t.title.trim() && str(t.place)
    && (t.from === '' && t.to === '' ? /^\d{4}-\d{2}$/.test(t.month) : day(t.from) && day(t.to) && t.from <= t.to && t.month === '')
    && Array.isArray(t.people) && t.people.every(c => c && str(c.person) && str(c.role)) && ids(t.works) && gearOk(t.gear))) return 'Danh sách chuyến đi không hợp lệ.';
  if (db.settings.length > 1 || db.settings.some(settingsError)) return 'Cài đặt không hợp lệ.';
  if (!db.customers.every(c => c && str(c.id) && c.id && str(c.name) && c.name.trim() && str(c.short))) return 'Danh sách khách hàng không hợp lệ.';
  if (!db.groups.every(g => g && str(g.id) && str(g.name) && ids(g.members))) return 'Danh sách nhóm không hợp lệ.';
  return '';
}
