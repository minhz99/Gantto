// Quy tắc sửa cài đặt công ty, dùng chung cho trang Cài đặt công ty và công cụ sua_cai_dat của MCP.
import { same } from './changes';
import { kindOf, KINDS, STAGE } from './logic';
import { allRoles, allStages, autoOf, HELPERS, HOLIDAYS, leadRoles, markAt, marksOf, NEAR, nameKey, openMarks, RECENT, relinkAuto, roleName, roleUnit, setStage, settingsError, settle, stagesOf, tasksOf, teamsOf, typesOf, unitOf, unitsOf, useOf, usualCan, usualRoles, waitsOf, worksOf } from './settings';
import type { AutoCase, AutoDuty, AutoMarks, Mark, Part, Person, Project, ProjectType, Role, Rules, Settings, Stage } from './types';
import { baseOf, unitRows } from './units';

// ---------- Mục nào đang được dùng ----------

export interface Used {
  projects: Pick<Project, 'id' | 'type' | 'status' | 'phase' | 'tech' | 'sales' | 'units' | 'helpers' | 'milestones' | 'waiting' | 'extra'>[];
  people: Pick<Person, 'team' | 'dept'>[];
  /** Các loại chấm công đang có trong bảng chấm công. */
  places: Iterable<string>;
  /** Các việc đang có trong lịch. */
  works: Iterable<string>;
}
export type Usage = ReturnType<typeof usageOf>;
export function usageOf(now: Settings, u: Used) {
  return {
    places: new Set(u.places), worked: new Set(u.works),
    /** Bao nhiêu dự án đang có giá trị ở mục này. */
    field: (key: string) => u.projects.filter(p => p.extra[key]).length,
    /** Bao nhiêu dự án thuộc loại hình này. */
    typed: (name: string) => u.projects.filter(p => typesOf(now, p.type).includes(name)).length,
    waiting: (key: string) => u.projects.filter(p => p.waiting === key).length,
    staffed: (key: string) => u.people.filter(p => unitOf(now, p) === key).length,
    /** Vai trò, giai đoạn, loại mốc đang có trong dự án thì chỉ ngừng dùng chứ không xoá. */
    inUse: new Set(u.projects.flatMap(p => [
      ...unitRows(now, p as Project).filter(x => p.units.length || x.people.length).map(x => `vai ${x.key}`), `giai-doan ${setStage(now, p)}`, ...p.milestones.map(m => `moc ${kindOf(m)}`)])),
  };
}

// ---------- Vai trò, bộ phận ----------

/** Máy bản cũ biết vai trò kinh doanh, hỗ trợ có dùng hay không qua `hide`. */
function hideFor(v: Settings, list: Role[]): Part[] {
  const at = { ...v, rules: { ...v.rules, roles: list } };
  return [...(v.rules.hide ?? []).filter(k => k !== 'banhang' && k !== 'hotro'), ...(leadRoles(at).some(x => baseOf(at, x.key) === 'KD') ? [] : ['banhang' as const]), ...(list.some(x => x.key === HELPERS && !x.off) ? [] : ['hotro' as const])];
}
export const withRoles = (v: Settings, list: Role[]): Settings => ({ ...v, rules: { ...v.rules, roles: list, hide: hideFor(v, list) } });
/** Đổi `key` của một vai trò trong các mốc, không có `to` là bỏ. */
const relink = (v: Settings, key: string, to?: string): Settings['steps'] => v.steps.map(x => {
  const swap = (list?: string[]) => list?.flatMap(k => (k !== key ? [k] : to ? [to] : [])), who = swap(x.who);
  return x.units?.includes(key) || x.who?.includes(key) ? { ...x, units: swap(x.units), who: who?.length ? who : undefined } : x;
});
/** Đổi bộ phận thì thành vai trò khác. Vai trò đầu tiên của một bộ phận mang `key` của bộ phận đó, không thì mang `spare`. */
export function moveRole(v: Settings, x: Role, unit: string, spare: string): { settings: Settings; key: string } {
  const roles = allRoles(v), { unit: _, ...rest } = x, key = unit && !roles.some(y => y.key === unit) ? unit : spare;
  const list = roles.map(y => (y.key === x.key ? { ...rest, key, ...(key === unit ? {} : { unit }), ...(unit || x.name ? {} : { name: '' }) } : y));
  return { settings: { ...withRoles(v, list), steps: relink(v, x.key, key) }, key };
}
export const dropRole = (v: Settings, x: Role): Settings => ({ ...withRoles(v, allRoles(v).filter(y => y.key !== x.key)), steps: relink(v, x.key) });
const cut = (name: string, max: number) => { let out = ''; for (const c of name) { if (out.length + c.length > max) break; out += c; } return out.trim(); };
/** Vai trò ngừng dùng mà đang lấy tên theo bộ phận thì tự giữ tên đó, vì bộ phận có thể không còn. Tên tối đa 40 ký tự, trùng tên trong `others` thì thêm số. */
function retired(s: Settings, roles: Role[], others: string[]): Role[] {
  const taken = others.map(nameKey);
  return roles.map(x => {
    const whole = roleName(s, x.key).normalize('NFC'), base = whole.length > 40 ? whole.replace(/ phụ trách$/, '') : whole;
    let name = x.name || cut(base, 40);
    for (let n = 2; !x.name && taken.includes(nameKey(name)); n++) name = `${cut(base, 39 - `${n}`.length)} ${n}`;
    taken.push(nameKey(name));
    return { ...x, name, off: true };
  });
}
/** Xoá bộ phận thì vai trò của bộ phận đó cũng thôi, dự án đang dùng thì vẫn giữ tên. */
export function dropUnit(v: Settings, key: string, inUse: Set<string>): Settings {
  const roles = allRoles(v), r = v.rules;
  const stays = roles.filter(x => x.key === HELPERS || roleUnit(v, x.key) !== key), kept = retired(v, roles.filter(x => !stays.includes(x) && inUse.has(`vai ${x.key}`)), stays.map(x => roleName(v, x.key)));
  const list = roles.flatMap(x => (stays.includes(x) ? [x] : kept.filter(y => y.key === x.key)));
  return { ...v, rules: { ...r, ...(key === 'KT' || key === 'KD' ? { gone: [...(r.gone ?? []), key] } : { teams: teamsOf(v).filter(t => t.key !== key) }), ...(same(list, roles) ? {} : { roles: list, hide: hideFor(v, list) }) } };
}

