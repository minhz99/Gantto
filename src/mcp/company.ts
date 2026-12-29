// Cài đặt công ty cho công cụ cai_dat (xem) và sua_cai_dat (sửa). Quy tắc sửa lấy từ ../company.ts, giống hệt trang Cài đặt công ty.
import { dropPhase, dropRole, dropType, dropUnit, moveRole, ready, retireMark, sealed, setAuto, usageOf, withRoles, wrongWith, type Usage, type Used } from '../company';
import { same } from '../changes';
import { moveTo } from '../order';
import { AFTER, allRoles, allStages, AUTO_CASES, AUTO_HOW, autoOf, BASES, BY_WORK, canDrop, COLORS, dropTask, FIELD_KINDS, FIXED, hasPart, HELPERS, holidayIn, holidaysOf, hueName, hueOf, leadRoles, markAt, marksOf, markOfStep, nameKey, nearOf, openMarks, OWN_TABS, paint, PARTS, recentOf, RIGHTS, roleAt, roleName, roleUnit, setTask, setUse, staffMay, stageAfter, stageName, stagesOf, stepLook, tabOn, tasksOf, teamsOf, TINTS, unitLabel, unitsOf, USES, useOf, usesOf, usualGoers, waitsOf, weekOf, worksOf } from '../settings';
import type { AutoCase, Base, Holiday, Mark, OwnField, OwnTab, Part, Right, Role, Settings, Stage, StepType, Use } from '../types';
import { canOf, stepUnits, usualUnits } from '../units';
import { day, list, pickKey, str, ToolError } from './args';

const WEEK = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const REPEAT = { 'mot-lan': 'một lần', 'hang-nam': 'hằng năm', 'am-lich': 'hằng năm theo âm lịch' };

// ---------- Xem ----------

/** Mọi mục của trang Cài đặt công ty, đã điền mặc định cho mục chưa đặt. Mục đã ngừng dùng có `ngung_dung`. */
export function company(s: Settings, now: string) {
  const year = Number(now.slice(0, 4)), auto = autoOf(s), r = s.rules, off = (x: { off?: boolean }) => x.off || undefined;
  const mark = (key: string) => marksOf(s).find(m => m.key === key)?.name ?? key, roles = (keys: string[]) => keys.map(k => roleName(s, k));
  const on = <K extends string>(all: Record<K, string>, has: (k: K) => boolean) => Object.fromEntries((Object.entries(all) as [K, string][]).map(([k, name]) => [name, has(k)]));
  return {
    chung: {
      bo_phan: unitsOf(s).map(u => ({ khoa: u.key, ten: u.name })),
      the_dang_dung: on<OwnTab>(OWN_TABS, k => tabOn(s, k)),
      ngay_lam_viec: [...weekOf(s)].sort((a, b) => (a || 7) - (b || 7)).map(d => WEEK[d]),
      ngay_le: holidaysOf(s).map(h => { const at = holidayIn(h, year); return { khoa: h.key, ten: h.name, tu: at.from, den: at.to, lap_lai: REPEAT[h.lunar ? 'am-lich' : h.yearly ? 'hang-nam' : 'mot-lan'] }; }),
    },
    du_an: {
      vai_tro: allRoles(s).map(x => { const unit = roleUnit(s, x.key); return { khoa: x.key, ten: roleName(s, x.key), nguoi_cua: unit ? unitLabel(s, unit) : 'mọi bộ phận', so_nguoi: x.key === HELPERS ? undefined : x.n, nhac_viec: !x.quiet, quyen: on(RIGHTS, k => canOf(s, null, x.key).includes(k)), ngung_dung: off(x) }; }),
      du_an_moi_ai_xem_duoc: r.closed ? 'chỉ người liên quan' : 'mọi nhân viên',
      loai_hinh: s.types.map(t => ({ khoa: t.key, ten: t.name, ngung_dung: off(t) })),
      thong_tin_them: s.fields.map(f => ({ khoa: f.key, ten: f.name, kieu: f.options ? 'Danh sách chọn' : FIELD_KINDS[f.kind], lua_chon: f.options, ngung_dung: off(f) })),
      ly_do_cho: waitsOf(s).map(w => ({ khoa: w.key, ten: w.name, ngung_dung: off(w) })),
      bieu_mau: on<Part>(PARTS, k => hasPart(s, k)),
      bao_sap_den_han_truoc_ngay: nearOf(s), so_du_an_toi_da_moi_nguoi: s.max || 'không giới hạn',
    },
    moc: {
      loai_moc: s.steps.map(x => ({
        khoa: x.key, ten: x.name, mau: hueName(stepLook(s, x).color), keo_dai: x.range, cham_cong: markOfStep(s, x)?.name ?? 'không lên lịch',
        phu_trach: roles(stepUnits(s, x)), nguoi_co_lich: markOfStep(s, x) && roles(x.who ?? usualGoers(s)), chi_cho_loai_hinh: x.types?.map(k => s.types.find(t => t.key === k)?.name ?? k),
        xong_thi_sang_giai_doan: stageAfter(s, x) && stageName(s, stageAfter(s, x)), ngung_dung: off(x),
      })),
      giai_doan: allStages(s).map(k => ({ khoa: k, ten: stageName(s, k), ngung_dung: stagesOf(s).some(x => x[0] === k) ? undefined : true })),
    },
    lich: {
      loai_viec: tasksOf(s).map(t => ({ khoa: t.key, ten: t.name, dung_cho: USES[useOf(t)], cham_cong: mark(t.mark), mau: t.work && hueName(hueOf(t.work)) })),
      hien_chuyen_da_di_trong_ngay: recentOf(s),
    },
    cham_cong: {
      loai: marksOf(s).map(m => ({ khoa: m.key, ten: m.name, ky_hieu: m.short, nhom: BASES[m.base], cong_mot_ngay: m.day, cong_mot_buoi_thu_7: m.sat, ngung_dung: off(m) })),
      nhan_vien_tu_cham: staffMay(s, 'cong'), nhan_vien_xem_cong_cua_nhau: !!r.openDuties,
      khoa_cong: !r.lock ? 'không khoá' : r.lock.by === 'ngay' ? `công cũ hơn ${r.lock.n} ngày` : `công tháng trước, từ ngày ${r.lock.n} hằng tháng`,
      tu_cham: auto ? { tu_ngay: auto.from, ...Object.fromEntries((['plan', 'open'] as const).filter(h => auto[h]).map(h => [AUTO_HOW[h].name,
        Object.fromEntries((Object.entries(auto[h]!) as [AutoCase, string][]).map(([k, x]) => [AUTO_CASES[k], x === BY_WORK ? 'theo loại việc' : mark(x)]))])) } : 'không tự chấm',
    },
  };
}

