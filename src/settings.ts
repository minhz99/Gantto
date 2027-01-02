// Những gì mỗi công ty đặt khác nhau. Chưa đặt gì thì dùng DEFAULTS.
import { addDays, diffDays, KINDS, kindOf, partsOf, STAGE, WAITING, weekday } from './logic';
import { fromLunar, tet, toLunar } from './lunar';
import { baseOf, leadsIn, unitRows } from './units';
import type { Assignment, AutoCase, AutoDuty, Base, Db, Dept, DutyLock, Holiday, Job, Kind, Mark, Milestone, OwnField, OwnTab, Part, Person, Project, ProjectType, Right, Role, Settings, Stage, StaffJob, Status, StepType, Team, Use, Site, Wait, Work } from './types';

const SETTINGS_ID = 'company';
export const DEFAULTS: Settings = {
  id: SETTINGS_ID, tech: 'Kỹ thuật', sales: 'Kinh doanh', max: 0,
  steps: [{ key: 'khaosat', name: 'Khảo sát', range: true }, { key: 'mem', name: 'Gửi BC', range: false }, { key: 'cung', name: 'In BC', range: false }],
  office: 1, trip: 1, satOffice: 0.5, satTrip: 0.5, fields: [], works: [], jobs: [], types: [], rules: {}, copies: false, audit: '',
  marks: [
    { key: 'VP', name: 'Chấm công', short: 'X', base: 'lam', day: 1, sat: 0.5 },
    { key: 'CT', name: 'Công tác', short: 'CT', base: 'di', day: 1, sat: 0.5 },
    { key: 'NP', name: 'Nghỉ', short: 'N', base: 'nghi', day: 0, sat: 0 },
  ],
};

/** Bộ loại việc có sẵn. Hai mục đầu trùng mã với việc cùng tên trong lịch theo ngày. */
const WORKS: Work[] = [{ key: 'khaosat', name: 'Khảo sát', color: 1 }, { key: 'hientruong', name: 'Hiện trường', color: 2 }, { key: 'sukien', name: 'Sự kiện', color: 3 }];
export const COLORS = ['Xanh dương', 'Xanh lá', 'Tím', 'Hồng', 'Xanh ngọc', 'Cam'];
/** Các cột của bảng màu trong palette.css: tên để đọc màn hình, và màu gần nhất trong COLORS. */
const PALETTE: [string, number][] = [['Đỏ', 4], ['Cam', 6], ['Vàng', 6], ['Xanh nõn chuối', 2], ['Xanh lá', 2], ['Xanh ngọc', 5], ['Xanh dương', 1], ['Chàm', 1], ['Tím', 3], ['Hồng', 4], ['Xám', 3]];
export const HUES = PALETTE.length, TONES = 5, TINTS = HUES * TONES;
const near = (n: number) => PALETTE[Math.floor((n - COLORS.length - 1) / TONES)][1];
const isTint = (n: unknown) => Number.isInteger(n) && (n as number) > COLORS.length && (n as number) <= COLORS.length + TINTS;
/** Số màu đang dùng, 0 là xám mặc định. Database và máy bản cũ chỉ nhận 6 màu ở `color`, nên màu khác nằm ở `tint`. Máy cũ đổi `color` thì `tint` hết hiệu lực. */
export const hueOf = (x: { color?: number; tint?: number }) => (x.tint && isTint(x.tint) && near(x.tint) === x.color ? x.tint : x.color ?? 0);
export const paint = (n: number): { color: number; tint?: number } => (n > COLORS.length ? { color: near(n), tint: n } : { color: n, tint: undefined });
export const hueName = (n: number) => (n > COLORS.length ? `${PALETTE[Math.floor((n - COLORS.length - 1) / TONES)][0]} ${(n - COLORS.length - 1) % TONES + 1}` : COLORS[n - 1] ?? 'Xám');
/** Khảo sát, Hiện trường có ở cả chuyến đi và lịch theo ngày nhưng là một việc. Dữ liệu cũ đặt hai nơi khác nhau thì lấy phần của chuyến đi, chỗ nào bên đó chưa sửa thì lấy phần theo ngày. */
const joined = (s: Settings, w: Work): Work => {
  const own = WORKS.find(x => x.key === w.key), job = own && s.jobs.find(j => j.key === w.key);
  if (!job) return w;
  const mark = w.mark ?? job.mark;
  return { ...w, name: w.name === own.name ? job.name : w.name, ...(mark ? { mark } : {}) };
};
const joinedAll = new WeakMap<Settings, Work[]>();
export function worksOf(s: Settings): Work[] {
  let all = joinedAll.get(s);
  if (!all) joinedAll.set(s, (all = (s.works?.length ? s.works : WORKS).map(w => joined(s, w))));
  return all;
}
const forTrip = (w: Work) => w.use !== 'ngay' && w.use !== '';
/** Các việc chọn được cho chuyến đi. */
export const tripWorks = (s: Settings) => worksOf(s).filter(forTrip);
export const BASES: Record<Base, string> = { lam: 'Làm việc', di: 'Đi công tác', nghi: 'Nghỉ' };

