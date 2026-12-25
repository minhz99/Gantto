// Quy tắc nghiệp vụ. Không đụng tới giao diện hay nơi lưu dữ liệu, nên kiểm thử được bằng máy.
import { DEFAULTS, newSteps, settingsError } from './settings';
import type { Assignment, Conflict, Db, Duty, Kind, Milestone, Place, Project, Settings, Site, Stage, Status, Trip } from './types';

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
  id: '', code: '', company: '', type: '', status: 'auto', tech: '', sales: '', helpers: [], signed: '', deadline: '',
  milestones: defaultMilestones(), products: [], industry: '', address: '', contact: '', phone: '', auditYear: '', auditBy: '', firstAudit: false,
  copies: 0, note: '', extra: {}, toe: 0, proposed: '', applied: '', shared: false, viewers: [],
  waiting: '', waitingSince: '', data: [],
});
/** Dự án thêm mới thì mọi nhân viên xem được, dự án đặc biệt mới hạn chế. Dữ liệu cũ thiếu quyền xem vẫn coi là hạn chế, xem blankProject. */
export const newProject = (s: Settings, signed: string): Project => ({ ...blankProject(), shared: true, milestones: newSteps(s), signed });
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
/** Cộng một thời hạn ghi trong hợp đồng, tính từ ngày hôm sau. Ngày làm việc bỏ thứ 7 và Chủ nhật, chưa trừ ngày lễ. */
export type Unit = 'ngay' | 'lamviec' | 'thang';
export const UNITS: Record<Unit, string> = { ngay: 'ngày', lamviec: 'ngày làm việc', thang: 'tháng' };
export function addSpan(from: string, n: number, unit: Unit): string {
  if (unit === 'ngay') return addDays(from, n);
  if (unit === 'thang') { // 31/01 cộng 1 tháng là ngày cuối tháng 2
    const [y, m, d] = from.split('-').map(Number), last = new Date(Date.UTC(y, m - 1 + n + 1, 0));
    return new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d, last.getUTCDate()))).toISOString().slice(0, 10);
  }
  let day = from;
  for (let left = n; left > 0;) { day = addDays(day, 1); if (weekday(day) % 6) left--; }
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
/** Đã in hết báo cáo, chỉ còn các mốc sau đó: mốc thêm tay chưa xong, hoặc nộp, thẩm định, nghiệm thu. */
const delivered = (p: Project) => {
  const hard = p.milestones.filter(m => kindOf(m) === 'cung');
  return p.status === 'duyet' || (hard.length > 0 && hard.every(m => m.done) && p.milestones.some(m => (standard(m) ? ['nop', 'thamdinh', 'nghiemthu'].includes(kindOf(m)) : !m.done)));
};
/** Còn phải làm báo cáo. Mức dự án tối đa mỗi người và thời hạn hợp đồng chỉ tính tới lúc giao bản cứng. */
export const isWorking = (p: Project) => isOpen(p) && !delivered(p);
export const openCount = (db: Db, person: string) => db.projects.filter(p => isWorking(p) && p.tech === person).length;

export const productDone = (p: Project, id: string) => {
  const own = p.milestones.filter(m => m.product === id), hard = own.filter(m => kindOf(m) === 'cung');
  return !isWorking(p) || (hard.length ? hard.every(m => m.done) : own.length > 0 && own.every(m => m.done || standard(m)?.optional));
};
/** Hạn gần nhất còn phải lo. Có nhiều sản phẩm thì lấy hạn sớm nhất của sản phẩm chưa giao; giao hết rồi thì lấy hạn cuối. */
export function dueOf(p: Project): string {
  if (!p.products.length) return p.deadline;
  const all = [...p.products.map(x => x.deadline), p.deadline].filter(Boolean).sort();
  return p.products.filter(x => x.deadline && !productDone(p, x.id)).map(x => x.deadline).sort()[0] ?? all.at(-1) ?? '';
}