/** Những dòng khác nhau giữa hai bản cài đặt, dạng "chỗ nào: trước → sau". */
export function differ(a: Settings, b: Settings, now: string): string[] {
  const flat = (s: Settings) => {
    const out = new Map<string, string>();
    const walk = (v: unknown, at: string) => {
      if (v === undefined || v === '') return;
      if (Array.isArray(v) && v.some(x => x && typeof x === 'object')) {
        out.set(`${at}, thứ tự`, v.map(x => x.khoa).join(', '));
        for (const x of v) { const { khoa, ...rest } = x; walk(rest, `${at} [${khoa}]`); }
      } else if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) walk(x, at ? `${at}.${k}` : k);
      else out.set(at, Array.isArray(v) ? v.join(', ') || '(trống)' : v === true ? 'có' : v === false ? 'không' : String(v));
    };
    walk(company(s, now), '');
    return out;
  };
  const x = flat(a), y = flat(b);
  const order = (at: string) => { // thêm hoặc xoá mục thì thứ tự không tính là đổi
    const p = x.get(at)!.split(', '), q = y.get(at)!.split(', ');
    return p.filter(k => q.includes(k)).join() !== q.filter(k => p.includes(k)).join();
  };
  return [...new Set([...x.keys(), ...y.keys()])].filter(at => x.get(at) !== y.get(at) && (!at.endsWith(', thứ tự') || (x.has(at) && y.has(at) && order(at))))
    .map(at => `${at}: ${x.get(at) ?? '(không có)'} → ${y.get(at) ?? '(không có)'}`);
}

// ---------- Tham số của sua_cai_dat ----------