/** Mọi loại chấm công, kể cả loại đã ngừng dùng. Công ty dùng từ trước mà chưa sửa gì thì giữ đúng tên và mức công cũ. */
export const marksOf = (s: Settings): Mark[] => (s.marks.length ? s.marks : [
  { key: 'VP', name: 'Văn phòng', short: 'VP', base: 'lam', day: s.office, sat: s.satOffice },
  { key: 'CT', name: 'Công tác', short: 'CT', base: 'di', day: s.trip, sat: s.satTrip },
  { key: 'NP', name: 'Nghỉ phép', short: 'P', base: 'nghi', day: 0, sat: 0 },
]);
export const openMarks = (s: Settings) => marksOf(s).filter(m => !m.off);
const OLD_OFFICE = /^VP[12]$/;
/** Buổi người dùng đã xoá công lúc đang bật tự chấm: để trống hẳn, tự chấm không điền lại. */
export const BLANK = '-';
/** Loại của một buổi đã chấm. VP1, VP2 là hai văn phòng của ca thứ 7 nhập từ trước, chưa đặt thành loại riêng thì tính như văn phòng. */
export function markAt(s: Settings, key: string): Mark {
  const all = marksOf(s), find = (k: string) => all.find(m => m.key === k);
  if (key === BLANK) return { key, name: 'Để trống', short: '–', base: 'lam', day: 0, sat: 0, off: true };
  return find(key) ?? (OLD_OFFICE.test(key) ? find('VP') : undefined) ?? { key, name: 'Loại đã bỏ', short: '?', base: 'lam', day: 0, sat: 0, off: true };
}
/** Loại được gán, đã bỏ hoặc ngừng dùng thì lấy loại đầu tiên cùng nhóm. */
const pickMark = (s: Settings, key: string, base: Base): Mark => {
  const all = openMarks(s);
  return all.find(m => m.key === key && (m.base === 'nghi') === (base === 'nghi')) ?? all.find(m => m.base === base) ?? all.find(m => m.base === 'lam') ?? marksOf(s)[0];
};
/** Loại chấm công của những ngày thuộc mốc, không có là mốc không lên lịch. Khảo sát mặc định là đi công tác. */
export function markOfStep(s: Settings, m: { key: string }): Mark | undefined {
  const kind = kindOf(m), key = s.steps.find(x => x.key === kind)?.mark ?? (kind === 'khaosat' ? 'CT' : '');
  return key ? pickMark(s, key, 'di') : undefined;
}
/** Chuyến có nhiều loại việc thì chỉ cần một việc phải đi công tác là cả ngày tính công tác. */
export function markOfWorks(s: Settings, works: string[]): Mark {
  const list = worksOf(s).filter(w => works.includes(w.key)).map(w => pickMark(s, w.mark ?? 'CT', 'di'));
  return list.find(m => m.base === 'di') ?? list[0] ?? pickMark(s, 'CT', 'di');
}
const JOB_BASE: Record<Kind, Base> = { khaosat: 'di', hientruong: 'di', dichuyen: 'di', nghi: 'nghi', trong: 'lam', baocao: 'lam', dihoc: 'lam' };
const FIRST: Record<Base, string> = { lam: 'VP', di: 'CT', nghi: 'NP' };
function jobOf(s: Settings, key: Kind): Job {
  const job = s.jobs.find(j => j.key === key), work = worksOf(s).find(w => w.key === key);
  return { key, name: work?.name ?? job?.name ?? KINDS[key].label, ...(work?.mark ?? job?.mark ? { mark: work?.mark ?? job?.mark } : {}), ...(job?.off ? { off: true } : {}) };
}
export const jobsOf = (s: Settings): Job[] => (Object.keys(KINDS) as Kind[]).map(key => jobOf(s, key));
export const jobName = (s: Settings, kind: Kind) => jobOf(s, kind).name;
/** Các chữ cái đầu, cho ô lịch chỉ đủ chỗ vài chữ. */
export const initials = (name: string) => name.split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase();
/** Tên ngắn trong ô lịch: việc đã đổi tên thì lấy các chữ cái đầu. */
export const jobShort = (s: Settings, kind: Kind) => { const name = jobName(s, kind); return name === KINDS[kind].label ? KINDS[kind].short : initials(name); };
export const markOfJob = (s: Settings, kind: Kind): Mark => pickMark(s, jobOf(s, kind).mark ?? FIRST[JOB_BASE[kind]], JOB_BASE[kind]);

/** Một loại việc trong Cài đặt: `work` là dùng được cho chuyến đi, `job` là xếp được theo ngày, có cả hai là việc dùng chung. */
interface Task { key: string; name: string; mark: string; work?: Work; job?: Job }
export const USES: Record<Use, string> = { 'ca-hai': 'Cả hai', chuyen: 'Chuyến đi', ngay: 'Theo ngày', '': 'Đã xoá' };
export function tasksOf(s: Settings): Task[] {
  const works = worksOf(s), jobs = jobsOf(s);
  return [
    ...works.map((work): Task => ({ key: work.key, name: work.name, mark: markOfWorks(s, [work.key]).key, work, job: jobs.find(j => j.key === work.key) })),
    ...jobs.filter(j => !works.some(w => w.key === j.key)).map((job): Task => ({ key: job.key, name: job.name, mark: markOfJob(s, job.key).key, job })),
  ];
}
export const useOf = (t: Task): Use => (t.work && !Object.hasOwn(KINDS, t.key) ? t.work.use ?? 'chuyen' : t.work ? (t.job && !t.job.off ? 'ca-hai' : 'chuyen') : t.job && !t.job.off ? 'ngay' : '');
/** Các cách dùng được của một việc. Phải còn ít nhất một loại việc cho chuyến đi. */
export const usesOf = (s: Settings, t: Task): Use[] => (!t.job ? (canDrop(s, t) ? ['ca-hai', 'chuyen', 'ngay'] : ['ca-hai', 'chuyen']) : !WORKS.some(w => w.key === t.key) ? ['ngay'] : canDrop(s, t) ? ['ca-hai', 'chuyen', 'ngay'] : ['ca-hai', 'chuyen']);
export const canDrop = (s: Settings, t: Task) => !t.work || !forTrip(t.work) || tripWorks(s).length > 1;
/** Xoá khỏi danh sách. Việc có sẵn, hoặc việc `used` đang có trong lịch, thì chỉ ẩn đi, để lịch cũ còn đúng tên và thêm lại được. */
export const dropTask = (s: Settings, t: Task, used = false): Partial<Settings> => (t.job || used ? setUse(s, t, '') : { works: worksOf(s).filter(w => w.key !== t.key) });
/** Sửa tên, loại chấm công của một việc, ghi cả hai nơi để máy bản cũ cũng thấy. */
export const setTask = (s: Settings, t: Task, part: { name?: string; mark?: string }): Partial<Settings> => ({
  ...(t.work ? { works: worksOf(s).map(w => (w.key === t.key ? { ...w, ...part } : w)) } : {}),
  ...(t.job ? { jobs: jobsOf(s).map(j => (j.key === t.key ? { ...j, ...part } : j)) } : {}),
});
export function setUse(s: Settings, t: Task, use: Use): Partial<Settings> {
  if (!t.job) return { works: worksOf(s).map(w => (w.key === t.key ? { ...w, use } : w)) };
  const trip = use === 'ca-hai' || use === 'chuyen', off = use !== 'ca-hai' && use !== 'ngay', works = worksOf(s), own = WORKS.find(w => w.key === t.key);
  return {
    jobs: jobsOf(s).map(j => (j.key === t.key ? { ...j, off } : j)),
    ...(trip === !!t.work || !own ? {} : { works: trip ? [...works, { ...own, name: t.name, mark: t.mark }] : works.filter(w => w.key !== t.key) }),
  };
}