// ---------- Các danh sách khác ----------

/** Xoá loại hình. Mốc chỉ dành cho loại hình đó thì ngừng dùng, vì không còn loại hình nào nghĩa là có ở mọi dự án mới. */
export const dropType = (v: Settings, x: ProjectType): Settings => ({
  ...v, types: v.types.filter(y => y.key !== x.key),
  steps: v.steps.map(y => {
    if (!y.types?.includes(x.key)) return y;
    const types = y.types.filter(k => k !== x.key);
    return types.length ? { ...y, types } : { ...y, types: undefined, off: true };
  }),
});
/** Xoá giai đoạn công ty tự thêm. */
export const dropPhase = (v: Settings, k: string): Settings => ({ ...v, rules: { ...v.rules, phases: v.rules.phases?.filter(x => x.key !== k) }, steps: v.steps.map(x => (x.phase === k ? { ...x, stage: undefined, phase: undefined } : x)) });
/** Bỏ hoặc ngừng một loại chấm công thì mốc và việc đang gán loại đó chuyển sang loại cùng nhóm. */
export function retireMark(v: Settings, m: Mark, off: boolean): Settings {
  const all = marksOf(v), next = off ? all.map(x => (x.key === m.key ? { ...m, off: true } : x)) : all.filter(x => x.key !== m.key);
  const spare = next.find(x => x.base === m.base && !x.off && x.key !== m.key)?.key;
  const link = <T extends { mark?: string }>(x: T): T => { if (x.mark !== m.key) return x; const { mark: _, ...rest } = x; return (spare ? { ...rest, mark: spare } : rest) as T; };
  return { ...v, ...(v.rules.auto ? { rules: { ...v.rules, auto: relinkAuto(v.rules.auto, k => (k === m.key ? spare ?? '' : k)) } } : {}), marks: next, steps: v.steps.map(link), works: v.works.map(link), jobs: v.jobs.map(link) };
}
/** Chọn loại công tự chấm. Chưa chấm trường hợp nào thì bỏ hẳn cột đó. */
export function setAuto(v: Settings, how: 'plan' | 'open', k: AutoCase, mark: string, today: string): Settings {
  const auto = v.rules.auto, { [k]: _, ...rest } = auto?.[how] ?? {}, own: AutoMarks = mark ? { ...rest, [k]: mark } : rest, { [how]: __, ...other } = auto ?? { from: today };
  return { ...v, rules: { ...v.rules, auto: { ...other, ...(Object.keys(own).length ? { [how]: own } : {}) } as AutoDuty } };
}

// ---------- Trước khi lưu ----------