const S = (description: string) => ({ type: 'string', description }), B = (description: string) => ({ type: 'boolean', description }), L = (description: string) => ({ type: 'array', items: { type: 'string' }, description });
const N = (description: string, minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum, description }), E = (of: object, description: string) => ({ type: 'string', enum: Object.keys(of), description });
const O = (properties: object, description: string) => ({ type: 'object', properties, additionalProperties: false, description });
const flags = (of: Record<string, string>, description: string) => O(Object.fromEntries(Object.entries(of).map(([k, name]) => [k, B(name)])), description);
const COMMON = {
  khoa: S('Khoá hoặc tên của mục có sẵn cần sửa. Bỏ trống là thêm mục mới.'), ten: S('Tên mới, hoặc tên của mục thêm vào.'),
  xoa: B('true là xoá. Mục đang được dùng thì chỉ ngừng dùng, dữ liệu cũ vẫn giữ.'), dung_lai: B('true là dùng lại mục đã ngừng.'), vi_tri: { type: 'integer', minimum: 1, description: 'Đưa tới vị trí thứ mấy trong danh sách.' },
};
const MARK = 'khoá hoặc tên loại chấm công', FORM = Object.fromEntries(Object.entries(PARTS).filter(([k]) => k !== 'banhang' && k !== 'hotro')), COLOR = `Tên màu: ${COLORS.join(', ')}, hoặc màu trong bảng như "Đỏ 3".`;
const KIND = { ...FIELD_KINDS, chon: 'Danh sách chọn' };
const TRIP_USES = { 'ca-hai': USES['ca-hai'], chuyen: USES.chuyen, ngay: USES.ngay };
const LOCKS = { khong: 'không khoá', ngay: 'sau một số ngày', thang: 'chốt theo tháng' };
const LISTS = {
  bo_phan: { what: 'bộ phận', extra: {} },
  ngay_le: { what: 'ngày lễ', extra: { tu: S('Từ ngày, YYYY-MM-DD.'), den: S('Đến ngày, YYYY-MM-DD.'), lap_lai: E(REPEAT, 'mot-lan: chỉ năm đó, hang-nam: đúng ngày dương lịch, am-lich: theo ngày âm lịch.') } },
  vai_tro: { what: 'vai trò', extra: { nguoi_cua: S('Khoá hoặc tên bộ phận, chuỗi rỗng là mọi bộ phận.'), so_nguoi: N('Số người ở dự án mới.', 1, 20), nhac_viec: B('Vai trò này được nhắc việc.'), quyen: flags(RIGHTS, 'Quyền với dự án. Chỉ gửi quyền cần đổi.') } },
  loai_hinh: { what: 'loại hình', extra: {} },
  thong_tin_them: { what: 'mục thông tin thêm', extra: { kieu: E(KIND, 'chu: chữ, so: số, ngay: ngày, co: có/không, chon: danh sách chọn.'), lua_chon: L('Các lựa chọn, khi kiểu là chon.') } },
  ly_do_cho: { what: 'lý do chờ', extra: {} },
  loai_moc: { what: 'loại mốc', extra: {
    mau: S(COLOR), keo_dai: B('true là mốc kéo dài nhiều ngày.'), cham_cong: S(`Những ngày của mốc chấm công loại nào: ${MARK}. Chuỗi rỗng là không lên lịch.`), phu_trach: L('Các vai trò lo mốc này, rỗng là mọi vai trò.'),
    nguoi_co_lich: L('Các vai trò có lịch vào ngày của mốc.'), chi_cho_loai_hinh: L('Chỉ có sẵn ở dự án thuộc các loại hình này, rỗng là mọi loại hình.'), xong_thi_sang_giai_doan: S('Khoá hoặc tên giai đoạn, chuỗi rỗng là không đổi.') } },
  giai_doan: { what: 'giai đoạn', extra: {} },
  loai_viec: { what: 'loại việc', extra: { dung_cho: E(TRIP_USES, 'ca-hai: chuyến đi và theo ngày, chuyen: chuyến đi, ngay: theo ngày.'), cham_cong: S(`Chấm công loại nào: ${MARK}.`), mau: S(COLOR) } },
  loai_cham_cong: { what: 'loại chấm công', extra: { ky_hieu: S('Ký hiệu, tối đa 4 chữ.'), nhom: E(BASES, 'lam: làm việc, di: đi công tác, nghi: nghỉ.'), cong_mot_ngay: { type: 'number', minimum: 0, maximum: 10 }, cong_mot_buoi_thu_7: { type: 'number', minimum: 0, maximum: 10 } } },
} as const;
type ListName = keyof typeof LISTS;
const autoCases = (how: 'plan' | 'open') => O(Object.fromEntries(AUTO_HOW[how].cases.map(k => [k, S(AUTO_CASES[k])])), AUTO_HOW[how].name);
const SINGLE = {
  the_dang_dung: flags(OWN_TABS, 'Thẻ công ty có dùng hay không.'), ngay_lam_viec: { type: 'array', items: { type: 'string', enum: WEEK }, description: 'Các ngày làm việc trong tuần, thay cho danh sách cũ.' },
  du_an_moi_chi_nguoi_lien_quan_xem: B('Dự án mới chỉ người liên quan xem được, false là mọi nhân viên.'), bieu_mau: flags(FORM, 'Phần nào có trong biểu mẫu dự án.'),
  bao_sap_den_han_truoc_ngay: N('Báo sắp đến hạn trước bao nhiêu ngày.', 1, 90), so_du_an_toi_da_moi_nguoi: N('0 là không giới hạn.', 0, 999), hien_chuyen_da_di_trong_ngay: N('Hiện chuyến đã đi trong bao nhiêu ngày.', 1, 365),
  nhan_vien_tu_cham: B('Nhân viên tự chấm công của mình.'), nhan_vien_xem_cong_cua_nhau: B('Nhân viên xem chấm công của nhau.'),
  khoa_cong: O({ cach: E(LOCKS, 'khong: không khoá, ngay: khoá công cũ hơn số ngày, thang: khoá công tháng trước từ ngày này hằng tháng.'), so: N('Số ngày (tới 90), hoặc ngày trong tháng (tới 28).', 1, 90) }, 'Khoá công cũ với nhân viên.'),
  tu_cham: O({ theo_lich: autoCases('plan'), khi_mo_may: autoCases('open') }, `Tự chấm công. Mỗi trường hợp là ${MARK}, "*" là theo loại việc (chỉ di, dile), chuỗi rỗng là không chấm.`),
};
export const EDIT_INPUT = {
  ...Object.fromEntries((Object.entries(LISTS) as [ListName, (typeof LISTS)[ListName]][]).map(([k, x]) => [k, { type: 'array', maxItems: 50, items: O({ ...COMMON, ...x.extra }, `Một ${x.what}.`), description: `Thêm, sửa, xoá ${x.what}. Chỉ gửi những mục cần đổi.` }])),
  ...SINGLE, chi_xem_truoc: B('true là chỉ trả về những gì sẽ đổi, chưa lưu.'),
};