/** Một việc xếp được cho từng người từng ngày. `need` là phải chọn dự án. */
interface DayJob { id: string; name: string; kind: Kind; work: string; project: boolean; need: boolean }
export const dayJobs = (s: Settings): DayJob[] => [
  ...jobsOf(s).filter(j => !j.off).map(({ key, name }) => ({ id: key, name, kind: key, work: '', project: !!KINDS[key].project, need: !!KINDS[key].project })),
  ...worksOf(s).filter(w => !Object.hasOwn(KINDS, w.key) && (w.use === 'ca-hai' || w.use === 'ngay'))
    .map((w): DayJob => ({ id: w.key, name: w.name, kind: markOfWorks(s, [w.key]).base === 'di' ? 'hientruong' : 'baocao', work: w.key, project: true, need: false })),
];
export const ownWork = (s: Settings, a: Pick<Assignment, 'work'>) => (a.work ? worksOf(s).find(w => w.key === a.work) : undefined);
/** Tên việc của một ô lịch. */
export const workName = (s: Settings, a: Pick<Assignment, 'kind' | 'work' | 'label'>) => a.label ?? ownWork(s, a)?.name ?? jobName(s, a.kind);
export const workShort = (s: Settings, a: Pick<Assignment, 'kind' | 'work'>) => { const own = ownWork(s, a); return own ? initials(own.name) : jobShort(s, a.kind); };

/** Lớp màu của một ô lịch: việc tự đặt theo màu đã chọn, việc có sẵn theo màu riêng của nó. */
export const lookOf = (s: Settings, a: Pick<Assignment, 'kind' | 'work'>) => { const own = ownWork(s, a); return own ? `own w-${hueOf(own)}` : `k-${a.kind}`; };

// ---------- Quy tắc riêng của công ty (Settings.rules) ----------
const WEEKDAYS = [1, 2, 3, 4, 5];
export const weekOf = (s: Settings) => s.rules.week ?? WEEKDAYS;
const holiday = (key: string, name: string, from: string, to = from): Holiday => ({ key, name, from, to, yearly: true });
/** Ngày lễ khi công ty chưa đặt gì. Tết nghỉ từ 3 ngày trước mùng 1 đến hết mùng 4. */
export const HOLIDAYS: Holiday[] = [
  holiday('tet-duong', 'Tết Dương lịch', '2026-01-01'),
  { ...holiday('tet-am', 'Tết Âm lịch', '2026-02-14', '2026-02-20'), yearly: false, lunar: true },
  { ...holiday('gio-to', 'Giỗ Tổ Hùng Vương', '2026-04-26'), yearly: false, lunar: true },
  holiday('giai-phong', 'Ngày Giải phóng', '2026-04-30'),
  holiday('lao-dong', 'Quốc tế Lao động', '2026-05-01'),
  holiday('quoc-khanh', 'Quốc khánh', '2026-09-02'),
  holiday('van-hoa', 'Ngày Văn hóa Việt Nam', '2026-11-24'),
];
export const holidaysOf = (s: Settings) => s.rules.holidays ?? HOLIDAYS;
type Span = Pick<Holiday, 'from' | 'to'>;
const lunarSpans = new Map<string, Span>();
/** Kỳ nghỉ âm lịch rơi vào năm âm này. Kỳ nghỉ có mùng 1 Tết thì giữ số ngày trước và sau Tết, vì tháng Chạp có năm thiếu. */
function lunarSpan({ from, to }: Span, year: number): Span {
  const id = `${from}|${to}|${year}`, had = lunarSpans.get(id);
  if (had) return had;
  const y = Number(from.slice(0, 4)), eve = [tet(y), tet(y + 1)].find(d => from <= d && d <= to), at = toLunar(from);
  const start = eve ? addDays(tet(year), diffDays(eve, from)) : fromLunar(year, at.month, at.day);
  const span = { from: start, to: addDays(start, diffDays(from, to)) };
  lunarSpans.set(id, span);
  return span;
}
/** Ngày nghỉ của lễ này trong năm, để hiện ở Cài đặt. */
export function holidayIn(h: Holiday, year: number): Span {
  if (h.lunar) {
    // Một năm dương có thể có hai kỳ, như tháng 1 và cuối tháng 12: lấy đúng kỳ đã chọn.
    const all = [year - 1, year].map(y => lunarSpan(h, y)).filter(x => Number(x.from.slice(0, 4)) === year);
    return all.find(x => x.from === h.from) ?? all[0] ?? lunarSpan(h, year);
  }
  if (!h.yearly || h.from > h.to) return h; // đang gõ dở ngày cuối trước ngày đầu: để nguyên cho ô báo sai, đừng hiểu là vắt qua năm mới
  const on = (y: number, md: string) => (md === '02-29' && new Date(Date.UTC(y, 1, 29)).getUTCMonth() !== 1 ? `${y}-02-28` : `${y}-${md}`);
  const a = h.from.slice(5), b = h.to.slice(5);
  return { from: on(year, a), to: on(a <= b ? year : year + 1, b) };
}
/** Ngày của lễ này sau khi đổi một đầu. Lễ lặp lại chỉ hiện ngày của một năm, nên đầu kia lấy theo kỳ nghỉ của đúng năm vừa gõ, kẻo ghép hai năm thành một kỳ nghỉ dài cả năm. Kỳ nghỉ vắt qua năm mới thì bắt đầu từ năm trước. */
export function holidayWith(h: Holiday, { from, to }: Partial<Span>, year: number): Span {
  const near = (d: string) => { const y = Number(d.slice(0, 4)); return [holidayIn(h, y - 1), holidayIn(h, y)]; };
  if (from && to) return { from, to };
  if (from) return { from, to: near(from).find(x => x.to >= from)?.to ?? from };
  if (to) { const [last, same] = near(to); return { from: diffDays(last.from, to) < 60 ? last.from : same.from, to }; }
  return holidayIn(h, year);
}
/** Tên ngày lễ, rỗng là không phải ngày lễ. */
export function holidayOn(s: Settings, d: string): string {
  const md = d.slice(5), year = Number(d.slice(0, 4));
  return holidaysOf(s).find(h => {
    if (h.lunar) return [year - 1, year].some(y => { const x = lunarSpan(h, y); return x.from <= d && d <= x.to; });
    if (!h.yearly) return h.from <= d && d <= h.to;
    const a = h.from.slice(5), b = h.to.slice(5);
    return a <= b ? a <= md && md <= b : md >= a || md <= b; // kỳ nghỉ vắt qua năm mới
  })?.name ?? '';
}
/** Ngày nghỉ hằng tuần hoặc ngày lễ. */
export const isOff = (s: Settings, d: string) => !weekOf(s).includes(weekday(d)) || !!holidayOn(s, d);
/** Bỏ qua ngày này khi phân công cả đoạn. Công ty chưa đặt tuần làm việc thì vẫn xếp cả thứ 7 như trước. */
export const skipped = (s: Settings, d: string) => (s.rules.week ? isOff(s, d) : weekday(d) === 0 || !!holidayOn(s, d));