/** Thêm một sản phẩm bàn giao. Lần đầu thì phần đang có của dự án thành sản phẩm thứ nhất, giữ nguyên các ngày. */
export function addProduct(p: Project, id: () => string, own: Settings['steps'] = DEFAULTS.steps): Project {
  let { products, milestones } = p;
  if (!products.length) {
    const first = id();
    products = [{ id: first, name: p.type, deadline: p.deadline, copies: p.copies }];
    milestones = milestones.map(m => (standard(m)?.each ? { ...m, key: `${m.key}@${first}`, product: first } : m));
  }
  const next = id(), used = new Set(milestones.filter(m => m.product).map(kindOf));
  const steps = KNOWN.filter(s => s.each && (used.size ? used.has(s.kind) : own.some(x => x.key === s.kind))).map(s => newStep({ ...s, name: milestones.find(m => kindOf(m) === s.kind)?.name ?? own.find(x => x.key === s.kind)?.name ?? s.name }, next));
  return { ...p, deadline: '', copies: 0, products: [...products, { id: next, name: '', deadline: '', copies: 0 }], milestones: [...milestones, ...steps] };
}
/** Sản phẩm phải làm lại hằng năm: thêm bản của năm sau, ngay sau bản này, chưa xong mốc nào. */
export function repeatProduct(p: Project, id: string, next: string): Project {
  const i = p.products.findIndex(x => x.id === id), old = p.products[i];
  if (!old) return p;
  const year = (d: string) => d && addSpan(d, 12, 'thang');
  const name = /20\d\d(?!.*20\d\d)/.test(old.name) ? old.name.replace(/20\d\d(?!.*20\d\d)/, y => String(Number(y) + 1)) : `${old.name} ${(year(old.deadline) || '').slice(0, 4)}`.trim();
  const steps = p.milestones.filter(m => m.product === id).map(m => ({ ...m, key: m.key.includes('@') ? `${kindOf(m)}@${next}` : `${m.key}@${next}`, product: next, ...(m.from ? { from: year(m.from) } : {}), plan: year(m.plan), done: '' }));
  return { ...p, products: [...p.products.slice(0, i + 1), { ...old, id: next, name, deadline: year(old.deadline) }, ...p.products.slice(i + 1)], milestones: [...p.milestones, ...steps] };
}

export const WAITING = { khach: 'Chờ khách hàng', coquan: 'Chờ bên khác' };
/** Số ngày đã chờ, null là không chờ ai. Thiếu ngày bắt đầu thì tính là 0. */
export const waited = (p: Project, now: string) => (p.waiting && isOpen(p) ? Math.max(0, p.waitingSince ? diffDays(p.waitingSince, now) : 0) : null);

export const missingData = (p: Project) => p.data.filter(x => x.state === 'thieu').length;

/** Bỏ một sản phẩm. Chỉ còn một thì trở lại dự án một sản phẩm. */
export function removeProduct(p: Project, id: string): Project {
  const products = p.products.filter(x => x.id !== id), milestones = p.milestones.filter(m => m.product !== id);
  if (products.length !== 1) return { ...p, products, milestones };
  const plain = milestones.map(({ product, ...m }) => (product ? { ...m, key: kindOf(m) } : m));
  const own = plain.filter((_, i) => milestones[i].product), common = plain.filter((_, i) => !milestones[i].product);
  return { ...p, products: [], deadline: products[0].deadline || p.deadline, copies: products[0].copies, milestones: own.reduce(insertStep, common) };
}

// 'qua' = quá hạn, 'sap' = còn tối đa 14 ngày. Dự án đã xong hoặc tạm dừng thì không báo.
export const deadlineState = (p: Project, now: string): '' | 'qua' | 'sap' => {
  const due = dueOf(p);
  if (!due || !isWorking(p) || p.status === 'tamdung') return '';
  const left = diffDays(now, due);
  return left < 0 ? 'qua' : left <= 14 ? 'sap' : '';
};

/** `from` khác rỗng là một khoảng, kết thúc ở `plan`. */
export interface Step { key: string; name: string; product: string; from: string; plan: string; done: string; state: 'done' | 'late' | 'todo' }

/** Những ngày một mốc chiếm: đến ngày xong nếu đã xong, không thì đến ngày dự kiến. */
export const extent = (s: { from?: string; plan: string; done: string }) => {
  const to = s.done && (!s.from || s.done >= s.from) ? s.done : s.plan;
  return { from: s.from && s.from <= to ? s.from : to, to };
};
/** Tích "đã xong" thì ngày xong là ngày của mốc, vì thường việc xong rồi mới tích. Mốc chưa tới ngày hoặc chưa có ngày thì là hôm nay. */
export const doneDay = (m: { plan: string }, now: string) => (m.plan && m.plan < now ? m.plan : now);