// ---------- Sửa ----------

type Args = Record<string, unknown>;
const known = (a: Args, props: object, where: string) => { const k = Object.keys(a).find(x => !Object.hasOwn(props, x)); if (k) throw new ToolError(`${where} không có mục "${k}". Có: ${Object.keys(props).join(', ')}.`); };
const object = (v: unknown, where: string): Args => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new ToolError(`"${where}" không đúng dạng.`); return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null)); };
const bool = (a: Args, k: string) => { if (a[k] !== undefined && typeof a[k] !== 'boolean') throw new ToolError(`"${k}" phải là true hoặc false.`); return a[k] as boolean | undefined; };
const number = (a: Args, k: string) => { if (a[k] !== undefined && (typeof a[k] !== 'number' || !Number.isFinite(a[k]))) throw new ToolError(`"${k}" phải là số.`); return a[k] as number | undefined; };
const text = (a: Args, k: string) => { if (a[k] !== undefined && typeof a[k] !== 'string') throw new ToolError(`"${k}" phải là chữ.`); return str(a, k); };
/** Một trong các khoá cho sẵn, nhận cả tên. */
const oneOf = <K extends string>(a: Args, k: string, of: Record<K, string>): K | undefined => { const v = text(a, k); return v === undefined ? undefined : pickKey(Object.entries(of).map(([key, name]) => ({ key, name: name as string })), v, `"${k}"`).key as K; };
function hue(name: string): number {
  const n = Array.from({ length: COLORS.length + TINTS }, (_, i) => i + 1).find(i => nameKey(hueName(i)) === nameKey(name));
  if (!n) throw new ToolError(`Không có màu "${name}". ${COLOR}`);
  return n;
}

/** Cách thêm, xoá, sửa của một danh sách. `s` là bản đang sửa, mỗi hàm trả về bản mới. */
interface Handler {
  rows(s: Settings): { key: string; name: string }[];
  add(s: Settings, key: string, name: string): Settings;
  name(s: Settings, key: string, name: string): Settings;
  drop(s: Settings, key: string): Settings;
  /** Không có là danh sách này không ngừng dùng được, chỉ xoá. */
  back?(s: Settings, key: string): Settings;
  move?(s: Settings, key: string, to: string): Settings;
  /** Những phần riêng của danh sách. Trả về khoá mới nếu khoá đổi. */
  set?(s: Settings, key: string, a: Args): Settings | { settings: Settings; key: string };
}