export const openDuties = (s: Settings) => s.rules.openDuties === true;

export const STAFF_JOBS: Record<StaffJob, string> = { cong: 'Tự chấm công của mình' };
export const staffMay = (s: Settings, job: StaffJob) => !s.rules.deny?.includes(job);
/** Nhân viên sửa được công từ ngày này trở đi, rỗng là không khoá. Phải khớp với private.duty_open trong supabase/migrations. */
export function dutyOpen(s: Settings, now: string): string {
  const k = s.rules.lock;
  if (!k) return '';
  if (k.by === 'ngay') return addDays(now, -k.n);
  const first = `${now.slice(0, 7)}-01`;
  return Number(now.slice(8)) >= k.n ? first : `${addDays(first, -1).slice(0, 7)}-01`;
}
/** Tự chấm theo loại chấm công của việc trên lịch. */
export const BY_WORK = '*';
export const AUTO_CASES: Record<AutoCase, string> = { thuong: 'Ngày thường', di: 'Ngày đi công tác', le: 'Cuối tuần, ngày lễ', dile: 'Công tác vào cuối tuần, ngày lễ' };
export const AUTO_HOW: Record<'plan' | 'open', { name: string; cases: AutoCase[] }> = {
  plan: { name: 'Theo lịch', cases: ['thuong', 'di', 'dile'] },
  open: { name: 'Khi mở máy', cases: ['thuong', 'di', 'le', 'dile'] },
};
/** Cách tự chấm công đang dùng. Công ty không dùng thẻ Chấm công thì cũng không tự chấm. */
export const autoOf = (s: Settings): AutoDuty | undefined => (tabOn(s, 'cham-cong') ? s.rules.auto : undefined);
/** Đổi loại đang gán trong phần tự chấm, `to` rỗng là thôi không chấm. */
export const relinkAuto = (auto: AutoDuty, swap: (key: string) => string): AutoDuty => {
  const each = (m: AutoDuty['plan']) => Object.fromEntries(Object.entries(m ?? {}).map(([k, x]) => [k, x === BY_WORK ? x : swap(x)]).filter(x => x[1]));
  return { from: auto.from, ...(auto.plan ? { plan: each(auto.plan) } : {}), ...(auto.open ? { open: each(auto.open) } : {}) };
};
export const LOCK_MAX: Record<DutyLock['by'], number> = { ngay: 90, thang: 28 };

export const OWN_TABS: Record<OwnTab, string> = { 'cham-cong': 'Chấm công', 'ho-so': 'Hồ sơ' };
export const tabOn = (s: Settings, id: string) => !s.rules.tabsOff?.includes(id as OwnTab);

export const NEAR = 14;
export const nearOf = (s: Settings) => s.rules.near ?? NEAR;
export const RECENT = 7;
export const recentOf = (s: Settings) => s.rules.recent ?? RECENT;
const phasesOf = (s: Settings) => s.rules.phases ?? [];
const isPhase = (s: Settings, k: string) => phasesOf(s).some(x => x.key === k);
export const stageName = (s: Settings, k: string) => (Object.hasOwn(STAGE, k) ? s.rules.stages?.[k as Stage]?.name ?? STAGE[k as Stage] : phasesOf(s).find(x => x.key === k)?.name ?? STAGE.lam);
/** Giai đoạn "Sắp làm", "Đang làm", "Hoàn thành" luôn có, vì phần mềm phải suy ra được. */
export const FIXED: Stage[] = ['sap', 'lam', 'xong'];
/** Mọi giai đoạn theo thứ tự, kể cả đã ngừng dùng. "Sắp làm" luôn đứng đầu, "Hoàn thành" luôn đứng cuối. */
export function allStages(s: Settings): string[] {
  const all = ['lam', 'viet', 'duyet', ...phasesOf(s).map(x => x.key), 'tamdung'], order = s.rules.stageOrder;
  const at = (k: string) => { const i = order!.indexOf(k); return i < 0 ? order!.length : i; };
  return ['sap', ...(order ? all.sort((a, b) => at(a) - at(b)) : all), 'xong'];
}
const stageOn = (s: Settings, k: string) => FIXED.includes(k as Stage) || (Object.hasOwn(STAGE, k) ? !s.rules.stages?.[k as Stage]?.off : phasesOf(s).some(x => x.key === k && !x.off));
/** Các giai đoạn đang dùng, `also` là giai đoạn dự án đang mang dù đã ngừng dùng. */
export const stagesOf = (s: Settings, also = ''): [string, string][] => allStages(s).filter(k => stageOn(s, k) || k === also).map(k => [k, stageName(s, k)]);
/** Giai đoạn suy ra mà công ty không dùng thì lùi về giai đoạn trước. */
export const usedStage = (s: Settings, k: string): string => (stageOn(s, k) ? k : k === 'duyet' ? usedStage(s, 'viet') : 'lam');
/** Các giai đoạn có sẵn gán được cho mốc. "Hoàn thành" thì phần mềm tự biết khi xong hết các mốc. */
export const AFTER: Stage[] = ['lam', 'viet', 'duyet'];
/** Giai đoạn đặt tay của dự án, 'auto' là để phần mềm tự suy ra. */
export const setStage = (s: Settings, p: Pick<Project, 'status' | 'phase'>): string => (p.status === 'lam' && isPhase(s, p.phase) ? p.phase : p.status);
/** Ghi giai đoạn: giai đoạn công ty tự thêm thì với máy bản cũ là đang làm. */
export const asStage = (s: Settings, k: string): Pick<Project, 'status' | 'phase'> => (isPhase(s, k) ? { status: 'lam', phase: k } : { status: k as Status, phase: '' });
/** Giai đoạn sau khi xong mốc này, rỗng là không đổi. */
export const stageAfter = (s: Settings, x: Pick<StepType, 'stage' | 'phase'>): string => (x.phase && x.stage === 'lam' && isPhase(s, x.phase) ? x.phase : x.stage ?? '');
/** Màu của giai đoạn, giai đoạn tự thêm lấy màu đang làm. */
export const stageTone = (k: string): Stage => (Object.hasOwn(STAGE, k) ? k as Stage : 'lam');