/** Dòng bị xoá trên biểu mẫu mà lúc này đã có nơi dùng tới thì chỉ ngừng dùng, để công, lịch và dự án đang trỏ vào đó còn đúng. Bộ phận đã có người thì giữ lại.
    Danh sách đã đủ số dòng tối đa thì thôi, kẻo cả trang không lưu được. */
export function keepUsed(v: Settings, now: Settings, u: Usage): Settings {
  const next = keepRows(v, now, u);
  if (next === v) return v;
  // Bộ phận được giữ thì vai trò của nó cũng trở lại như đang lưu, vai trò được giữ thì gắn lại vào các mốc.
  const before = unitsOf(v), units = unitsOf(next).filter(x => !before.some(y => y.key === x.key)).map(x => x.key);
  const ours = allRoles(now).filter(x => x.key !== HELPERS && units.includes(roleUnit(now, x.key))), list = allRoles(next);
  const roles = [...list.map(x => (x.off ? ours.find(y => y.key === x.key) ?? x : x)), ...ours.filter(x => !list.some(y => y.key === x.key))];
  const whole = ours.length && roles.length <= 50 ? withRoles(next, roles) : next;
  const back = allRoles(whole).map(x => x.key).filter(k => !allRoles(v).some(y => y.key === k));
  const join = (list: string[] | undefined, was: string[] | undefined) => { const more = (was ?? []).filter(k => back.includes(k) && !list?.includes(k)); return more.length ? [...list ?? [], ...more] : list; };
  return !back.length ? whole : { ...whole, steps: whole.steps.map(x => {
    const was = now.steps.find(y => y.key === x.key), who = join(x.who, was?.who), units = join(x.units, was?.units);
    return who === x.who && units === x.units ? x : { ...x, ...(who ? { who } : {}), ...(units ? { units } : {}) };
  }) };
}
function keepRows(v: Settings, now: Settings, u: Usage): Settings {
  const lost = <T extends { key: string }>(was: T[], list: { key: string }[], max: number, used: (x: T) => boolean) => {
    const back = was.filter(x => !list.some(y => y.key === x.key) && used(x));
    return list.length + back.length > max ? [] : back;
  };
  const marked = new Set([...u.places].map(p => markAt(now, p).key)), off = <T,>(x: T) => ({ ...x, off: true });
  const teams = lost(teamsOf(now), teamsOf(v), 50, x => u.staffed(x.key) > 0), gone = v.rules.gone?.filter(k => now.rules.gone?.includes(k) || !u.staffed(k));
  const waits = lost(waitsOf(now), waitsOf(v), 20, x => u.waiting(x.key) > 0), phases = lost(now.rules.phases ?? [], v.rules.phases ?? [], 20, x => u.inUse.has(`giai-doan ${x.key}`));
  const roles = lost(allRoles(now), allRoles(v), 50, x => u.inUse.has(`vai ${x.key}`));
  const marks = lost(marksOf(now), marksOf(v), 30, x => marked.has(x.key)), types = lost(now.types, v.types, 50, x => u.typed(x.name) > 0 && !v.types.some(y => nameKey(y.name) === nameKey(x.name)));
  const fields = lost(now.fields, v.fields, 50, x => u.field(x.key) > 0), steps = lost(now.steps, v.steps, 30, x => u.inUse.has(`moc ${x.key}`));
  // Việc có sẵn thì xoá là ẩn khỏi danh sách, xem dropTask.
  const works = lost(worksOf(now), worksOf(v), 20, x => u.worked.has(x.key) && !Object.hasOwn(KINDS, x.key));
  if (gone?.length === v.rules.gone?.length && ![teams, waits, phases, roles, marks, types, fields, steps, works].some(x => x.length)) return v;
  const next: Settings = {
    ...v,
    rules: {
      ...v.rules,
      ...(gone ? { gone } : {}), ...(teams.length ? { teams: [...teamsOf(v), ...teams] } : {}),
      ...(waits.length ? { waits: [...waitsOf(v), ...waits.map(off)] } : {}), ...(phases.length ? { phases: [...v.rules.phases ?? [], ...phases.map(off)] } : {}),
    },
    marks: marks.length ? [...marksOf(v), ...marks.map(off)] : v.marks, works: works.length ? [...worksOf(v), ...works.map(x => ({ ...x, use: '' as const }))] : v.works,
    types: [...v.types, ...types.map(off)], fields: [...v.fields, ...fields.map(off)], steps: [...v.steps, ...steps.map(off)],
  };
  return roles.length ? withRoles(next, [...allRoles(next), ...retired(now, roles, allRoles(next).map(x => roleName(next, x.key)))]) : next;
}