export function edit(now: Settings, args: Args, used: Used, today: string, newId: (prefix: string) => string): Settings {
  const usage: Usage = usageOf(now, used), year = Number(today.slice(0, 4));
  known(args, EDIT_INPUT, 'sua_cai_dat');
  const rule = (s: Settings, part: Partial<Settings['rules']>): Settings => ({ ...s, rules: { ...s.rules, ...part } });
  const put = <T extends { key: string }>(all: T[], key: string, part: Partial<T>) => all.map(x => (x.key === key ? { ...x, ...part } : x));
  const shift = <T extends { key: string }>(all: T[], key: string, to: string) => moveTo(all, x => x.key, key, to);
  const markKey = (s: Settings, q: string) => pickKey(openMarks(s), q, 'loại chấm công').key;
  const roleKeys = (s: Settings, names: string[], all: Role[]) => names.map(q => pickKey(all.map(r => ({ key: r.key, name: roleName(s, r.key) })), q, 'vai trò').key);
  const marked = new Set([...usage.places].map(p => markAt(now, p).key));

  const H: Record<ListName, Handler> = {
    bo_phan: {
      rows: unitsOf,
      add: (s, key, name) => rule(s, { teams: [...teamsOf(s), { key, name, base: 'KT' }] }),
      name: (s, key, name) => (key === 'KT' ? { ...s, tech: name } : key === 'KD' ? { ...s, sales: name } : rule(s, { teams: put(teamsOf(s), key, { name }) })),
      drop: (s, key) => {
        if (usage.staffed(key)) throw new ToolError(`Bộ phận ${unitLabel(s, key)} đang có ${usage.staffed(key)} người, chưa xoá được.`);
        if (unitsOf(s).length < 2) throw new ToolError('Cần ít nhất một bộ phận.');
        return dropUnit(s, key, usage.inUse);
      },
    },
    ngay_le: {
      rows: holidaysOf,
      add: (s, key, name) => rule(s, { holidays: [...holidaysOf(s), { key, name, from: '', to: '', yearly: false }] }),
      name: (s, key, name) => rule(s, { holidays: put(holidaysOf(s), key, { name }) }),
      drop: (s, key) => rule(s, { holidays: holidaysOf(s).filter(x => x.key !== key) }),
      set: (s, key, a) => {
        const x = holidaysOf(s).find(h => h.key === key)!, from = day(a, 'tu'), to = day(a, 'den'), how = oneOf(a, 'lap_lai', REPEAT);
        if (!x.from && !from) throw new ToolError(`Ngày lễ "${x.name}" cần có "tu".`);
        if (!from && !to && !how) return s;
        // Lễ lặp lại đang hiện ngày của năm nay, nên sửa cũng theo năm nay.
        const at = x.from ? holidayIn(x, year) : { from: from!, to: from! }, start = from || at.from, end = to || (at.to < start ? start : at.to);
        if (end < start) throw new ToolError(`Ngày lễ "${x.name}": "den" phải từ "tu" trở đi.`);
        const lunar = how ? how === 'am-lich' : !!x.lunar, next: Holiday = { key, name: x.name, from: start, to: end, yearly: how ? how === 'hang-nam' : x.yearly, ...(lunar ? { lunar } : {}) };
        return rule(s, { holidays: holidaysOf(s).map(h => (h.key === key ? next : h)) });
      },
    },
    vai_tro: {
      rows: s => allRoles(s).map(r => ({ key: r.key, name: roleName(s, r.key) })),
      add: (s, key, name) => withRoles(s, [...allRoles(s), { key, name, unit: '', n: 1 }]),
      name: (s, key, name) => withRoles(s, put(allRoles(s), key, { name })),
      drop: (s, key) => {
        const x = roleAt(s, key), used = key === HELPERS || usage.inUse.has(`vai ${key}`);
        if (key !== HELPERS && !x.off && leadRoles(s).length < 2) throw new ToolError('Cần ít nhất một vai trò phụ trách dự án.');
        return used ? withRoles(s, put(allRoles(s), key, { off: true })) : dropRole(s, x);
      },
      back: (s, key) => withRoles(s, put(allRoles(s), key, { off: false })),
      move: (s, key, to) => withRoles(s, shift(allRoles(s), key, to)),
      set: (s, key, a) => {
        const of = text(a, 'nguoi_cua'), n = number(a, 'so_nguoi'), tell = bool(a, 'nhac_viec');
        if (of !== undefined) {
          const unit = of ? pickKey(unitsOf(s), of, 'bộ phận').key : '';
          if (unit !== roleUnit(s, key)) {
            if (key === HELPERS || usage.inUse.has(`vai ${key}`)) throw new ToolError(`Vai trò ${roleName(s, key)} đang có trong dự án nên không đổi được bộ phận.`);
            ({ settings: s, key } = moveRole(s, roleAt(s, key), unit, newId('v')));
          }
        }
        if (n !== undefined && key === HELPERS) throw new ToolError('Người hỗ trợ không đặt số người.');
        if (n !== undefined || tell !== undefined) s = withRoles(s, put(allRoles(s), key, { ...(n === undefined ? {} : { n }), ...(tell === undefined ? {} : { quiet: !tell }) }));
        if (a.quyen !== undefined) {
          const want = object(a.quyen, 'quyen'), had = canOf(s, null, key);
          known(want, RIGHTS, 'quyen');
          s = withRoles(s, put(allRoles(s), key, { can: (Object.keys(RIGHTS) as Right[]).filter(k => bool(want, k) ?? had.includes(k)) }));
        }
        return { settings: s, key };
      },
    },
    loai_hinh: {
      rows: s => s.types,
      add: (s, key, name) => ({ ...s, types: [...s.types, { key, name }] }),
      name: (s, key, name) => ({ ...s, types: put(s.types, key, { name }) }),
      drop: (s, key) => { const x = s.types.find(t => t.key === key)!, old = now.types.find(t => t.key === key); return old && usage.typed(old.name) ? { ...s, types: put(s.types, key, { off: true }) } : dropType(s, x); },
      back: (s, key) => ({ ...s, types: put(s.types, key, { off: false }) }),
      move: (s, key, to) => ({ ...s, types: shift(s.types, key, to) }),
    },
    thong_tin_them: {
      rows: s => s.fields,
      add: (s, key, name) => ({ ...s, fields: [...s.fields, { key, name, kind: 'chu' }] }),
      name: (s, key, name) => ({ ...s, fields: put(s.fields, key, { name }) }),
      drop: (s, key) => ({ ...s, fields: usage.field(key) ? put(s.fields, key, { off: true }) : s.fields.filter(x => x.key !== key) }),
      back: (s, key) => ({ ...s, fields: put(s.fields, key, { off: undefined }) }),
      move: (s, key, to) => ({ ...s, fields: shift(s.fields, key, to) }),
      set: (s, key, a) => {
        const kind = oneOf(a, 'kieu', KIND), options = list(a, 'lua_chon'), x = s.fields.find(f => f.key === key)!, part: Partial<OwnField> = {};
        if (kind) Object.assign(part, kind === 'chon' ? { kind: 'chu', options: x.options ?? [] } : { kind, options: undefined });
        if (options) { if (!(kind ? kind === 'chon' : x.options)) throw new ToolError(`Mục "${x.name}" không phải danh sách chọn, gửi thêm kieu là "chon".`); part.options = options; }
        return { ...s, fields: put(s.fields, key, part) };
      },
    },
    ly_do_cho: {
      rows: waitsOf,
      add: (s, key, name) => rule(s, { waits: [...waitsOf(s), { key, name }] }),
      name: (s, key, name) => rule(s, { waits: put(waitsOf(s), key, { name }) }),
      drop: (s, key) => rule(s, { waits: usage.waiting(key) ? put(waitsOf(s), key, { off: true }) : waitsOf(s).filter(x => x.key !== key) }),
      back: (s, key) => rule(s, { waits: put(waitsOf(s), key, { off: false }) }),
      move: (s, key, to) => rule(s, { waits: shift(waitsOf(s), key, to) }),
    },
    loai_cham_cong: {
      rows: marksOf,
      add: (s, key, name) => { const like = openMarks(s).find(m => m.base === 'lam'); return { ...s, marks: [...marksOf(s), { key, name, short: '', base: 'lam', day: like?.day ?? 1, sat: like?.sat ?? 0.5 }] }; },
      name: (s, key, name) => ({ ...s, marks: put(marksOf(s), key, { name }) }),
      drop: (s, key) => retireMark(s, marksOf(s).find(m => m.key === key)!, marked.has(key)),
      back: (s, key) => ({ ...s, marks: put(marksOf(s), key, { off: false }) }),
      move: (s, key, to) => ({ ...s, marks: shift(marksOf(s), key, to) }),
      set: (s, key, a) => {
        const part: Partial<Mark> = {}, short = text(a, 'ky_hieu'), base = oneOf<Base>(a, 'nhom', BASES), full = number(a, 'cong_mot_ngay'), sat = number(a, 'cong_mot_buoi_thu_7');
        if (short !== undefined) part.short = short;
        if (base) part.base = base;
        if (full !== undefined) part.day = full;
        if (sat !== undefined) part.sat = sat;
        const x = { ...marksOf(s).find(m => m.key === key)!, ...part };
        if (!x.short || x.short.length > 4) throw new ToolError(`Loại chấm công "${x.name}" cần "ky_hieu" từ 1 đến 4 chữ.`);
        return Object.keys(part).length ? { ...s, marks: put(marksOf(s), key, part) } : s;
      },
    },
    giai_doan: {
      rows: s => allStages(s).map(key => ({ key, name: stageName(s, key) })),
      add: (s, key, name) => rule(s, { phases: [...(s.rules.phases ?? []), { key, name }], stageOrder: [...allStages(s).slice(0, -1), key, 'xong'] }),
      name: (s, key, name) => stagePart(s, key, { name }),
      drop: (s, key) => {
        if (FIXED.includes(key as Stage)) throw new ToolError(`Giai đoạn ${stageName(s, key)} luôn phải có.`);
        return s.rules.phases?.some(x => x.key === key) && !usage.inUse.has(`giai-doan ${key}`) ? dropPhase(s, key) : stagePart(s, key, { off: true });
      },
      back: (s, key) => stagePart(s, key, { off: false }),
      move: (s, key, to) => {
        if ([key, to].some(k => k === 'sap' || k === 'xong')) throw new ToolError(`${stageName(s, 'sap')} luôn đứng đầu, ${stageName(s, 'xong')} luôn đứng cuối.`);
        return rule(s, { stageOrder: moveTo(allStages(s), x => x, key, to) });
      },
    },
    loai_moc: {
      rows: s => s.steps,
      add: (s, key, name) => ({ ...s, steps: [...s.steps, { key, name, range: false, mark: '', color: s.steps.length % COLORS.length + 1 }] }),
      name: (s, key, name) => ({ ...s, steps: put(s.steps, key, { name }) }),
      drop: (s, key) => ({ ...s, steps: usage.inUse.has(`moc ${key}`) ? put(s.steps, key, { off: true }) : s.steps.filter(x => x.key !== key) }),
      back: (s, key) => ({ ...s, steps: put(s.steps, key, { off: undefined }) }),
      move: (s, key, to) => ({ ...s, steps: shift(s.steps, key, to) }),
      set: (s, key, a) => {
        const part: Partial<StepType> = {}, color = text(a, 'mau'), range = bool(a, 'keo_dai'), mark = text(a, 'cham_cong'), units = list(a, 'phu_trach'), who = list(a, 'nguoi_co_lich'), types = list(a, 'chi_cho_loai_hinh'), stage = text(a, 'xong_thi_sang_giai_doan');
        const usual = (mine: string[], all: string[]) => same([...mine].sort(), [...all].sort());
        if (color) Object.assign(part, paint(hue(color)));
        if (range !== undefined) part.range = range;
        if (mark !== undefined) {
          part.mark = mark && markKey(s, mark);
          if (marksOf(s).find(m => m.key === part.mark)?.base === 'nghi') throw new ToolError('Mốc không chấm được loại thuộc nhóm nghỉ.');
        }
        if (units) { const leads = leadRoles(s), keys = roleKeys(s, units, leads); part.units = usual(keys, usualUnits(s, key).filter(k => leads.some(x => x.key === k))) ? undefined : keys; }
        if (who) {
          const live = allRoles(s).filter(x => !x.off), keys = roleKeys(s, who, live);
          if (!keys.length) throw new ToolError('"nguoi_co_lich" cần ít nhất một vai trò. Không muốn lên lịch thì để cham_cong là chuỗi rỗng.');
          part.who = usual(keys, usualGoers(s).filter(k => !roleAt(s, k).off)) ? undefined : keys;
        }
        if (types) part.types = types.length ? types.map(q => pickKey(s.types, q, 'loại hình').key) : undefined;
        if (stage !== undefined) {
          const own = s.rules.phases ?? [], k = stage && pickKey(stagesOf(s).filter(([x]) => AFTER.includes(x as Stage) || own.some(y => y.key === x)).map(([x, name]) => ({ key: x, name })), stage, 'giai đoạn').key, mine = own.some(y => y.key === k);
          Object.assign(part, { stage: mine ? 'lam' : k || undefined, phase: mine ? k : undefined });
        }
        return { ...s, steps: put(s.steps, key, part) };
      },
    },
    loai_viec: {
      rows: tasksOf,
      add: (s, key, name) => ({ ...s, works: [...worksOf(s), { key, name, color: worksOf(s).length % COLORS.length + 1, use: 'ca-hai' }] }),
      name: (s, key, name) => ({ ...s, ...setTask(s, task(s, key), { name }) }),
      drop: (s, key) => { if (!canDrop(s, task(s, key))) throw new ToolError('Cần ít nhất một loại việc cho chuyến đi.'); return { ...s, ...dropTask(s, task(s, key), usage.worked.has(key)) }; },
      back: (s, key) => ({ ...s, ...setUse(s, task(s, key), task(s, key).job ? 'ngay' : 'ca-hai') }),
      move: (s, key, to) => { if (![key, to].every(k => worksOf(s).some(w => w.key === k))) throw new ToolError('Chỉ sắp xếp được các loại việc dùng cho chuyến đi.'); return { ...s, works: shift(worksOf(s), key, to) }; },
      set: (s, key, a) => {
        const use = oneOf<Exclude<Use, ''>>(a, 'dung_cho', TRIP_USES), mark = text(a, 'cham_cong'), color = text(a, 'mau');
        if (use && use !== useOf(task(s, key))) {
          if (!usesOf(s, task(s, key)).includes(use)) throw new ToolError(`Loại việc ${task(s, key).name} chỉ dùng được cho: ${usesOf(s, task(s, key)).map(u => USES[u]).join(', ')}.`);
          s = { ...s, ...setUse(s, task(s, key), use) };
        }
        if (mark) {
          const to = markKey(s, mark), off = marksOf(s).find(m => m.key === to)!.base === 'nghi';
          if (off !== (key === 'nghi')) throw new ToolError(key === 'nghi' ? 'Việc nghỉ phải chấm một loại thuộc nhóm nghỉ.' : 'Loại việc này không chấm được loại thuộc nhóm nghỉ.');
          s = { ...s, ...setTask(s, task(s, key), { mark: to }) };
        }
        if (color) { if (!task(s, key).work) throw new ToolError(`Loại việc ${task(s, key).name} không đổi được màu.`); s = { ...s, works: put(worksOf(s), key, paint(hue(color))) }; }
        return s;
      },
    },
  };

  let s = now;
  // Theo thứ tự này để mục thêm ở danh sách trước dùng được ngay ở danh sách sau trong cùng một lần gọi.
  for (const name of ['bo_phan', 'ngay_le', 'vai_tro', 'loai_hinh', 'thong_tin_them', 'ly_do_cho', 'loai_cham_cong', 'giai_doan', 'loai_moc', 'loai_viec'] as const) {
    const items = args[name], h = H[name], what = LISTS[name].what;
    if (items === undefined) continue;
    if (!Array.isArray(items)) throw new ToolError(`"${name}" phải là danh sách.`);
    for (const raw of items) {
      const a = object(raw, name), ten = text(a, 'ten'), q = text(a, 'khoa'), at = number(a, 'vi_tri');
      known(a, { ...COMMON, ...LISTS[name].extra }, name);
      if (ten === '') throw new ToolError(`Tên ${what} không được trống.`);
      let key: string;
      if (q) {
        key = pickKey(h.rows(s), q, what).key;
        if (bool(a, 'xoa')) { s = h.drop(s, key); continue; }
        if (bool(a, 'dung_lai')) { if (!h.back) throw new ToolError(`"${name}" không có mục ngừng dùng.`); s = h.back(s, key); }
        if (ten) s = h.name(s, key, ten);
      } else {
        if (!ten) throw new ToolError(`"${name}": cần "khoa" của mục cần sửa, hoặc "ten" của mục thêm mới.`);
        if (h.rows(s).some(x => nameKey(x.name) === nameKey(ten))) throw new ToolError(`Đã có ${what} "${ten}". Muốn sửa thì gửi "khoa".`);
        key = newId('k');
        s = h.add(s, key, ten);
      }
      const done = h.set?.(s, key, a) ?? s;
      if ('settings' in done) ({ settings: s, key } = done); else s = done;
      if (at !== undefined) {
        if (!h.move) throw new ToolError(`"${name}" không sắp xếp được.`);
        const rows = h.rows(s), to = rows[Math.min(Math.max(Math.trunc(at), 1), rows.length) - 1].key;
        s = to === key ? s : h.move(s, key, to);
      }
    }
  }

  // ---------- Các mục đơn ----------
  if (args.the_dang_dung !== undefined) { const a = object(args.the_dang_dung, 'the_dang_dung'); known(a, OWN_TABS, 'the_dang_dung'); s = rule(s, { tabsOff: (Object.keys(OWN_TABS) as OwnTab[]).filter(k => !(bool(a, k) ?? tabOn(s, k))) }); }
  const week = list(args, 'ngay_lam_viec');
  if (week) s = rule(s, { week: [...new Set(week.map(q => Number(pickKey(WEEK.map((name, i) => ({ key: String(i), name })), q, 'ngày').key)))] });
  if (args.bieu_mau !== undefined) { const a = object(args.bieu_mau, 'bieu_mau'); known(a, FORM, 'bieu_mau'); s = rule(s, { hide: (Object.keys(PARTS) as Part[]).filter(k => !(bool(a, k) ?? hasPart(s, k))) }); }
  const closed = bool(args, 'du_an_moi_chi_nguoi_lien_quan_xem'), near = number(args, 'bao_sap_den_han_truoc_ngay'), max = number(args, 'so_du_an_toi_da_moi_nguoi'), recent = number(args, 'hien_chuyen_da_di_trong_ngay');
  if (closed !== undefined) s = rule(s, { closed });
  if (near !== undefined) s = rule(s, { near });
  if (max !== undefined) s = { ...s, max };
  if (recent !== undefined) s = rule(s, { recent });
  const own = bool(args, 'nhan_vien_tu_cham'), openDuties = bool(args, 'nhan_vien_xem_cong_cua_nhau');
  if (own !== undefined) s = rule(s, { deny: [...(s.rules.deny ?? []).filter(k => k !== 'cong'), ...(own ? [] : ['cong' as const])] });
  if (openDuties !== undefined) s = rule(s, { openDuties });
  if (args.khoa_cong !== undefined) {
    const a = object(args.khoa_cong, 'khoa_cong'), by = oneOf(a, 'cach', LOCKS), n = number(a, 'so');
    known(a, { cach: 1, so: 1 }, 'khoa_cong');
    if (!by) throw new ToolError('"khoa_cong" cần "cach".');
    if (by !== 'khong' && n === undefined) throw new ToolError('"khoa_cong" cần "so".');
    s = rule(s, { lock: by === 'khong' ? undefined : { by, n: n! } });
  }
  if (args.tu_cham !== undefined) {
    const a = object(args.tu_cham, 'tu_cham');
    known(a, { theo_lich: 1, khi_mo_may: 1 }, 'tu_cham');
    if (!tabOn(s, 'cham-cong')) throw new ToolError('Công ty đang tắt thẻ Chấm công nên không tự chấm được.');
    for (const [name, how] of [['theo_lich', 'plan'], ['khi_mo_may', 'open']] as const) {
      if (a[name] === undefined) continue;
      if (how === 'open' && !staffMay(s, 'cong')) throw new ToolError('Nhân viên không được tự chấm công thì cũng không tự chấm khi mở máy.');
      const cases = object(a[name], name);
      known(cases, Object.fromEntries(AUTO_HOW[how].cases.map(k => [k, 1])), name);
      for (const k of AUTO_HOW[how].cases) {
        const mark = text(cases, k);
        if (mark === undefined) continue;
        if (mark === BY_WORK && k !== 'di' && k !== 'dile') throw new ToolError(`"${k}" không theo loại việc được, chỉ di và dile.`);
        s = setAuto(s, how, k, mark && mark !== BY_WORK ? markKey(s, mark) : mark, today);
      }
    }
  }

  const next = ready(s), wrong = wrongWith(next, now);
  if (wrong) throw new ToolError(wrong);
  return same(next, now) ? now : sealed(next, now, usage.places, today);
}

const task = (s: Settings, key: string) => tasksOf(s).find(t => t.key === key)!;
/** Giai đoạn công ty tự thêm nằm ở `phases`, giai đoạn có sẵn nằm ở `stages`. */
const stagePart = (s: Settings, key: string, part: { name?: string; off?: boolean }): Settings => ({ ...s, rules: { ...s.rules, ...(s.rules.phases?.some(x => x.key === key)
  ? { phases: s.rules.phases.map(x => (x.key === key ? { ...x, ...part } : x)) } : { stages: { ...s.rules.stages, [key]: { ...s.rules.stages?.[key as Stage], ...part } } }) } });