export const waitsOf = (s: Settings): Wait[] => s.rules.waits ?? Object.entries(WAITING).map(([key, name]) => ({ key, name }));
export const waitName = (s: Settings, key: string) => waitsOf(s).find(w => w.key === key)?.name ?? WAITING[key as keyof typeof WAITING] ?? 'Đang chờ';

export const teamsOf = (s: Settings): Team[] => s.rules.teams ?? [];
const teamOf = (s: Settings, p: Pick<Person, 'team' | 'dept'>) => teamsOf(s).find(t => t.key === p.team && t.base === p.dept);
/** Mọi bộ phận: hai bộ phận có sẵn nếu chưa xoá, rồi tới các bộ phận công ty thêm. */
export const unitsOf = (s: Settings): { key: string; name: string; base: Dept }[] =>
  [...([{ key: 'KT', name: s.tech, base: 'KT' }, { key: 'KD', name: s.sales, base: 'KD' }] as const).filter(u => !s.rules.gone?.includes(u.key)), ...teamsOf(s)];
export const unitLabel = (s: Settings, key: string) => (key === 'KT' ? s.tech : key === 'KD' ? s.sales : teamsOf(s).find(t => t.key === key)?.name ?? 'Bộ phận đã bỏ');
/** Bộ phận của người này. */
export const unitOf = (s: Settings, p: Pick<Person, 'team' | 'dept'>) => teamOf(s, p)?.key ?? p.dept;
/** Người này thuộc bộ phận đang lọc, rỗng là không lọc. */
export const inUnit = (s: Settings, p: Pick<Person, 'team' | 'dept'>, unit: string) => !unit || unitOf(s, p) === unit;

export const PARTS: Record<Part, string> = { banhang: 'Kinh doanh phụ trách', hotro: 'Người hỗ trợ', sanpham: 'Sản phẩm bàn giao', cho: 'Đang chờ', solieu: 'Số liệu cần xin', lienhe: 'Thông tin liên hệ khách hàng' };
export const hasPart = (s: Settings, k: Part) => !s.rules.hide?.includes(k);

// ---------- Vai trò trong dự án ----------
export const HELPERS = 'helpers';
/** Những việc quản trị cho từng vai trò làm hay không. Phải khớp với private.keep_leads trong supabase/migrations. */
export const RIGHTS: Record<Right, string> = {
  thongtin: 'Thông tin chung', moc: 'Mốc, sản phẩm', xong: 'Đánh dấu xong', han: 'Ngày ký, thời hạn', khach: 'Liên hệ khách hàng', hotro: 'Người hỗ trợ', hoso: 'Nộp hồ sơ',
};
/** Quyền khi công ty chưa đặt gì: người phụ trách làm được mọi việc trừ ngày ký và thời hạn, người hỗ trợ chỉ xem. Phải khớp với private.rights. */
export const usualCan = (key: string): Right[] => (key === HELPERS ? [] : ['thongtin', 'moc', 'xong', 'khach', 'hotro', 'hoso']);
export const rightsOk = (v: unknown) => Array.isArray(v) && new Set(v).size === v.length && v.every(k => Object.hasOwn(RIGHTS, k));
/** Các vai trò khi công ty chưa đặt gì. Người hỗ trợ thường chỉ đi khảo sát cùng, nên dự án đó không tính là của họ. */
export const usualRoles = (s: Settings): Role[] => [
  { key: 'KT', n: 1 }, ...(hasPart(s, 'banhang') ? [{ key: 'KD', n: 1 }] : []), { key: HELPERS, n: 1, quiet: true, ...(hasPart(s, 'hotro') ? {} : { off: true }) },
];
/** Mọi vai trò, kể cả đã ngừng dùng. */
export const allRoles = (s: Settings): Role[] => s.rules.roles ?? usualRoles(s);
/** Vai trò theo `key`. Dự án chọn thẳng một bộ phận thì coi là vai trò phụ trách của bộ phận đó. */
export const roleAt = (s: Settings, key: string): Role => allRoles(s).find(r => r.key === key) ?? { key, n: 1 };
/** Người của bộ phận nào, rỗng là mọi bộ phận. */
export const roleUnit = (s: Settings, key: string) => (key === HELPERS ? '' : roleAt(s, key).unit ?? key);
export const roleName = (s: Settings, key: string) => {
  const own = roleAt(s, key).name, unit = roleUnit(s, key);
  return own || (key === HELPERS ? 'Người hỗ trợ' : unit === 'KT' || unit === 'KD' || teamsOf(s).some(t => t.key === unit) ? `${unitLabel(s, unit)} phụ trách` : 'Người phụ trách');
};
/** Các vai trò phụ trách đang dùng, không kể người hỗ trợ. */
export const leadRoles = (s: Settings) => allRoles(s).filter(r => r.key !== HELPERS && !r.off);
/** Viết giữa câu thì hạ chữ đầu, trừ tên viết tắt như PM. */
export const inText = (name: string) => (/^\p{Lu}(?!\p{Lu})/u.test(name) ? name[0].toLowerCase() + name.slice(1) : name);
/** Tên công ty tự đặt cho người hỗ trợ, hoặc cho vai trò phụ trách đầu tiên của kỹ thuật, kinh doanh. Chưa đặt thì dùng chữ `usual` hợp với chỗ đó. */
export const roleOr = (s: Settings, of: Dept | typeof HELPERS, usual: string) => (of === HELPERS ? roleAt(s, of) : leadRoles(s).find(r => baseOf(s, r.key) === of))?.name || usual;
/** Dự án này có tính là của người này không. Dùng cho Việc của tôi, bộ lọc Của tôi và nhắc việc. */
export const isMine = (s: Settings, p: Project, person: string) => !!person
  && ((p.helpers.includes(person) && !roleAt(s, HELPERS).quiet) || unitRows(s, p).some(u => u.people.includes(person) && !roleAt(s, u.key).quiet));