const SURVEY = 'moc:';
/** Ô khảo sát suy ra từ mốc của dự án, không phải lịch người dùng đã xếp. */
export const isSurvey = (a: { id: string }) => a.id.startsWith(SURVEY);
/** Mốc khảo sát thành lịch của người phụ trách và người hỗ trợ. Chỉ để hiện, không lưu. Ngày nào đã xếp tay khảo sát cho đúng dự án đó thì thôi. */
export function surveyWork(sites: Site[], assigned: Assignment[], start: string, end: string): Assignment[] {
  const planned = new Set(assigned.filter(a => /^chuyen:.s:/.test(a.id)).map(a => a.project)); // đã có chuyến thay cho mốc
  const have = new Set(assigned.filter(a => a.kind === 'khaosat').map(a => `${a.person} ${a.project} ${a.date}`)), out: Assignment[] = [];
  for (const p of sites) for (const m of planned.has(p.id) ? [] : p.milestones) {
    if (kindOf(m) !== 'khaosat' || !(m.done || (m.plan && p.status !== 'tamdung'))) continue;
    const { from, to } = extent(m), a = from > start ? from : start, b = to < end ? to : end;
    if (a > b) continue;
    for (const date of range(a, b)) for (const person of new Set([p.tech, ...p.helpers])) {
      const key = `${person} ${p.id} ${date}`;
      if (!person || have.has(key)) continue;
      have.add(key);
      out.push({ id: `${SURVEY}${p.id}:${person}:${date}`, person, date, kind: 'khaosat', project: p.id });
    }
  }
  return out;
}

const TRIP = 'chuyen:';
/** Ô suy ra từ chuyến đi, không phải lịch xếp theo ngày. */
export const isTrip = (a: { id: string }) => a.id.startsWith(TRIP);
export const tripId = (a: { id: string }) => a.id.split(':')[2];
export const isPlanned = (a: { id: string }) => a.id.startsWith(`${TRIP}p`);
/** Mốc khảo sát của một dự án, nếu đang có ngày và dự án không tạm dừng. */
export const surveyStep = (p: Site | Project) => p.milestones.find(m => kindOf(m) === 'khaosat' && (m.done || (m.plan && p.status !== 'tamdung')));
/** Chuyến là khảo sát của dự án thì ngày luôn theo mốc của dự án. */
export function tripAt(t: Trip, sites: (Site | Project)[]): Trip {
  const m = t.survey && sites.find(p => p.id === t.project), step = m && surveyStep(m);
  return step ? { ...t, ...extent(step), month: '' } : t;
}
/** Chuyến đi thành việc của từng người từng ngày. Không có loại khảo sát thì tính như đi hiện trường. */
export const tripWork = (trips: Trip[]): Assignment[] => trips.filter(t => t.from && t.to).flatMap(t => {
  const kind = t.survey || t.works.includes('khaosat') ? 'khaosat' : 'hientruong';
  return range(t.from, t.to).flatMap(date => t.people.map((c): Assignment => ({ id: `${TRIP}${t.firm ? 'f' : 'p'}${t.survey ? 's' : ''}:${t.id}:${c.person}:${date}`, person: c.person, date, kind, project: t.project })));
});
const expanded = new WeakMap<Db, Db>();
/** Lịch gồm cả các chuyến đi, để tính trùng lịch, mức bận, chấm công. Không dùng để ghi. */
export function withTrips(db: Db): Db {
  if (!db.trips.length) return db;
  let out = expanded.get(db);
  if (!out) {
    out = { ...db, trips: [], assignments: [...db.assignments, ...tripWork(db.trips.map(t => tripAt(t, db.projects)))] };
    expanded.set(db, out);
  }
  return out;
}
/** Những ngày đã đi thật của các chuyến chính thức. Chuyến đang đi thì chưa tính là xong. */
const tripDays = (db: Db, project: string, now: string) => db.trips.filter(t => t.project === project && t.firm).map(t => tripAt(t, db.projects)).filter(t => t.from)
  .flatMap(t => tripWork([{ ...t, people: [{ person: '', role: '' }] }])).filter((a, _, all) => a.date >= now || all.every(b => b.id.split(':')[2] !== a.id.split(':')[2] || b.date < now));