/** Ô bỏ trống mà không còn hiện trên trang, vì dòng đã ngừng dùng hay phần đó đã ẩn, thì về giá trị đang lưu. Ô đang hiện thì trình duyệt đã chặn từ trước. */
export function filled(v: Settings, now: Settings): Settings {
  const fill = <T extends { key: string; name: string }>(list: T[], was: { key: string; name: string }[], more?: (x: T, old?: T) => T) => list.flatMap(x => {
    const old = was.find(y => y.key === x.key), y = more ? more(x, old as T | undefined) : x;
    return y.name.trim() ? [y] : old ? [{ ...y, name: old.name }] : y.name ? [y] : [];
  });
  const r = v.rules, tasks = tasksOf(now), num = (n: number, was?: number) => (Number.isFinite(n) ? n : was ?? 0);
  return {
    ...v,
    rules: {
      ...r,
      ...(r.phases ? { phases: fill(r.phases, now.rules.phases ?? []) } : {}), ...(r.waits ? { waits: fill(r.waits, waitsOf(now)) } : {}),
      ...(r.stages ? { stages: Object.fromEntries(Object.entries(r.stages).map(([k, { name, ...x }]) => [k, name?.trim() ? { ...x, name } : x])) } : {}),
      ...(r.roles ? { roles: r.roles.map(x => (x.n ? x : { ...x, n: allRoles(now).find(y => y.key === x.key)?.n || 1 })) } : {}),
      ...(r.lock && !r.lock.n ? { lock: now.rules.lock } : {}),
    },
    marks: fill(v.marks, marksOf(now), (x, old) => ({ ...x, short: x.short.trim() ? x.short : old?.short ?? x.short, day: num(x.day, old?.day), sat: num(x.sat, old?.sat) })),
    types: fill(v.types, now.types, (x, old) => (x.off && old && x.name.includes('+') ? { ...x, name: old.name } : x)),
    fields: fill(v.fields, now.fields), steps: fill(v.steps, now.steps), jobs: fill(v.jobs, tasks), works: fill(v.works, tasks),
  };
}

/** Chỉ ghi những gì khác mặc định. */
function tidy(v: Settings): Rules {
  const r = v.rules;
  const roles = r.roles?.map(({ name, can, quiet, off, ...x }): Role => ({ ...x, ...(name?.trim() ? { name: name.replace(/\s+/g, ' ').trim() } : {}), ...(can && !same([...can].sort(), usualCan(x.key).sort()) ? { can } : {}), ...(quiet ? { quiet } : {}), ...(off ? { off } : {}) }));
  const stages = Object.fromEntries((Object.entries(r.stages ?? {}) as [Stage, { name?: string; off?: boolean }][]).flatMap(([k, x]) => {
    const name = x.name?.trim(), own = { ...(name !== undefined && name !== STAGE[k] ? { name } : {}), ...(x.off ? { off: true } : {}) };
    return Object.keys(own).length ? [[k, own]] : [];
  }));
  const named = <T extends { name: string }>(list: T[]) => list.map(x => ({ ...x, name: x.name.trim() }));
  return {
    ...(r.week && !same([...r.week].sort(), [1, 2, 3, 4, 5]) ? { week: [...r.week].sort() } : {}),
    ...(r.holidays && !same(r.holidays, HOLIDAYS) ? { holidays: named(r.holidays) } : {}),
    ...(r.openDuties ? { openDuties: true } : {}),
    ...(Object.keys(stages).length ? { stages } : {}),
    ...(r.phases?.length ? { phases: named(r.phases) } : {}),
    ...(r.stageOrder && !same(allStages(v), allStages({ ...v, rules: { ...r, stageOrder: undefined } })) ? { stageOrder: allStages(v) } : {}),
    ...(r.waits ? { waits: named(r.waits) } : {}),
    ...(r.near !== undefined && r.near !== NEAR ? { near: r.near } : {}),
    ...(r.recent !== undefined && r.recent !== RECENT ? { recent: r.recent } : {}),
    ...(r.teams?.length ? { teams: named(r.teams) } : {}),
    ...(r.hide?.length ? { hide: r.hide } : {}),
    ...(roles && !same(roles, usualRoles(v)) ? { roles } : {}),
    ...(r.gone?.length ? { gone: r.gone } : {}),
    ...(r.deny?.length ? { deny: r.deny } : {}),
    ...(r.lock ? { lock: r.lock } : {}),
    ...(r.auto && [r.auto.plan, r.auto.open].some(m => Object.keys(m ?? {}).length) ? { auto: r.auto } : {}),
    ...(r.tabsOff?.length ? { tabsOff: r.tabsOff } : {}),
    ...(r.closed ? { closed: true } : {}),
  };
}
/** Bản sẽ lưu: bỏ khoảng trắng thừa và những mục trùng mặc định. */
/** Dòng cài đặt như khi đã lưu: mục ghi `undefined` coi như không có, nếu không thì đổi rồi đổi lại vẫn bị coi là khác. */
export const ready = (v: Settings): Settings => JSON.parse(JSON.stringify(neat(v))) as Settings;
const neat = (v: Settings): Settings => ({ ...v, rules: tidy(v), types: v.types.map(x => ({ ...x, name: x.name.replace(/\s+/g, ' ').trim() })), marks: v.marks.map(x => ({ ...x, name: x.name.trim(), short: x.short.trim() })), jobs: v.jobs.map(x => ({ ...x, name: x.name.trim() })), tech: v.tech.trim(), sales: v.sales.trim(), works: v.works.map(x => ({ ...x, name: x.name.trim() })), fields: v.fields.map(x => ({ ...x, name: x.name.trim(), ...(x.options ? { options: x.options } : {}) })), steps: v.steps.map(x => ({ ...x, name: x.name.trim() })) });