/** Những vai trò có lịch theo mốc khi công ty chưa đặt gì: mọi người phụ trách trừ kinh doanh, và người hỗ trợ. */
export const usualGoers = (s: Settings) => allRoles(s).filter(r => r.key === HELPERS || baseOf(s, r.key) === 'KT').map(r => r.key);
/** Những người có lịch vào các ngày của mốc này. */
export function goersOf(s: Settings, p: Project | Site, m: { key: string }): string[] {
  const who = s.steps.find(x => x.key === kindOf(m))?.who;
  return [...new Set([...(who ? unitRows(s, p).filter(u => who.includes(u.key)).flatMap(u => u.people) : leadsIn(s, p, 'KT')), ...(!who || who.includes(HELPERS) ? p.helpers : [])])].filter(Boolean);
}

/** Màu có sẵn của các mốc quen thuộc, mốc khác chưa chọn màu thì để xám. */
export const STEP_COLOR: Record<string, number> = { khaosat: 1, mem: 6, cung: 5, nop: 3, thamdinh: 3, nghiemthu: 3 };
export const stepLook = (s: Settings, m: { key: string }) => {
  const kind = kindOf(m), own = s.steps.find(x => x.key === kind);
  return { name: own?.name ?? '', color: own?.color ? hueOf(own) : STEP_COLOR[kind] ?? 0 };
};
type Tinted = Pick<Milestone, 'key' | 'color' | 'tint'>;
/** Màu của một mốc trong dự án: màu riêng, không có thì theo loại mốc. */
export const stepColor = (s: Settings, m: Tinted) => hueOf(m) || stepLook(s, m).color;
/** Chọn đúng màu của loại mốc thì không lưu màu riêng, để sau này đổi trong Cài đặt là đổi theo. */
export function paintStep<T extends Tinted>(s: Settings, { color: _, tint: __, ...m }: T, n: number): Omit<T, 'color' | 'tint'> & Tinted {
  if (!n || n === stepLook(s, m as Tinted).color) return m as Omit<T, 'color' | 'tint'> & Tinted;
  const { color, tint } = paint(n);
  return { ...m, color, ...(tint ? { tint } : {}) } as Omit<T, 'color' | 'tint'> & Tinted;
}

/** Trước khi lưu: loại mới tên VP1, VP2 nhận luôn các ca VP1, VP2 nhập từ Excel, và bốn mức công cũ theo kịp cho máy chưa cập nhật. */
export function settle(s: Settings, before: Settings, places: Set<string>): Settings {
  if (!s.marks.length) return s;
  const had = new Set(marksOf(before).map(m => m.key)), to = new Map<string, string>();
  for (const m of s.marks) {
    const n = /^(?:VP|Văn phòng) ?([12])$/i.exec(m.name)?.[1], key = `VP${n}`;
    if (n && !had.has(m.key) && places.has(key) && !s.marks.some(x => x.key === key) && ![...to.values()].includes(key)) to.set(m.key, key);
  }
  const link = <T extends { mark?: string }>(x: T): T => (x.mark && to.has(x.mark) ? { ...x, mark: to.get(x.mark) } : x);
  const marks = s.marks.map(m => ({ ...m, key: to.get(m.key) ?? m.key })), office = marks.find(m => m.key === 'VP'), trip = marks.find(m => m.key === 'CT');
  const { auto } = s.rules;
  return { ...s, ...(auto && to.size ? { rules: { ...s.rules, auto: relinkAuto(auto, k => to.get(k) ?? k) } } : {}), marks, steps: s.steps.map(link), works: s.works.map(link), jobs: s.jobs.map(link),
    ...(office ? { office: office.day, satOffice: office.sat } : {}), ...(trip ? { trip: trip.day, satTrip: trip.sat } : {}) };
}

/** Tên dán từ Word, Zalo hay lẫn dấu cách đặc biệt, ký tự ẩn và dấu tiếng Việt tách rời. */
export const tidy = (s: string) => s.normalize('NFC').replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
/** So tên không kể chữ hoa, khoảng trắng thừa. */
export const nameKey = (s: string) => tidy(s).toLowerCase();
/** Danh sách loại hình ban đầu, lấy từ loại dự án đã gõ tay, dùng nhiều đứng trước. */
export function typesFrom(projects: Pick<Project, 'type'>[]): ProjectType[] {
  const used = new Map<string, Map<string, number>>();
  for (const name of projects.flatMap(p => partsOf(p.type))) {
    if (name.length > 60) continue;
    const same = used.get(nameKey(name)) ?? new Map<string, number>();
    used.set(nameKey(name), same.set(name, (same.get(name) ?? 0) + 1));
  }
  const first = (a: [string, number], b: [string, number]) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1);
  return [...used.values()].map((m): [string, number] => [[...m].sort(first)[0][0], [...m.values()].reduce((x, y) => x + y)])
    .sort(first).slice(0, 50).map(([name], i) => ({ key: `loai${i + 1}`, name }));
}
/** Các loại hình của một dự án, viết theo tên trong Cài đặt. Tên không có trong đó thì giữ nguyên. */
export const typesOf = (s: Settings, type: string) => partsOf(type).map(x => s.types.find(t => nameKey(t.name) === nameKey(x))?.name ?? x);
/** Ghi lại theo thứ tự trong Cài đặt, tên lạ đứng cuối. */
export const joinTypes = (s: Settings, names: string[]) => {
  const at = (n: string) => { const i = s.types.findIndex(t => t.name === n); return i < 0 ? s.types.length : i; };
  return [...new Set(names)].sort((a, b) => at(a) - at(b)).join(' + ');
};
/** Loại hình đổi tên trong Cài đặt thì các dự án đổi theo. */
export function retype(projects: Project[], before: Settings, after: Settings): Project[] {
  const to = new Map(after.types.flatMap(t => { const old = before.types.find(x => x.key === t.key); return old && old.name !== t.name ? [[nameKey(old.name), t.name]] : []; }));
  if (!to.size) return projects;
  return projects.map(p => {
    const now = partsOf(p.type);
    return now.some(x => to.has(nameKey(x))) ? { ...p, type: now.map(x => to.get(nameKey(x)) ?? x).join(' + ') } : p;
  });
}

export const FIELD_KINDS: Record<OwnField['kind'], string> = { chu: 'Chữ', so: 'Số', ngay: 'Ngày', co: 'Có / Không' };

