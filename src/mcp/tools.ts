// Các công cụ Claude gọi được. Đọc bằng pull(), ghi bằng save() như ứng dụng Gantto, nên lịch sử, phát hiện sửa trùng và phân quyền giữ nguyên.
// Quy tắc nghiệp vụ (giai đoạn, mốc trễ, hạn, chuyến đi) lấy thẳng từ mã của Gantto để Claude thấy đúng như người dùng thấy.
import { mayChange, type Role } from '../access';
import { diff, received, same, type Change, type Received } from '../changes';
import { retitle } from '../customers';
import * as L from '../logic';
import { allStages, asStage, RIGHTS, joinTypes, leadRoles, nameKey, nearOf, newSteps, retype, roleName, roleOr, setStage, settingsOf, stagesOf, stageName, tripWorks, waitName, waitsOf, workName, unitName } from '../settings';
import { isTask, leadsOf, rightsOf, setLead, unitRows } from '../units';
import { bind, blankTrip, freeSteps, placeOf, saveTrip, swapProject, visitsOf, workNames, type Visit } from '../trips';
import type { Used } from '../company';
import type { Db, Milestone, Project, Settings, Trip } from '../types';
import type { Api, Me } from './api';
import { day, list, pickKey, str, ToolError } from './args';
import { company, differ, edit, EDIT_INPUT } from './company';

export interface Context { api: Api; me: Me; now: string; db(): Promise<Db> }
interface Tool {
  /** Quản trị không có phần dự án: 'cung' là quản trị cũng dùng được, 'chi' là chỉ quản trị. Không có là chỉ quản lý dự án và nhân viên. */
  admin?: 'cung' | 'chi';
  name: string; title: string; description: string;
  inputSchema: object;
  annotations: { readOnlyHint: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint: false };
  run(c: Context, args: Record<string, unknown>): Promise<unknown>;
}

const EMPTY: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] };
/** Phần quản trị đọc được qua kết nối MCP: cài đặt, và mục nào đang được dùng. */
export interface Company extends Used { settings: Settings | null }
/** Dữ liệu người này được xem, đúng như Gantto tải về. */
export async function load(api: Api): Promise<Db> {
  const db = received(EMPTY, await api.pull() as Received);
  for (const k of ['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] as const) (db as any)[k] ??= [];
  return { ...db, trips: db.trips.map(t => ({ ...t, gear: t.gear ?? [] })), projects: db.projects.map(p => ({ ...p, units: p.units ?? [], rights: p.rights ?? {}, phase: p.phase ?? '' })) };
}

const STAGES = 'sap: sắp làm, lam: đang làm, viet: đang viết báo cáo, duyet: chờ nghiệm thu, tamdung: tạm dừng, xong: hoàn thành, hoặc khoá hay tên giai đoạn của công ty, xem danh_muc.';
const stageKey = (s: Settings, q: string) => pickKey(allStages(s).map(key => ({ key, name: stageName(s, key) })), q, 'giai đoạn').key;

/** Tìm người theo mã, tên gọi hoặc họ tên. Trùng họ tên thì ưu tiên người đang làm, vẫn còn nhiều người thì phải hỏi lại: chọn nhầm là giao dự án và quyền cho sai người. */
function person(db: Db, q: string): string {
  if (!q) return '';
  const k = nameKey(q), all = db.people, named = all.filter(p => nameKey(p.name) === k), here = named.filter(p => p.active), same = here.length ? here : named, called = all.filter(p => nameKey(p.short) === k);
  const hit = all.find(p => p.id === q) ?? (same.length === 1 ? same[0] : !same.length && called.length === 1 ? called[0] : undefined);
  if (hit) return hit.id;
  const near = same.length ? same : all.filter(p => p.active && (nameKey(p.name).includes(k) || nameKey(p.short) === k));
  if (near.length === 1) return near[0].id;
  throw new ToolError(near.length ? `"${q}" trùng nhiều người: ${near.slice(0, 8).map(p => `${p.name} (${p.id})`).join(', ')}. Hãy chọn một.` : `Không có ai tên "${q}" trong Nhân sự. Gọi danh_muc để xem danh sách.`);
}
/** Tìm dự án theo mã hoặc tên khách hàng. Trùng nhiều dự án thì ưu tiên dự án chưa xong. */
function project(db: Db, q: string): Project {
  if (!q) throw new ToolError('Thiếu dự án.');
  const k = nameKey(q), all = db.projects;
  const exact = all.find(p => p.id === q) ? [all.find(p => p.id === q)!] : all.filter(p => nameKey(p.company) === k);
  const found = exact.length ? exact : all.filter(p => nameKey(p.company).includes(k));
  const open = found.filter(L.isOpen), pick = found.length === 1 ? found : open.length === 1 ? open : [];
  if (pick.length) return pick[0];
  throw new ToolError(found.length ? `"${q}" khớp nhiều dự án: ${found.slice(0, 8).map(p => `${p.company} (${p.id}${p.signed ? `, ký ${p.signed}` : ''})`).join('; ')}. Hãy dùng mã dự án.`
    : `Không thấy dự án "${q}" trong những dự án bạn được xem.`);
}

// ---------- Trình bày ----------

/** Bỏ ô trống cho câu trả lời gọn. */
function tidy<T>(v: T): T {
  if (Array.isArray(v)) return v.map(tidy) as T;
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x)]).filter(([, x]) => x !== undefined && x !== '' && x !== null && !(Array.isArray(x) && !x.length))) as T;
}
const nameOf = (db: Db, id: string) => (id ? db.people.find(p => p.id === id)?.name ?? id : '');
const DUE = { qua: 'quá hạn', sap: 'sắp đến hạn', '': '' };
const STATE = { done: 'xong', late: 'trễ', todo: 'chưa tới' };