/** Hai mục cùng tên trong một danh sách thì không phân biệt được khi chọn. Tên trùng có từ trước thì vẫn cho lưu. */
function twice(s: Settings, before: Settings): string {
  const lists = (x: Settings): [string, string[]][] => [
    ['Bộ phận', unitsOf(x).map(u => u.name)], ['Vai trò', allRoles(x).filter(y => !y.off).map(y => roleName(x, y.key))], ['Loại mốc', x.steps.filter(y => !y.off).map(y => y.name)],
    ['Giai đoạn', stagesOf(x).map(y => y[1])], ['Lý do chờ', waitsOf(x).filter(y => !y.off).map(y => y.name)], ['Thông tin thêm', x.fields.filter(y => !y.off).map(y => y.name)],
    ['Loại chấm công', openMarks(x).map(y => y.name)], ['Ký hiệu chấm công', openMarks(x).map(y => y.short)], ['Loại việc', tasksOf(x).filter(useOf).map(y => y.name)],
  ];
  const had = lists(before);
  for (const [i, [what, names]] of lists(s).entries()) {
    const name = names.find((n, k) => names.findIndex(m => nameKey(m) === nameKey(n)) < k);
    if (name && had[i][1].filter(n => nameKey(n) === nameKey(name)).length < 2) return `${what} “${name}” đang bị trùng tên.`;
  }
  return '';
}
/** Câu báo lỗi, rỗng là lưu được. `next` là kết quả của ready. */
export const wrongWith = (next: Settings, now: Settings) => shelved(next) || settingsError(next) || twice(next, now) || sameDays(next, now);
/** Loại hình mới trùng tên một loại đang ngừng dùng. */
function shelved(s: Settings): string {
  const name = s.types.find(x => !x.off && s.types.some(y => y.off && nameKey(y.name) === nameKey(x.name)))?.name;
  return name?.trim() ? `Loại hình “${name}” đã có trong mục Dùng lại. Chọn ở đó thay vì thêm mới.` : '';
}
/** Cùng một ngày lễ nhập hai lần. Cùng tên mà khác ngày thì được, như hai đợt nghỉ bù. */
function sameDays(s: Settings, before: Settings): string {
  const keys = (x: Settings) => (x.rules.holidays ?? []).map(h => [nameKey(h.name), h.from, h.to, !!h.yearly, !!h.lunar].join('|')), all = keys(s), had = keys(before);
  const at = all.findIndex((k, i) => all.indexOf(k) < i && had.filter(x => x === k).length < 2);
  return at < 0 ? '' : `Ngày lễ “${s.rules.holidays![at].name}” đang bị nhập hai lần.`;
}
/** Dòng cài đặt để ghi. Đổi cách tự chấm thì chỉ áp dụng từ hôm nay, không điền lại những ngày trước. */
export function sealed(next: Settings, now: Settings, places: Set<string>, today: string): Settings {
  const { auto } = next.rules;
  return settle(auto && !same(autoOf(next), autoOf(now)) ? { ...next, rules: { ...next.rules, auto: { ...auto, from: today } } } : next, now, places);
}