/** File sao lưu cũ: hai mục có sẵn trước đây thành mục tự đặt. */
export const oldFields = (s: Pick<Settings, 'copies' | 'audit'>): OwnField[] => [
  ...(s.copies ? [{ key: 'copies', name: 'Số quyển báo cáo cần in', kind: 'chu' } as const] : []),
  ...(s.audit?.trim() ? [{ key: 'lantruoc', name: s.audit, kind: 'chu' } as const] : []),
];
export function oldExtra(p: Pick<Project, 'copies' | 'products' | 'firstAudit' | 'auditYear' | 'auditBy'>): Record<string, string> {
  const copies = p.products.length ? p.products.filter(x => x.copies > 0).map(x => `${x.name}: ${x.copies}`).join(', ') : p.copies > 0 ? String(p.copies) : '';
  const last = p.firstAudit ? 'Lần đầu' : [p.auditYear, p.auditBy].filter(Boolean).join(', ');
  return { ...(copies ? { copies: copies.slice(0, 2000) } : {}), ...(last ? { lantruoc: last.slice(0, 2000) } : {}) };
}

/** Cách tính cho file sao lưu có từ trước khi có trang Cài đặt. */
const EARLIER_AUDIT = { copies: true, audit: 'KTNL/KKKNK gần nhất' };
export const EARLIER: Settings = { ...DEFAULTS, marks: [], max: 6, trip: 1.1, satTrip: 1, ...EARLIER_AUDIT, fields: oldFields(EARLIER_AUDIT) };

export const settingsOf = (db: Pick<Db, 'settings'>): Settings => db.settings[0] ?? DEFAULTS;
export const unitName = (s: Settings, p: Pick<Person, 'team' | 'dept'>) => unitLabel(s, unitOf(s, p));
/** Mức tối đa bằng 0 là không giới hạn. */
export const isOver = (s: Settings, n: number) => s.max > 0 && n > s.max;
/** Mốc của dự án mới thuộc các loại hình `types` (theo tên). Mốc kéo dài nhiều ngày có sẵn ô ngày bắt đầu. */
export const newSteps = (s: Settings, types: string[] = []): Milestone[] =>
  s.steps.filter(x => !x.off && (!x.types?.length || s.types.some(t => x.types!.includes(t.key) && types.includes(t.name)))).map(({ key, name, range }) => ({ key, name, ...(range ? { from: '' } : {}), plan: '', done: '' }));

/** Dự án mới đổi loại hình thì đổi theo các mốc riêng của loại hình. Mốc đã có ngày, đã đổi tên hoặc thêm tay thì giữ. */
export function stepsFor(list: Milestone[], s: Settings, types: string[]): Milestone[] {
  const want = newSteps(s, types), own = (key: string) => s.steps.find(x => x.key === key && x.types?.length);
  const kept = list.filter(m => want.some(w => w.key === m.key) || m.from || m.plan || m.done || m.color || own(m.key)?.name !== m.name);
  const added = want.filter(w => own(w.key) && !kept.some(m => m.key === w.key));
  if (!added.length) return kept.length === list.length ? list : kept;
  const at = (m: Milestone) => { const i = s.steps.findIndex(x => x.key === m.key); return i < 0 ? s.steps.length : i; };
  return [...kept, ...added].sort((a, b) => at(a) - at(b));
}

const keysOk = (v: unknown, min = 0) => Array.isArray(v) && v.length >= min && v.length <= 60 && new Set(v).size === v.length && v.every(k => typeof k === 'string' && !!k && k.length <= 60);
const flag = (v: unknown) => v === undefined || typeof v === 'boolean';
function rolesError(s: Settings): string {
  const r = s.rules.roles;
  if (r === undefined) return '';
  if (!Array.isArray(r) || r.length > 50 || !keysOk(r.map(x => x?.key))
    || !r.every(x => (x.name === undefined || (typeof x.name === 'string' && !!x.name.trim() && x.name.length <= 40)) && (x.unit === undefined || (typeof x.unit === 'string' && x.unit.length <= 60))
      && (x.unit !== '' || x.name) && Number.isInteger(x.n) && x.n >= 1 && x.n <= 20 && (x.can === undefined || rightsOk(x.can)) && [x.quiet, x.off].every(flag))) return 'Vai trò cần có tên, số người từ 1 đến 20.';
  if (!leadRoles(s).length) return 'Cần ít nhất một vai trò phụ trách dự án.';
  return r.some(x => !x.off && !x.quiet) ? '' : 'Cần ít nhất một vai trò được nhắc việc.';
}