/** Ngày ký và thời hạn không phải là mốc công việc. */
export const isEdge = (s: { key: string }) => s.key === 'ky' || kindOf(s) === 'han';
/** Các mốc theo thứ tự: ngày ký, mốc giữa chừng, thời hạn. Ngày khảo sát lấy từ lịch nếu chưa nhập. */
export function steps(db: Db, p: Project, now: string): Step[] {
  const step = (key: string, name: string, plan: string, done: string, from = '', product = ''): Step =>
    ({ key, name, product, from, plan, done, state: done ? 'done' : plan && plan < now ? 'late' : 'todo' });
  const surveys = [...db.assignments, ...tripDays(db, p.id, now)].filter(a => a.project === p.id && a.kind === 'khaosat').map(a => a.date).sort();
  const label = (name: string, id = '') => (id ? `${name} ${p.products.find(x => x.id === id)?.name ?? ''}`.trim() : name);
  const printed = (id = '') => { const hard = p.milestones.filter(m => kindOf(m) === 'cung' && (!id || m.product === id)); return hard.length > 0 && hard.every(m => m.done); };
  const middle = p.milestones.map((m): Step => {
    const s = step(m.key, label(m.name, m.product), m.plan, m.done, m.from, m.product);
    // Đã giao bản cứng thì những việc phụ trước đó coi như đã qua, không báo trễ nữa.
    if (m.key !== 'khaosat') return s.state !== 'done' && standard(m)?.optional && printed(m.product) ? { ...s, state: 'done' } : s;
    return step(m.key, m.name, m.plan || surveys.find(d => d >= now) || '', m.done || surveys.findLast(d => d < now) || '', m.from);
  });
  const signed = p.signed && p.signed <= now;
  return [
    step('ky', 'Ký hợp đồng', p.signed, signed ? p.signed : ''),
    ...middle,
    ...p.products.map(x => step(`han@${x.id}`, label('Hạn', x.id), x.deadline, productDone(p, x.id) ? x.deadline : '', '', x.id)),
    ...(p.products.length && !p.deadline ? [] : [step('han', 'Thời hạn hợp đồng', p.deadline, isWorking(p) ? '' : p.deadline)]),
  ];
}
/** Mọi ngày có ghi của một dự án: mốc, hạn, và những ngày có người làm. */
export const datesOf = (db: Db, p: Project): string[] => [
  p.deadline, ...p.products.map(x => x.deadline), ...p.milestones.flatMap(m => [m.from ?? '', m.plan, m.done]), ...withTrips(db).assignments.filter(a => a.project === p.id).map(a => a.date)];
/** Mọi mốc và hạn đã trễ hoặc đến trong `days` ngày, không để một mốc trễ che mất hạn khác. Dự án tạm dừng hoặc đã xong thì không có. */
export const dueSteps = (db: Db, p: Project, now: string, days: number) => (!isOpen(p) || p.status === 'tamdung' ? []
  : steps(db, p, now).filter(s => s.key !== 'ky' && s.state !== 'done' && s.plan && diffDays(now, s.plan) <= days).sort((a, b) => a.plan.localeCompare(b.plan)));
/** Mốc cần làm kế tiếp: chưa xong và có ngày dự kiến sớm nhất. */
export function nextStep(list: Step[]): Step | undefined {
  const left = list.filter(s => s.state !== 'done');
  return left.filter(s => s.plan).sort((a, b) => a.plan.localeCompare(b.plan))[0] ?? left[0];
}

export function stageOf(db: Db, p: Project, now: string): Stage {
  if (p.status !== 'auto') return p.status;
  if (!isOpen(p)) return 'xong';
  if (delivered(p)) return 'duyet';
  const list = steps(db, p, now);
  const done = (kind: string) => list.some(s => kindOf(s) === kind && s.state === 'done');
  const visits = [...db.assignments, ...tripDays(db, p.id, now)].filter(a => a.project === p.id && a.kind === 'hientruong').map(a => a.date);
  const visited = visits.some(d => d < now);
  if (done('mem')) return 'viet';
  if (!done('khaosat') && !visited) return 'sap';
  return visited && !visits.some(d => d >= now) ? 'viet' : 'lam';
}