function row(db: Db, p: Project, now: string) {
  const s = settingsOf(db), all = L.steps(db, p, now).filter(x => !L.isEdge(x)), next = L.nextStep(all), wait = L.waited(p, now);
  return {
    id: p.id, khach_hang: p.company, loai_hinh: p.type,
    giai_doan: stageName(s, L.stageOf(db, p, now)), giai_doan_dat_tay: p.status !== 'auto' || undefined,
    phu_trach: nameOf(db, p.tech), ban_hang: nameOf(db, p.sales),
    phu_trach_them: p.units.flatMap(u => u.people.map(x => `${nameOf(db, x)} (${roleName(s, u.key)})`)),
    ngay_ky: p.signed, han: L.dueOf(p, s), tinh_trang_han: DUE[L.deadlineState(p, now, s)],
    moc_tiep_theo: next && { ten: next.name, ngay: next.plan, tre: next.state === 'late' || undefined },
    moc_tre: all.filter(x => x.state === 'late').map(x => `${x.name} (${x.plan})`),
    dang_cho: wait === null ? undefined : { ly_do: waitName(s, p.waiting), tu_ngay: p.waitingSince, so_ngay: wait },
  };
}
function trip(db: Db, v: Visit, now: string) {
  const s = settingsOf(db), p = db.projects.find(x => x.id === v.project);
  return {
    id: v.id, tieu_de: v.title, du_an: p ? `${p.company} (${p.id})` : v.project || undefined, noi_den: v.place,
    tu: v.from, den: v.to, thang_du_kien: v.month, chinh_thuc: v.firm, da_di: v.firm && !!v.to && v.to < now,
    nguoi: v.people.map(c => `${nameOf(db, c.person)}${c.role ? ` (${c.role})` : ''}`), viec: workNames(v, s),
    moc: L.boundTo(v) || undefined, thiet_bi: v.gear.map(g => (g.count > 1 ? `${g.name} x${g.count}` : g.name)),
    nguon: v.source === 'step' ? 'theo mốc của dự án' : v.source === 'days' ? 'lịch xếp theo ngày' : undefined,
  };
}
const overlaps = (v: Trip, from: string, to: string) => (v.from ? v.from <= to && v.to >= from : !!v.month && v.month >= from.slice(0, 7) && v.month <= to.slice(0, 7));

// ---------- Ghi ----------

const newId = (prefix: string) => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Người dùng được sửa phần nào của các dự án này. */
const rightsNote = (c: Context, db: Db, changes: Change[]) => changes.filter(x => x.table === 'projects' && x.before).map(x => {
  const p = x.before as unknown as Project, can = rightsOf(settingsOf(db), p, c.me.person);
  return `Ở dự án ${p.company}, bạn sửa được: ${can.map(k => RIGHTS[k]).join('; ') || 'không phần nào'}.`;
}).join(' ');

/** Kiểm tra trước khi gửi, rồi ghi. Database vẫn kiểm lại toàn bộ bằng RLS. */
async function write(c: Context, db: Db, next: Db): Promise<Change[]> {
  const changes = diff(db, next);
  if (!changes.length) throw new ToolError('Không có gì thay đổi.');
  const bad = L.validate({ ...EMPTY, people: db.people, projects: next.projects.filter(p => changes.some(x => x.table === 'projects' && x.id === p.id)), trips: next.trips.filter(t => changes.some(x => x.table === 'trips' && x.id === t.id)) });
  if (bad) throw new ToolError(`Dữ liệu chưa hợp lệ: ${bad}`);
  const current = new Map(changes.map(x => [`${x.table} ${x.id}`, x.before]));
  if (!changes.every(x => mayChange({ role: c.me.role as Role, person: c.me.person }, x, current.get(`${x.table} ${x.id}`) ?? null, settingsOf(db), c.now))) {
    throw new ToolError(c.me.role === 'nhanvien'
      ? `Bạn không được làm việc này. ${rightsNote(c, db, changes)} Tên khách hàng, người phụ trách, quyền của dự án, việc tạo dự án và xếp chuyến công tác là của Quản lý dự án.`
      : 'Tài khoản của bạn không có quyền làm việc này.');
  }
  await c.api.save(changes);
  return changes;
}
/** Những trường đã đổi, dạng "trước → sau". */
function changed(before: object, after: object, names: Record<string, string>) {
  const a = before as Record<string, unknown>, b = after as Record<string, unknown>;
  return Object.entries(names).filter(([k]) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(([k, n]) => `${n}: ${show(a[k])} → ${show(b[k])}`);
}
const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') || '(trống)' : v === '' || v === undefined ? '(trống)' : String(v));

// ---------- Công cụ ----------

const ASK = 'Công cụ này sửa dữ liệu thật của Gantto, ai trong công ty cũng thấy. Trước khi gọi, nói rõ cho người dùng sẽ đổi gì ở dự án nào và chờ họ đồng ý.';
const READ = { readOnlyHint: true, openWorldHint: false } as const;
const obj = (properties: object, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });
const S = (description: string) => ({ type: 'string', description });
const D = (description: string) => ({ type: 'string', description: `${description} Dạng YYYY-MM-DD.`, pattern: '^\\d{4}-\\d{2}-\\d{2}$' });
/** Ngày bỏ được: chuỗi rỗng là xoá ngày đang có. */
const D0 = (description: string) => ({ ...D(description), pattern: '^(\\d{4}-\\d{2}-\\d{2})?$' });
const A = (description: string) => ({ type: 'array', items: { type: 'string' }, description });