function rulesError(s: Settings): string {
  const r = s.rules, text = (v: unknown, max: number) => typeof v === 'string' && !!v.trim() && v.length <= max;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return 'Cài đặt không hợp lệ.';
  const list = (v: unknown, max: number) => v === undefined || (Array.isArray(v) && v.length <= max && v.every(x => x && text(x.key, 60) && text(x.name, 60)) && new Set(v.map(x => x.key)).size === v.length);
  const day = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (r.week !== undefined && (!Array.isArray(r.week) || !r.week.length || new Set(r.week).size !== r.week.length || !r.week.every(n => Number.isInteger(n) && n >= 0 && n <= 6))) return 'Cần ít nhất một ngày làm việc trong tuần.';
  if (!list(r.holidays, 200) || r.holidays?.some(h => !day(h.from) || !day(h.to) || h.from > h.to || typeof h.yearly !== 'boolean' || (h.lunar !== undefined && typeof h.lunar !== 'boolean'))) return 'Ngày lễ cần có tên, ngày cuối phải từ ngày đầu trở đi.';
  if (r.stages !== undefined && (typeof r.stages !== 'object' || !r.stages || !Object.entries(r.stages).every(([k, v]) => Object.hasOwn(STAGE, k) && v && (v.name === undefined || text(v.name, 40))))) return 'Tên giai đoạn không hợp lệ.';
  if (!list(r.phases, 20) || r.phases?.some(x => Object.hasOwn(STAGE, x.key) || x.key === 'auto' || x.name.length > 40) || (r.stageOrder !== undefined && !keysOk(r.stageOrder))) return 'Giai đoạn không hợp lệ.';
  if (!list(r.waits, 20)) return 'Lý do chờ không hợp lệ.';
  if (r.openDuties !== undefined && typeof r.openDuties !== 'boolean') return 'Cài đặt không hợp lệ.';
  if (r.near !== undefined && (!Number.isInteger(r.near) || r.near < 1 || r.near > 90)) return 'Số ngày báo trước phải từ 1 đến 90.';
  if (r.recent !== undefined && (!Number.isInteger(r.recent) || r.recent < 1 || r.recent > 365)) return 'Số ngày hiện chuyến đã thực hiện phải từ 1 đến 365.';
  if (!list(r.teams, 50) || r.teams?.some(t => t.base !== 'KT' && t.base !== 'KD')) return 'Bộ phận không hợp lệ.';
  if (r.gone !== undefined && (!Array.isArray(r.gone) || !r.gone.every(k => k === 'KT' || k === 'KD') || !unitsOf(s).length)) return 'Cần ít nhất một bộ phận.';
  if (r.hide !== undefined && (!Array.isArray(r.hide) || !r.hide.every(k => Object.hasOwn(PARTS, k)))) return 'Cài đặt không hợp lệ.';
  const some = (v: unknown, of: object) => v === undefined || (Array.isArray(v) && new Set(v).size === v.length && v.every(k => Object.hasOwn(of, k)));
  if (!some(r.deny, STAFF_JOBS) || !some(r.tabsOff, OWN_TABS) || (r.closed !== undefined && typeof r.closed !== 'boolean')) return 'Cài đặt không hợp lệ.';
  if (r.lock !== undefined && (!r.lock || !Object.hasOwn(LOCK_MAX, r.lock.by) || !Number.isInteger(r.lock.n) || r.lock.n < 1 || r.lock.n > LOCK_MAX[r.lock.by])) return 'Khoá công không hợp lệ.';
  const picks = (how: 'plan' | 'open') => r.auto?.[how] === undefined || (!!r.auto[how] && typeof r.auto[how] === 'object' && Object.entries(r.auto[how]).every(([k, v]) => AUTO_HOW[how].cases.includes(k as AutoCase) && text(v, 60)));
  if (r.auto !== undefined && (!r.auto || !day(r.auto.from) || !picks('plan') || !picks('open'))) return 'Tự động chấm công không hợp lệ.';
  return rolesError(s);
}

export function settingsError(s: Settings): string {
  const text = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
  const amount = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 10;
  if (!s || s.id !== SETTINGS_ID || !text(s.tech, 40) || !s.tech.trim() || !text(s.sales, 40) || !s.sales.trim()) return 'Tên bộ phận không hợp lệ.';
  if (!Number.isInteger(s.max) || s.max < 0 || s.max > 999) return 'Số dự án tối đa không hợp lệ.';
  const rules = rulesError(s);
  if (rules) return rules;
  if (![s.office, s.trip, s.satOffice, s.satTrip].every(amount)) return 'Số công phải từ 0 đến 10.';
  const unique = (list: { key: string }[]) => new Set(list.map(x => x?.key)).size === list.length;
  const link = (v: unknown) => v === undefined || text(v, 60);
  if (!Array.isArray(s.marks) || s.marks.length > 30 || !unique(s.marks) || !s.marks.every(x => x && text(x.key, 60) && x.key && text(x.name, 40) && x.name.trim() && text(x.short, 4) && x.short.trim()
    && Object.hasOwn(BASES, x.base) && amount(x.day) && amount(x.sat) && (x.off === undefined || typeof x.off === 'boolean'))) return 'Loại chấm công không hợp lệ.';
  if (s.marks.length && !(['lam', 'nghi'] as const).every(b => s.marks.some(x => x.base === b && !x.off))) return 'Cần ít nhất một loại làm việc và một loại nghỉ đang dùng.';
  if (!Array.isArray(s.jobs) || !unique(s.jobs) || !s.jobs.every(x => x && Object.hasOwn(KINDS, x.key) && text(x.name, 60) && x.name.trim() && link(x.mark) && (x.off === undefined || typeof x.off === 'boolean'))) return 'Loại việc không hợp lệ.';
  if (!Array.isArray(s.types) || s.types.length > 50 || !unique(s.types) || new Set(s.types.map(x => nameKey(x?.name ?? ''))).size !== s.types.length
    || !s.types.every(x => x && text(x.key, 60) && x.key && text(x.name, 60) && x.name.trim() && !x.name.includes('+') && (x.off === undefined || typeof x.off === 'boolean'))) return 'Loại hình dự án không hợp lệ: mỗi tên chỉ dùng một lần và không có dấu +.';
  if (typeof s.copies !== 'boolean' || !text(s.audit, 60)) return 'Thông tin thêm không hợp lệ.';
  if (!Array.isArray(s.fields) || s.fields.length > 50 || new Set(s.fields.map(x => x?.key)).size !== s.fields.length
    || !s.fields.every(x => x && text(x.key, 60) && x.key && text(x.name, 100) && x.name.trim() && Object.hasOwn(FIELD_KINDS, x.kind) && flag(x.off)
      && (x.options === undefined || (Array.isArray(x.options) && x.options.length <= 100 && x.options.every(o => text(o, 200) && o.trim()))))) return 'Thông tin thêm không hợp lệ.';
  if (!Array.isArray(s.works) || s.works.length > 20 || new Set(s.works.map(x => x?.key)).size !== s.works.length
    || !s.works.every(x => x && text(x.key, 60) && x.key && text(x.name, 60) && x.name.trim() && Number.isInteger(x.color) && x.color >= 1 && x.color <= COLORS.length && (x.tint === undefined || isTint(x.tint)) && link(x.mark) && (x.use === undefined || Object.hasOwn(USES, x.use)))) return 'Loại việc không hợp lệ.';
  if (!Array.isArray(s.steps) || s.steps.length > 30 || new Set(s.steps.map(x => x?.key)).size !== s.steps.length
    || !s.steps.every(x => x && text(x.key, 60) && /^[^@]+$/.test(x.key) && text(x.name, 100) && x.name.trim() && typeof x.range === 'boolean' && link(x.mark) && (x.units === undefined || keysOk(x.units)) && link(x.phase) && flag(x.off) && (x.color === undefined || (Number.isInteger(x.color) && x.color >= 1 && x.color <= COLORS.length)) && (x.tint === undefined || isTint(x.tint))
      && (x.stage === undefined || AFTER.includes(x.stage)) && (x.types === undefined || (Array.isArray(x.types) && x.types.every(link))) && (x.who === undefined || keysOk(x.who, 1)))) return 'Mốc có sẵn không hợp lệ.';
  return '';
}