// Hai việc cùng người, cùng ngày có vướng nhau không.
const clash = (a: Assignment, b: Assignment) => {
  if (a.kind === 'nghi' || b.kind === 'nghi') return true;
  if (!KINDS[a.kind].away || !KINDS[b.kind].away) return false;
  return a.kind === 'dihoc' || b.kind === 'dihoc' || a.project !== b.project;
};
// Lịch chỉ ghi theo ngày, nên nửa ngày văn phòng nửa ngày công tác vẫn là khớp.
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
  withTrips(db).assignments.forEach(a => slot(a.person, a.date).work.push(a));
  db.duties.forEach(d => slot(d.person, d.date).duty.push(d));
  const out: Conflict[] = [];
  for (const s of by.values()) {
    const work = s.work.some((a, i) => s.work.slice(i + 1).some(b => clash(a, b)));
    const duty = s.duty.length > 0 && s.work.some(a => markClash(s.duty, a));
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

// Mức bận của một người từ ngày `start` đến ngày `end`.
// Chỉ so trên thứ 2 đến thứ 6; ngày nghỉ được trừ khỏi số ngày có thể làm. Việc cuối tuần đếm riêng.
export function loadIn(db: Db, person: string, start: string, end: string) {
  const mine = withTrips(db).assignments.filter(a => a.person === person && a.date >= start && a.date <= end);
  const off = new Set(mine.filter(a => a.kind === 'nghi').map(a => a.date));
  const busy = new Set(mine.filter(a => a.kind !== 'nghi' && a.kind !== 'trong').map(a => a.date));
  const days = range(start, end), workdays = days.filter(d => weekday(d) % 6 && !off.has(d));
  const used = workdays.filter(d => busy.has(d)).length;
  const weekend = days.filter(d => weekday(d) % 6 === 0 && busy.has(d)).length;
  return { used, capacity: workdays.length, free: workdays.length - used, weekend };
}

// Kiểm tra bản sao lưu trước khi ghi đè dữ liệu đang có.
export function validate(input: unknown): string {
  // Dữ liệu từ bên ngoài, chưa biết hình dạng nên kiểm tra từng phần.
  const db = input as Db;
  const lists = ['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings'] as const;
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
    && !!p.extra && typeof p.extra === 'object' && !Array.isArray(p.extra) && Object.entries(p.extra).every(([k, v]) => k && k.length <= 60 && str(v) && v.length <= 2000)
    && Array.isArray(p.milestones) && new Set(p.milestones.map(m => m?.key)).size === p.milestones.length
    && p.milestones.every(m => m && str(m.key) && str(m.name) && optDay(m.plan) && optDay(m.done) && optDay(m.from) && !badRange(m))
    && Array.isArray(p.products) && new Set(p.products.map(x => x?.id)).size === p.products.length
    && p.products.every(x => x && str(x.id) && x.id && str(x.name) && optDay(x.deadline) && Number.isInteger(x.copies) && x.copies >= 0)
    && ['', 'khach', 'coquan'].includes(p.waiting) && optDay(p.waitingSince)
    && Array.isArray(p.data) && p.data.every(x => x && str(x.name) && ['thieu', 'co', 'khong'].includes(x.state))
    && p.milestones.every(m => m.product === undefined || p.products.some(x => x.id === m.product))
    && [p.tech, p.sales].every(x => !x || people.has(x)))) return 'Danh sách dự án không hợp lệ.';
  if (!db.assignments.every(a => a && str(a.id) && str(a.project) && day(a.date) && Object.hasOwn(KINDS, a.kind)
    && people.has(a.person) && (!a.project || projects.has(a.project)))) return 'Lịch phân công không hợp lệ.';
  if (!db.duties.every(d => d && str(d.id) && day(d.date) && people.has(d.person)
    && Object.hasOwn(PLACES, d.place) && ['S', 'C'].includes(d.shift))) return 'Bảng chấm công không hợp lệ.';
  if (!db.trips.every(t => t && str(t.id) && t.id && str(t.project) && typeof t.survey === 'boolean' && typeof t.firm === 'boolean' && str(t.title) && t.title.trim() && str(t.place)
    && (t.from === '' && t.to === '' ? /^\d{4}-\d{2}$/.test(t.month) : day(t.from) && day(t.to) && t.from <= t.to && t.month === '')
    && Array.isArray(t.people) && t.people.every(c => c && str(c.person) && str(c.role)) && ids(t.works))) return 'Danh sách chuyến đi không hợp lệ.';
  if (db.settings.length > 1 || db.settings.some(settingsError)) return 'Cài đặt không hợp lệ.';
  if (!db.groups.every(g => g && str(g.id) && str(g.name) && ids(g.members))) return 'Danh sách nhóm không hợp lệ.';
  return '';
}