export const TOOLS: Tool[] = [
  {
    name: 'tong_quan', title: 'Tổng quan dự án',
    description: 'Tình hình chung các dự án người dùng được xem: số dự án theo giai đoạn, dự án quá hạn, sắp đến hạn, có mốc trễ, đang chờ khách. Gọi đầu tiên khi được hỏi chung chung về tiến độ.',
    inputSchema: obj({}), annotations: READ,
    async run(c) {
      const db = await c.db(), s = settingsOf(db), open = db.projects.filter(L.isOpen), rows = open.map(p => row(db, p, c.now));
      const count = Object.fromEntries(stagesOf(s).map(([k, n]) => [n, db.projects.filter(p => L.stageOf(db, p, c.now) === k).length]));
      const brief = (r: ReturnType<typeof row>) => ({ id: r.id, khach_hang: r.khach_hang, phu_trach: r.phu_trach, han: r.han, moc_tiep_theo: r.moc_tiep_theo, moc_tre: r.moc_tre, dang_cho: r.dang_cho });
      return tidy({
        hom_nay: c.now, ban_la: { ten: c.me.name, vai: c.me.role === 'dieuphoi' ? 'Quản lý dự án (xem và sửa mọi dự án)' : 'Nhân viên (xem dự án được chia sẻ, sửa dự án mình phụ trách)' },
        so_du_an_theo_giai_doan: count, bao_truoc_so_ngay: nearOf(s),
        qua_han: rows.filter(r => r.tinh_trang_han === DUE.qua).map(brief),
        sap_den_han: rows.filter(r => r.tinh_trang_han === DUE.sap).map(brief),
        co_moc_tre: rows.filter(r => r.moc_tre.length && !r.tinh_trang_han).map(brief),
        dang_cho: rows.filter(r => r.dang_cho).map(brief),
      });
    },
  },
  {
    name: 'danh_sach_du_an', title: 'Danh sách dự án',
    description: 'Liệt kê dự án, lọc theo giai đoạn, người, tình trạng hạn hoặc chữ trong tên khách hàng. Mặc định bỏ dự án đã xong. Mỗi dòng có mã dự án để dùng cho các công cụ khác.',
    inputSchema: obj({
      giai_doan: S(STAGES),
      nguoi: S('Người phụ trách, bán hàng hoặc hỗ trợ: họ tên, tên gọi hoặc mã nhân sự.'),
      han: { type: 'string', enum: ['qua', 'sap'], description: 'qua: đã quá hạn, sap: sắp đến hạn.' },
      tim: S('Chữ có trong tên khách hàng hoặc loại hình.'),
      ca_da_xong: { type: 'boolean', description: 'Có lấy cả dự án đã hoàn thành không.' },
      gioi_han: { type: 'integer', minimum: 1, maximum: 200, description: 'Số dòng tối đa, mặc định 50.' },
    }), annotations: READ,
    async run(c, a) {
      const db = await c.db(), s = settingsOf(db), who = person(db, str(a, 'nguoi') ?? ''), q = nameKey(str(a, 'tim') ?? ''), stage = str(a, 'giai_doan') ? stageKey(s, str(a, 'giai_doan')!) : '', due = str(a, 'han');
      const hits = db.projects.filter(p => (a.ca_da_xong === true || stage === 'xong' || L.isOpen(p))
        && (!stage || L.stageOf(db, p, c.now) === stage)
        && (!who || leadsOf(p).includes(who) || p.helpers.includes(who))
        && (!due || L.deadlineState(p, c.now, s) === due)
        && (!q || nameKey(`${p.company} ${p.type}`).includes(q)))
        .sort((x, y) => (L.dueOf(x, s) || '9').localeCompare(L.dueOf(y, s) || '9'));
      const max = Number.isInteger(a.gioi_han) ? (a.gioi_han as number) : 50;
      return tidy({ tong: hits.length, du_an: hits.slice(0, max).map(p => row(db, p, c.now)), con_nua: hits.length > max ? hits.length - max : undefined });
    },
  },
  {
    name: 'chi_tiet_du_an', title: 'Chi tiết dự án',
    description: 'Toàn bộ một dự án: thông tin chung, các mốc (khoá mốc, ngày dự kiến, ngày xong, trễ hay chưa), sản phẩm bàn giao, người hỗ trợ, chuyến công tác, số liệu còn thiếu. Gọi trước khi sửa dự án hay mốc.',
    inputSchema: obj({ du_an: S('Mã dự án hoặc tên khách hàng.') }, ['du_an']), annotations: READ,
    async run(c, a) {
      const db = await c.db(), s = settingsOf(db), p = project(db, str(a, 'du_an') ?? '');
      return tidy({
        ...row(db, p, c.now), trang_thai_dat: p.status === 'auto' ? 'tự động theo mốc' : stageName(s, setStage(s, p)),
        nguoi_ho_tro: p.helpers.map(x => nameOf(db, x)), ai_cung_xem_duoc: p.shared, chi_nhung_nguoi_nay_xem: p.shared ? undefined : p.viewers.map(x => nameOf(db, x)),
        nganh: p.industry, dia_chi: p.address, lien_he: p.contact, dien_thoai: p.phone, ghi_chu: p.note,
        moc: L.steps(db, p, c.now).map(x => ({ khoa: L.isEdge(x) ? undefined : x.key, ten: x.name, bat_dau: x.from, du_kien: x.plan, xong: x.done, tinh_trang: STATE[x.state] })),
        san_pham: p.products.map(x => ({ ten: x.name, han: x.deadline, so_quyen: x.copies || undefined, da_giao: L.productDone(p, x.id, s) })),
        so_lieu_con_thieu: p.data.filter(x => x.state === 'thieu').map(x => x.name),
        thong_tin_them: Object.fromEntries(s.fields.filter(f => p.extra[f.key]).map(f => [f.name, f.kind === 'co' ? (p.extra[f.key] === '1' ? 'có' : 'không') : p.extra[f.key]])),
        chuyen_cong_tac: visitsOf(db).filter(v => v.project === p.id).map(v => trip(db, v, c.now)),
      });
    },
  },
  {
    name: 'viec_cua_toi', title: 'Việc của tôi',
    description: 'Việc của chính người đang dùng: dự án mình phụ trách hoặc hỗ trợ còn đang làm, mốc trễ hoặc sắp tới, chuyến công tác và lịch làm việc trong những ngày tới.',
    inputSchema: obj({ so_ngay: { type: 'integer', minimum: 1, maximum: 90, description: 'Xem trước bao nhiêu ngày, mặc định 14.' } }), annotations: READ,
    async run(c, a) {
      const db = await c.db(), s = settingsOf(db), me = c.me.person, days = Number.isInteger(a.so_ngay) ? (a.so_ngay as number) : 14, end = L.addDays(c.now, days);
      if (!me) return { ghi_chu: 'Tài khoản này chưa gắn với ai trong Nhân sự, nên không có việc riêng. Người quản lý gắn ở trang Tài khoản của Gantto Admin.' };
      const mine = db.projects.filter(p => L.isOpen(p) && (leadsOf(p).includes(me) || p.helpers.includes(me)));
      return tidy({
        hom_nay: c.now, den_ngay: end, ban_la: nameOf(db, me),
        du_an: mine.map(p => ({ ...row(db, p, c.now), vai_tro: unitRows(s, p).filter(u => u.people.includes(me)).map(u => roleName(s, u.key)).join(', ') || roleOr(s, 'helpers', 'hỗ trợ'),
          can_lo: L.dueSteps(db, p, c.now, days).filter(x => isTask(s, p, x, me)).map(x => `${x.name}: ${x.plan}${x.state === 'late' ? ' (trễ)' : ''}`) })),
        chuyen_cong_tac: visitsOf(db).filter(v => v.people.some(x => x.person === me) && overlaps(v, c.now, end)).map(v => trip(db, v, c.now)),
        lich_theo_ngay: db.assignments.filter(x => x.person === me && x.date >= c.now && x.date <= end).sort((x, y) => x.date.localeCompare(y.date))
          .map(x => `${x.date}: ${workName(s, x)}${x.project ? ` - ${db.projects.find(p => p.id === x.project)?.company ?? ''}` : ''}`),
      });
    },
  },
  {
    name: 'lich_cong_tac', title: 'Lịch công tác',
    description: 'Các chuyến công tác trong một khoảng ngày, kể cả chuyến chưa chốt ngày (chỉ có tháng dự kiến) và chuyến suy ra từ mốc của dự án. Lọc được theo người hoặc dự án. Mã chuyến dùng cho luu_chuyen_cong_tac.',
    inputSchema: obj({ tu: D('Từ ngày, mặc định hôm nay.'), den: D('Đến ngày, mặc định 30 ngày sau.'), nguoi: S('Họ tên, tên gọi hoặc mã nhân sự.'), du_an: S('Mã dự án hoặc tên khách hàng.') }), annotations: READ,
    async run(c, a) {
      const db = await c.db(), from = day(a, 'tu') || c.now, to = day(a, 'den') || L.addDays(from, 30), who = person(db, str(a, 'nguoi') ?? ''), p = str(a, 'du_an') ? project(db, str(a, 'du_an')!) : null;
      if (to < from) throw new ToolError('"den" phải sau "tu".');
      const hits = visitsOf(db).filter(v => overlaps(v, from, to) && (!who || v.people.some(x => x.person === who)) && (!p || v.project === p.id))
        .sort((x, y) => (x.from || `${x.month}-99`).localeCompare(y.from || `${y.month}-99`));
      return tidy({ tu: from, den: to, so_chuyen: hits.length, chuyen: hits.map(v => trip(db, v, c.now)) });
    },
  },
  {
    name: 'danh_muc', title: 'Danh mục của công ty',
    description: 'Nhân sự, loại hình dự án, loại mốc (mẫu chặng của dự án mới), tên giai đoạn, loại việc của chuyến đi và lý do chờ mà công ty đã đặt. Gọi khi cần đúng tên hoặc khoá trước khi tạo hay sửa.',
    inputSchema: obj({}), annotations: READ,
    async run(c) {
      const db = await c.db(), s = settingsOf(db);
      return tidy({
        nhan_su: db.people.filter(p => p.active).map(p => ({ ma: p.id, ten: p.name, ten_goi: p.short, bo_phan: unitName(s, p) })),
        da_nghi: db.people.filter(p => !p.active).map(p => p.name),
        vai_trong_du_an: { phu_trach: leadRoles(s).map(r => roleName(s, r.key)), nguoi_ho_tro: roleName(s, 'helpers') },
        loai_hinh: s.types.filter(t => !t.off).map(t => t.name),
        loai_moc: s.steps.filter(x => !x.off).map(x => ({ khoa: x.key, ten: x.name, keo_dai: x.range || undefined, chi_cho_loai_hinh: x.types?.map(k => s.types.find(t => t.key === k)?.name ?? k) })),
        giai_doan: Object.fromEntries(stagesOf(s)), viec_chuyen_di: tripWorks(s).map(w => ({ khoa: w.key, ten: w.name })),
        ly_do_cho: waitsOf(s).filter(w => !w.off).map(w => ({ khoa: w.key, ten: w.name })),
      });
    },
  },
  {
    name: 'cai_dat', title: 'Cài đặt công ty',
    description: 'Mọi cài đặt đang áp dụng của công ty: bộ phận, thẻ đang dùng, ngày làm việc, ngày lễ, vai trò và quyền dự án, loại hình, thông tin thêm, loại mốc, giai đoạn, loại việc, loại chấm công, quyền chấm công, tự chấm công. Gọi khi được hỏi công ty đang đặt thế nào. Quản trị gọi trước khi dùng sua_cai_dat, để lấy đúng khoá của từng mục.', admin: 'cung',
    inputSchema: obj({ phan: { type: 'string', enum: ['chung', 'du_an', 'moc', 'lich', 'cham_cong'], description: 'Chỉ lấy một phần. Bỏ trống là lấy tất cả.' } }), annotations: READ,
    async run(c, a) {
      const all = company(settingsOf(c.me.role === 'admin' ? of(await c.api.company()) : await c.db()), c.now), part = str(a, 'phan');
      if (part && !Object.hasOwn(all, part)) throw new ToolError(`Không có phần "${part}". Có: ${Object.keys(all).join(', ')}.`);
      return tidy(part ? { [part]: all[part as keyof typeof all] } : all);
    },
  },
  {
    name: 'sua_cai_dat', title: 'Sửa cài đặt công ty', admin: 'chi',
    description: 'Thêm, sửa, xoá mọi mục trong Cài đặt công ty. Chỉ tài khoản Quản trị dùng được. Chỉ gửi những mục cần đổi, khoá lấy từ cai_dat. Cài đặt áp dụng ngay cho cả công ty, gồm cả quyền của nhân viên và cách tính công. Trước khi lưu, gọi với chi_xem_truoc là true, đọc cho người dùng đúng những gì sẽ đổi và chờ họ đồng ý.',
    inputSchema: obj(EDIT_INPUT),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    async run(c, { chi_xem_truoc: preview, ...a }) {
      if (preview !== undefined && typeof preview !== 'boolean') throw new ToolError('"chi_xem_truoc" phải là true hoặc false.');
      const now = await c.api.company(), s = settingsOf(of(now)), next = edit(s, a, now, c.now, newId), changes = differ(s, next, c.now);
      if (next === s || !changes.length) throw new ToolError('Không có gì thay đổi.');
      const moved = retype(now.projects as Project[], s, next).filter((p, i) => p !== now.projects[i]).map(p => ({ id: p.id, before: now.projects.find(x => x.id === p.id)!.type, after: p.type }));
      if (!preview) await c.api.saveCompany(now.settings, next, moved);
      return tidy({ da_luu: !preview, [preview ? 'se_doi' : 'da_doi']: changes, so_du_an_doi_ten_loai_hinh: moved.length || undefined });
    },
  },
  {
    name: 'tao_du_an', title: 'Tạo dự án mới',
    description: `Thêm một dự án. Các mốc lấy theo mẫu của công ty cho loại hình đã chọn, như khi bấm Thêm dự án trong Gantto. Chỉ Quản lý dự án làm được. ${ASK}`,
    inputSchema: obj({
      khach_hang: S('Tên gọi của khách hàng.'), loai_hinh: A('Tên loại hình, xem danh_muc.'),
      phu_trach: S('Người phụ trách kỹ thuật.'), ban_hang: S('Người phụ trách bán hàng.'), nguoi_ho_tro: A('Người hỗ trợ.'),
      ngay_ky: D('Ngày ký, mặc định hôm nay.'), han: D('Thời hạn hợp đồng.'),
      nganh: S('Ngành nghề.'), dia_chi: S('Địa chỉ.'), ghi_chu: S('Ghi chú.'),
    }, ['khach_hang']),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    async run(c, a) {
      const db = await c.db(), s = settingsOf(db), company = str(a, 'khach_hang') ?? '';
      if (!company) throw new ToolError('Thiếu tên khách hàng.');
      const types = (list(a, 'loai_hinh') ?? []).map(t => pickKey(s.types.map(x => ({ ...x, key: x.name })), t, 'loại hình').name);
      const tech = person(db, str(a, 'phu_trach') ?? ''), sales = person(db, str(a, 'ban_hang') ?? '');
      if (tech && tech === sales) throw new ToolError('Một người chỉ giữ một vai trò phụ trách trong dự án.');
      const p: Project = {
        ...L.newProject(s, day(a, 'ngay_ky') || c.now), id: newId('p'), company, type: joinTypes(s, types), milestones: newSteps(s, types).map(L.cleanStep),
        tech, sales, helpers: (list(a, 'nguoi_ho_tro') ?? []).map(x => person(db, x)).filter(x => x !== tech && x !== sales),
        deadline: day(a, 'han') ?? '', industry: str(a, 'nganh') ?? '', address: str(a, 'dia_chi') ?? '', note: str(a, 'ghi_chu') ?? '',
      };
      if (p.deadline && p.deadline < p.signed) throw new ToolError('Thời hạn không được trước ngày ký.');
      const twin = db.projects.filter(x => L.isOpen(x) && nameKey(x.company) === nameKey(company));
      await write(c, db, { ...db, projects: [...db.projects, p] });
      return tidy({ da_tao: true, ...row({ ...db, projects: [...db.projects, p] }, p, c.now), moc: p.milestones.map(m => m.name),
        luu_y: twin.length ? `Khách hàng này đã có ${twin.length} dự án đang làm: ${twin.map(x => x.id).join(', ')}.` : undefined });
    },
  },
  {
    name: 'cap_nhat_du_an', title: 'Sửa thông tin dự án',
    description: `Sửa thông tin chung của một dự án: giai đoạn, hạn, người phụ trách, ghi chú, đang chờ ai... Chỉ gửi những trường cần đổi. Nhân viên chỉ sửa được dự án mình phụ trách và không đổi được tên khách hàng, người phụ trách, ngày ký, hạn. Sửa mốc thì dùng cap_nhat_moc. ${ASK}`,
    inputSchema: obj({
      du_an: S('Mã dự án hoặc tên khách hàng.'),
      giai_doan: S(`auto: để Gantto tự suy ra từ mốc và lịch. ${STAGES}`),
      khach_hang: S('Tên gọi mới của khách hàng.'), loai_hinh: A('Loại hình mới, thay cho loại hình cũ.'),
      phu_trach: S('Người phụ trách kỹ thuật, chuỗi rỗng là bỏ trống.'), ban_hang: S('Người phụ trách bán hàng, chuỗi rỗng là bỏ trống.'),
      nguoi_ho_tro: A('Danh sách người hỗ trợ mới, thay cho danh sách cũ.'),
      ngay_ky: D0('Ngày ký, chuỗi rỗng là bỏ ngày.'), han: D0('Thời hạn hợp đồng, chuỗi rỗng là bỏ hạn.'),
      dang_cho: S('Khoá hoặc tên lý do chờ (xem danh_muc), chuỗi rỗng là hết chờ.'), cho_tu_ngay: D('Chờ từ ngày nào, mặc định hôm nay.'),
      ghi_chu: S('Ghi chú mới, thay cho ghi chú cũ.'), them_ghi_chu: S('Thêm một dòng vào cuối ghi chú.'),
      nganh: S('Ngành nghề.'), dia_chi: S('Địa chỉ.'), lien_he: S('Người liên hệ.'), dien_thoai: S('Số điện thoại liên hệ.'),
    }, ['du_an']),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    async run(c, a) {
      const db = await c.db(), s = settingsOf(db), p = project(db, str(a, 'du_an') ?? ''), n: Project = { ...p };
      if (str(a, 'giai_doan') !== undefined) Object.assign(n, asStage(s, str(a, 'giai_doan') === 'auto' ? 'auto' : stageKey(s, str(a, 'giai_doan')!)));
      if (str(a, 'khach_hang') !== undefined) { if (!str(a, 'khach_hang')) throw new ToolError('Tên khách hàng không được trống.'); n.company = str(a, 'khach_hang')!; }
      const types = list(a, 'loai_hinh');
      if (types) { const names = types.map(t => pickKey(s.types.map(x => ({ ...x, key: x.name })), t, 'loại hình').name); n.type = joinTypes(s, names); }
      if (str(a, 'phu_trach') !== undefined) Object.assign(n, setLead(n, 'tech', person(db, str(a, 'phu_trach')!)));
      if (str(a, 'ban_hang') !== undefined) Object.assign(n, setLead(n, 'sales', person(db, str(a, 'ban_hang')!)));
      const helpers = list(a, 'nguoi_ho_tro');
      if (helpers || !same(leadsOf(n), leadsOf(p))) n.helpers = (helpers ? helpers.map(x => person(db, x)) : n.helpers).filter(x => !leadsOf(n).includes(x));
      if (a.ngay_ky !== undefined) n.signed = day(a, 'ngay_ky') ?? '';
      if (a.han !== undefined) {
        if (p.products.length) throw new ToolError('Dự án có nhiều sản phẩm bàn giao, mỗi sản phẩm có thời hạn riêng. Hãy sửa thời hạn của sản phẩm trong Gantto.');
        n.deadline = day(a, 'han') ?? '';
      }
      if (n.signed && n.deadline && n.deadline < n.signed) throw new ToolError('Thời hạn không được trước ngày ký.');
      if (n.signed !== p.signed && n.products.some(x => x.deadline && x.deadline < n.signed)) throw new ToolError('Ngày ký không được sau thời hạn của sản phẩm.');
      if (str(a, 'dang_cho') !== undefined) {
        const w = str(a, 'dang_cho')!;
        n.waiting = w ? pickKey(waitsOf(s), w, 'lý do chờ').key : '';
        n.waitingSince = n.waiting ? day(a, 'cho_tu_ngay') || (p.waiting ? p.waitingSince : '') || c.now : '';
      } else if (a.cho_tu_ngay !== undefined && p.waiting) n.waitingSince = day(a, 'cho_tu_ngay') || c.now;
      if (str(a, 'ghi_chu') !== undefined) n.note = str(a, 'ghi_chu')!;
      if (str(a, 'them_ghi_chu')) n.note = [n.note.trimEnd(), str(a, 'them_ghi_chu')].filter(Boolean).join('\n');
      for (const [k, f] of [['nganh', 'industry'], ['dia_chi', 'address'], ['lien_he', 'contact'], ['dien_thoai', 'phone']] as const) if (str(a, k) !== undefined) n[f] = str(a, k)!;
      const next = { ...db, projects: db.projects.map(x => (x.id === p.id ? n : x)), trips: n.company !== p.company ? retitle(db.trips, new Set([p.id]), () => p.company, n.company) : db.trips };
      await write(c, db, next);
      return tidy({ da_luu: true, id: p.id, da_doi: changed(p, n, { status: 'Giai đoạn đặt', phase: 'Giai đoạn riêng', company: 'Khách hàng', type: 'Loại hình', tech: 'Phụ trách', sales: 'Bán hàng', helpers: 'Hỗ trợ', signed: 'Ngày ký', deadline: 'Thời hạn', waiting: 'Đang chờ', waitingSince: 'Chờ từ', note: 'Ghi chú', industry: 'Ngành', address: 'Địa chỉ', contact: 'Liên hệ', phone: 'Điện thoại' }),
        bay_gio: row(next, n, c.now) });
    },
  },
  {
    name: 'cap_nhat_moc', title: 'Cập nhật mốc của dự án',
    description: `Đặt ngày dự kiến, ngày bắt đầu, hoặc đánh dấu xong (hay bỏ đánh dấu) một mốc của dự án. Mốc chưa có trong dự án mà là loại mốc của công ty thì được thêm vào. Người phụ trách dự án và Quản lý dự án làm được. ${ASK}`,
    inputSchema: obj({
      du_an: S('Mã dự án hoặc tên khách hàng.'), moc: S('Khoá hoặc tên mốc, xem chi_tiet_du_an.'),
      ngay_du_kien: D0('Ngày dự kiến (ngày cuối nếu mốc kéo dài), chuỗi rỗng là bỏ ngày.'), bat_dau: D0('Ngày bắt đầu, chỉ cho mốc kéo dài nhiều ngày, chuỗi rỗng là bỏ.'),
      da_xong: { type: 'boolean', description: 'true là đánh dấu xong, false là bỏ đánh dấu xong.' }, ngay_xong: D('Ngày xong, mặc định là ngày dự kiến nếu đã qua, không thì hôm nay.'),
    }, ['du_an', 'moc']),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    async run(c, a) {
      const db = await c.db(), s = settingsOf(db), p = project(db, str(a, 'du_an') ?? ''), q = str(a, 'moc') ?? '';
      const label = (m: Milestone) => nameKey([m.name, p.products.find(x => x.id === m.product)?.name].filter(Boolean).join(' '));
      let m = p.milestones.find(x => x.key === q) ?? p.milestones.find(x => nameKey(x.name) === nameKey(q) && p.milestones.filter(y => nameKey(y.name) === nameKey(q)).length === 1) ?? p.milestones.find(x => label(x) === nameKey(q));
      let added = false;
      if (!m) {
        const t = s.steps.find(x => x.key === q || nameKey(x.name) === nameKey(q));
        if (!t || p.products.length || p.milestones.some(x => L.kindOf(x) === t.key)) throw new ToolError(`Dự án không có mốc "${q}". Các mốc: ${p.milestones.map(x => `${x.name}${x.product ? ` (${p.products.find(y => y.id === x.product)?.name ?? ''})` : ''} [${x.key}]`).join(', ')}.`);
        m = { key: t.key, name: t.name, plan: '', done: '' };
        added = true;
      }
      const n: Milestone = { ...m };
      if (a.ngay_du_kien !== undefined) n.plan = day(a, 'ngay_du_kien') ?? '';
      if (a.bat_dau !== undefined) n.from = day(a, 'bat_dau') ?? '';
      if (a.da_xong === true) n.done = day(a, 'ngay_xong') || m.done || L.doneDay(n, c.now);
      else if (a.da_xong === false) n.done = '';
      else if (a.ngay_xong !== undefined) n.done = day(a, 'ngay_xong') ?? '';
      if (L.badRange({ ...n, plan: n.plan })) throw new ToolError('Ngày bắt đầu phải trước ngày dự kiến.');
      if (L.tooLong(n, m)) throw new ToolError(L.LONG_STEP);
      if (n.done && n.done > c.now) throw new ToolError('Ngày xong không được sau hôm nay.');
      const fixed = L.cleanStep(n), np: Project = { ...p, milestones: added ? [...p.milestones, fixed] : p.milestones.map(x => (x.key === m!.key ? fixed : x)) };
      const next = swapProject(db, p.id, () => np, c.me.role === 'dieuphoi');
      await write(c, db, next);
      return tidy({ da_luu: true, id: p.id, khach_hang: p.company, moc: n.name, them_moi: added || undefined,
        da_doi: changed(m, n, { from: 'Bắt đầu', plan: 'Dự kiến', done: 'Xong' }), giai_doan_bay_gio: stageName(s, L.stageOf(next, np, c.now)) });
    },
  },
  {
    name: 'luu_chuyen_cong_tac', title: 'Thêm hoặc sửa chuyến công tác',
    description: `Thêm chuyến công tác mới, hoặc sửa chuyến có sẵn (truyền "chuyen" là mã lấy từ lich_cong_tac). Có ngày thì dùng tu/den, chưa chốt ngày thì dùng thang. Chuyến gắn với mốc của dự án thì ngày của mốc đổi theo. Chỉ Quản lý dự án làm được. ${ASK}`,
    inputSchema: obj({
      chuyen: S('Mã chuyến cần sửa. Bỏ trống là thêm chuyến mới.'),
      tieu_de: S('Tiêu đề, mặc định là tên khách hàng của dự án.'), du_an: S('Mã dự án hoặc tên khách hàng. Chuỗi rỗng là sự kiện không thuộc dự án nào.'),
      noi_den: S('Nơi đến.'), tu: D('Ngày đi.'), den: D('Ngày về, mặc định bằng ngày đi.'),
      thang: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$', description: 'Tháng dự kiến YYYY-MM, khi chưa chốt ngày.' },
      chinh_thuc: { type: 'boolean', description: 'true là kế hoạch chính thức, false là dự kiến.' },
      nguoi: { type: 'array', description: 'Những người đi, thay cho danh sách cũ.', items: { type: 'object', properties: { nguoi: S('Họ tên, tên gọi hoặc mã nhân sự.'), vai_tro: S('Vai trò trong chuyến, không bắt buộc.') }, required: ['nguoi'], additionalProperties: false } },
      viec: A('Loại việc của chuyến, khoá hoặc tên, xem danh_muc.'),
      moc: S('Khoá mốc của dự án mà chuyến này thực hiện, ví dụ khaosat. Chuỗi rỗng là không gắn.'),
      thiet_bi: { type: 'array', description: 'Thiết bị mang theo, thay cho danh sách cũ.', items: { type: 'object', properties: { ten: S('Tên thiết bị.'), so_luong: { type: 'integer', minimum: 1, maximum: 999 } }, required: ['ten'], additionalProperties: false } },
    }),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    async run(c, a) {
      const db = await c.db(), s = settingsOf(db), all = visitsOf(db), id = str(a, 'chuyen');
      const old = id ? all.find(v => v.id === id) ?? null : null;
      if (id && !old) throw new ToolError(`Không thấy chuyến "${id}". Gọi lich_cong_tac để lấy mã chuyến.`);
      const v: Visit = old ? { ...old } : blankTrip('');
      if (a.du_an !== undefined) {
        const p = str(a, 'du_an') ? project(db, str(a, 'du_an')!) : null;
        if ((p?.id ?? '') !== v.project) Object.assign(v, { project: p?.id ?? '', survey: false, step: '' });
        if (p && !old) { v.title = p.company; v.place = placeOf(p.address); }
      }
      if (str(a, 'tieu_de') !== undefined) v.title = str(a, 'tieu_de')!;
      if (str(a, 'noi_den') !== undefined) v.place = str(a, 'noi_den')!;
      const from = day(a, 'tu'), to = day(a, 'den'), month = str(a, 'thang');
      if (from || to) { v.from = from || v.from || to!; v.to = to || (from && (!v.to || v.to < from) ? from : v.to); v.month = ''; }
      else if (month) { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ToolError('"thang" phải dạng YYYY-MM.'); Object.assign(v, { from: '', to: '', month }); }
      if (!v.from && !v.month) throw new ToolError('Cần ngày đi (tu) hoặc tháng dự kiến (thang).');
      if (v.from > v.to) throw new ToolError('Ngày về phải sau ngày đi.');
      if ((from || to) && L.diffDays(v.from, v.to) > L.MAX_TRIP_DAYS) throw new ToolError(`Chuyến dài quá ${L.MAX_TRIP_DAYS} ngày. Hãy kiểm tra lại năm.`);
      if (typeof a.chinh_thuc === 'boolean') v.firm = a.chinh_thuc;
      if (Array.isArray(a.nguoi)) v.people = (a.nguoi as { nguoi?: unknown; vai_tro?: unknown }[]).map(x => ({ person: person(db, String(x?.nguoi ?? '')), role: typeof x?.vai_tro === 'string' ? x.vai_tro.trim() : '' }))
        .filter((x, i, l) => x.person && l.findIndex(y => y.person === x.person) === i);
      const works = list(a, 'viec');
      if (works) v.works = works.map(w => pickKey(tripWorks(s), w, 'loại việc').key);
      if (str(a, 'moc') !== undefined) {
        const key = str(a, 'moc')!;
        if (key && !freeSteps(db, v.project, v.id).some(x => x.key === key)) throw new ToolError(`Mốc "${key}" không gắn được: dự án không có mốc này, mốc không cần lên lịch, hoặc đã có chuyến khác nhận.`);
        Object.assign(v, bind(key));
      }
      if (Array.isArray(a.thiet_bi)) v.gear = (a.thiet_bi as { ten?: unknown; so_luong?: unknown }[]).map(g => ({ name: String(g?.ten ?? ''), count: Number(g?.so_luong ?? 1) }));
      if (!v.title.trim()) throw new ToolError('Thiếu tiêu đề chuyến.');
      if (!v.people.length) throw new ToolError('Chuyến chưa có ai đi.');
      const next = saveTrip(db, old, v, () => newId('c'));
      const changes = await write(c, db, next);
      const saved = changes.find(x => x.table === 'trips' && x.after)?.id ?? v.id, now = visitsOf(next).find(x => x.id === saved);
      return tidy({ da_luu: true, chuyen: now ? trip(next, now, c.now) : undefined, cung_doi_moc_du_an: changes.some(x => x.table === 'projects') || undefined });
    },
  },
];

const of = (x: Company): Db => ({ ...EMPTY, settings: x.settings ? [x.settings] : [] });

export async function callTool(c: Context, name: string, args: Record<string, unknown>) {
  const tool = TOOLS.find(t => t.name === name);
  if (!tool) throw new ToolError(`Không có công cụ "${name}".`);
  if (c.me.role === 'admin' && !tool.admin) throw new ToolError('Tài khoản Quản trị chỉ dùng được cai_dat và sua_cai_dat. Việc của dự án thì kết nối bằng tài khoản quản lý dự án hoặc nhân viên.');
  if (c.me.role !== 'admin' && tool.admin === 'chi') throw new ToolError('Chỉ tài khoản Quản trị sửa được cài đặt công ty.');
  // Claude có thể gửi null cho mục không đổi. Bỏ đi, vì chỉ chuỗi rỗng mới có nghĩa là xoá.
  return tool.run(c, Object.fromEntries(Object.entries(args ?? {}).filter(([, v]) => v !== null)));
}
