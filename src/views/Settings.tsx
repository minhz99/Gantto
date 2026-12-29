import '../trips.css';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { same } from '../changes';
import { draftFor, keepDraft } from '../draft';
import { useKept } from '../kept';
import { moveTo } from '../order';
import { newId, updateSaying, useAccess, useStore } from '../store';
import { fromTemplate, TEMPLATES } from '../templates';
import { AUTO_CASES, AUTO_HOW, autoOf, BASES, BY_WORK, canDrop, relinkAuto, COLORS, dropTask, FIELD_KINDS, hueOf, markAt, markOfStep, marksOf, nameKey, openMarks, paint, retype, settingsError, settingsOf, setTask, settle, setUse, stepLook, tasksOf, typesOf, useOf, USES, usesOf, waitsOf, weekOf, worksOf, FIXED, AFTER, hasPart, NEAR, RECENT, PARTS, stagesOf, teamsOf, HELPERS, HOLIDAYS, holidayIn, holidaysOf, LOCK_MAX, OWN_TABS, allRoles, allStages, leadRoles, roleAt, roleName, roleUnit, setStage, STAFF_JOBS, stageAfter, stageName, usualCan, usualGoers, usualRoles, staffMay, tabOn, unitOf, unitsOf } from '../settings';
import { baseOf, canOf, stepUnits, unitRows, usualUnits } from '../units';
import { kindOf, STAGE, today } from '../logic';
import type { AutoCase, AutoDuty, AutoMarks, Base, DutyLock, Holiday, Mark, OwnField, OwnTab, Part as ProjectPart, ProjectType, Role, Rules, Settings as Values, Stage, StaffJob, Use, Wait, Work } from '../types';
import { ColorPick, DateInput, Field } from '../ui';
import { Picker } from './PeoplePicker';
import { AddRow, Drop, Grip, List } from './Rows';
import { Rights } from './Rights';

/** Mở lại biểu mẫu mỗi khi cài đặt đổi, để không ghi đè lên bản người khác vừa lưu. */
export function Settings() {
  const { db, user } = useStore();
  const access = useAccess();
  const now = settingsOf(db), at = JSON.stringify(now), draftKey = `${user?.id ?? ''} ${at}`;
  /** Bao nhiêu dự án đang có giá trị ở mục này. */
  const used = (key: string) => db.projects.filter(p => p.extra[key]).length;
  const places = useMemo(() => new Set(db.duties.map(d => d.place)), [db.duties]);
  /** Bao nhiêu dự án thuộc loại hình này. */
  const typed = (name: string) => db.projects.filter(p => typesOf(now, p.type).includes(name)).length;
  /** Việc tự đặt đang có trong lịch. */
  const worked = useMemo(() => new Set([...db.assignments.flatMap(a => a.work || []), ...db.trips.flatMap(t => t.works)]), [db.assignments, db.trips]);
  const waiting = (key: string) => db.projects.filter(p => p.waiting === key).length;
  const staffed = (key: string) => db.people.filter(p => unitOf(now, p) === key).length;
  /** Vai trò, giai đoạn, loại mốc đang có trong dự án thì chỉ ngừng dùng chứ không xoá. */
  const inUse = useMemo(() => new Set(db.projects.flatMap(p => [
    ...unitRows(now, p).filter(u => p.units.length || u.people.length).map(u => `vai ${u.key}`), `giai-doan ${setStage(now, p)}`, ...p.milestones.map(m => `moc ${kindOf(m)}`)])), [db.projects, now]);
  // Nằm ngoài biểu mẫu để lưu xong vẫn ở nguyên phần đang sửa.
  const [part, setPart] = useKept<Part>('cai-dat/phan', 'chung');
  return access.admin && <>
    <div className="tools"><div className="seg" role="group" aria-label="Phần cài đặt">
      {(Object.entries(PARTS_OF) as [Part, string][]).map(([k, label]) => <button type="button" key={k} aria-pressed={k === part} onClick={() => setPart(k)}>{label}</button>)}
    </div></div>
    <Form key={at} fresh={!db.projects.length} {...{ draftKey, now, used, typed, places, worked, waiting, staffed, inUse, part, setPart }} />
  </>;
}

type Part = 'chung' | 'du-an' | 'moc' | 'lich';
const PARTS_OF: Record<Part, string> = { chung: 'Chung', 'du-an': 'Dự án', moc: 'Mốc và giai đoạn', lich: 'Lịch và chấm công' };
const DAYS = [1, 2, 3, 4, 5, 6, 0];

/** Chỉ ghi những gì khác mặc định. */
function tidy(v: Values): Rules {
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

/** Hai mục cùng tên trong một danh sách thì không phân biệt được khi chọn. Tên trùng có từ trước thì vẫn cho lưu. */
function twice(s: Values, before: Values): string {
  const lists = (x: Values): [string, string[]][] => [
    ['Bộ phận', unitsOf(x).map(u => u.name)], ['Vai trò', allRoles(x).filter(y => !y.off).map(y => roleName(x, y.key))], ['Loại mốc', x.steps.filter(y => !y.off).map(y => y.name)],
    ['Giai đoạn', stagesOf(x).map(y => y[1])], ['Lý do chờ', waitsOf(x).filter(y => !y.off).map(y => y.name)], ['Thông tin thêm', x.fields.filter(y => !y.off).map(y => y.name)],
    ['Loại chấm công', openMarks(x).map(y => y.name)], ['Loại việc', tasksOf(x).filter(useOf).map(y => y.name)],
  ];
  const had = lists(before);
  for (const [i, [what, names]] of lists(s).entries()) {
    const name = names.find((n, k) => names.findIndex(m => nameKey(m) === nameKey(n)) < k);
    if (name && had[i][1].filter(n => nameKey(n) === nameKey(name)).length < 2) return `${what} “${name}” đang bị trùng tên.`;
  }
  return '';
}

/** `places` là các loại chấm công đang có trong bảng chấm công. */
function Form({ now, draftKey, fresh, used, typed, places, worked, waiting, staffed, inUse, part, setPart }: {
  /** Công ty chưa có dự án nào thì chọn được bộ cài đặt mẫu. */
  fresh: boolean; draftKey: string;
  now: Values; used: (key: string) => number; typed: (name: string) => number; places: Set<string>; worked: Set<string>;
  waiting: (key: string) => number; staffed: (key: string) => number; inUse: Set<string>; part: Part; setPart: (p: Part) => void;
}) {
  const [v, setV] = useState(() => draftFor(draftKey) ?? now);
  /** Các loại mốc đang mở phần chi tiết. */
  const [wide, setWide] = useState<string[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState('');
  const jumping = useRef(false);
  const set = (part: Partial<Values>) => { setV({ ...v, ...part }); setError(''); };
  const step = (i: number, part: Partial<Values['steps'][number]>) => set({ steps: v.steps.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const r = v.rules, rule = (part: Partial<Rules>, more: Partial<Values> = {}) => set({ ...more, rules: { ...r, ...part } });
  const roles = allRoles(v), leads = leadRoles(v), punches = tabOn(v, 'cham-cong'), one = (x: Role) => ({ id: x.key, name: roleName(v, x.key) || '…' });
  const waits = waitsOf(v), teams = teamsOf(v), units = unitsOf(v), holidays = holidaysOf(v), year = Number(today().slice(0, 4));
  /** Máy bản cũ biết vai trò kinh doanh, hỗ trợ có dùng hay không qua `hide`. */
  const hideFor = (list: Role[]): ProjectPart[] => {
    const at = { ...v, rules: { ...r, roles: list } };
    return [...(r.hide ?? []).filter(k => k !== 'banhang' && k !== 'hotro'), ...(leadRoles(at).some(x => baseOf(at, x.key) === 'KD') ? [] : ['banhang' as const]), ...(list.some(x => x.key === HELPERS && !x.off) ? [] : ['hotro' as const])];
  };
  const setRoles = (list: Role[], more?: Partial<Values>) => rule({ roles: list, hide: hideFor(list) }, more);
  const setRole = (x: Role, part: Partial<Role>) => setRoles(roles.map(y => (y === x ? { ...x, ...part } : y)));
  /** Đổi `key` của một vai trò trong các mốc, không có `to` là bỏ. */
  const relink = (key: string, to?: string): Values['steps'] => v.steps.map(x => {
    const swap = (list?: string[]) => list?.flatMap(k => (k !== key ? [k] : to ? [to] : [])), who = swap(x.who);
    return x.units?.includes(key) || x.who?.includes(key) ? { ...x, units: swap(x.units), who: who?.length ? who : undefined } : x;
  });
  /** Đổi bộ phận thì thành vai trò khác. Vai trò đầu tiên của một bộ phận mang `key` của bộ phận đó. */
  const moveRole = (x: Role, unit: string) => {
    const { unit: _, ...rest } = x, key = unit && !roles.some(y => y.key === unit) ? unit : newId('v');
    setRoles(roles.map(y => (y === x ? { ...rest, key, ...(key === unit ? {} : { unit }), ...(unit || x.name ? {} : { name: '' }) } : y)), { steps: relink(x.key, key) });
  };
  const dropRole = (x: Role) => setRoles(roles.filter(y => y !== x), { steps: relink(x.key) });
  /** Xoá bộ phận thì vai trò của bộ phận đó cũng thôi, dự án đang dùng thì vẫn giữ tên. */
  const dropUnit = (key: string) => {
    const list = roles.flatMap(x => (x.key === HELPERS || roleUnit(v, x.key) !== key ? [x] : inUse.has(`vai ${x.key}`) ? [{ ...x, name: roleName(v, x.key), off: true }] : []));
    rule({ ...(key === 'KT' || key === 'KD' ? { gone: [...(r.gone ?? []), key] } : { teams: teams.filter(t => t.key !== key) }), ...(same(list, roles) ? {} : { roles: list, hide: hideFor(list) }) });
  };
  const allow = (k: StaffJob, on: boolean) => rule({ deny: on ? r.deny?.filter(x => x !== k) : [...(r.deny ?? []), k] });
  const stage = (k: Stage, part: { name?: string; off?: boolean }) => rule({ stages: { ...r.stages, [k]: { ...r.stages?.[k], ...part } } });
  const phases = r.phases ?? [], stages = allStages(v), setPhase = (k: string, part: Partial<Wait>) => rule({ phases: phases.map(x => (x.key === k ? { ...x, ...part } : x)) });
  const works = worksOf(v), setWorks = (list: Work[]) => set({ works: list });
  /** Nhân viên không được tự chấm công thì cũng không tự chấm khi mở máy. */
  const autoHows = (['plan', 'open'] as const).filter(how => how === 'plan' || staffMay(v, 'cong'));
  const marks = marksOf(v), live = openMarks(v), setMark = (m: Mark, part: Partial<Mark>) => set({ marks: marks.map(x => (x === m ? { ...m, ...part } : x)) });
  const marked = useMemo(() => new Set([...places].map(p => markAt(now, p).key)), [places, now]);
  const setType = (t: ProjectType, part: Partial<ProjectType>) => set({ types: v.types.map(x => (x === t ? { ...t, ...part } : x)) });
  const all = tasksOf(v), tasks = all.filter(useOf), dropped = all.filter(t => !useOf(t));
  /** Bỏ hoặc ngừng một loại thì mốc và việc đang gán loại đó chuyển sang loại cùng nhóm. */
  const retire = (m: Mark, next: Mark[]) => {
    const spare = next.find(x => x.base === m.base && !x.off && x.key !== m.key)?.key;
    const link = <T extends { mark?: string }>(x: T): T => { if (x.mark !== m.key) return x; const { mark: _, ...rest } = x; return (spare ? { ...rest, mark: spare } : rest) as T; };
    set({ ...(r.auto ? { rules: { ...r, auto: relinkAuto(r.auto, k => (k === m.key ? spare ?? '' : k)) } } : {}), marks: next, steps: v.steps.map(link), works: v.works.map(link), jobs: v.jobs.map(link) });
  };
  /** Chọn loại công tự chấm. Chưa chấm trường hợp nào thì bỏ hẳn cột đó. */
  const setAuto = (how: 'plan' | 'open', k: AutoCase, mark: string) => {
    const { [k]: _, ...rest } = r.auto?.[how] ?? {}, own: AutoMarks = mark ? { ...rest, [k]: mark } : rest, { [how]: __, ...other } = r.auto ?? { from: today() };
    rule({ auto: { ...other, ...(Object.keys(own).length ? { [how]: own } : {}) } as AutoDuty });
  };
  const field = (i: number, part: Partial<OwnField>) => set({ fields: v.fields.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const shift = <T extends { key: string }>(list: T[], key: string, to: string) => moveTo(list, x => x.key, key, to);
  const next: Values = { ...v, rules: tidy(v), types: v.types.map(x => ({ ...x, name: x.name.replace(/\s+/g, ' ').trim() })), marks: v.marks.map(x => ({ ...x, name: x.name.trim(), short: x.short.trim() })), jobs: v.jobs.map(x => ({ ...x, name: x.name.trim() })), tech: v.tech.trim(), sales: v.sales.trim(), works: v.works.map(x => ({ ...x, name: x.name.trim() })), fields: v.fields.map(x => ({ ...x, name: x.name.trim(), ...(x.options ? { options: x.options } : {}) })), steps: v.steps.map(x => ({ ...x, name: x.name.trim() })) };
  const dirty = !same(next, now);
  useEffect(() => { keepDraft(draftKey, dirty ? v : null); }, [v, dirty, draftKey]);
  useEffect(() => {
    const f = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      if (dirty) form.current?.requestSubmit();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [dirty]);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const wrong = settingsError(next) || twice(next, now);
    if (wrong) return setError(wrong);
    // Đổi cách tự chấm thì chỉ áp dụng từ hôm nay, không điền lại những ngày trước.
    const { auto } = next.rules, fresh = auto && !same(autoOf(next), autoOf(now)) ? { ...next, rules: { ...next.rules, auto: { ...auto, from: today() } } } : next;
    updateSaying('Đã lưu cài đặt', d => ({ ...d, settings: [settle(fresh, now, places)], projects: retype(d.projects, now, next) }));
  };
  /** Enter ở tên của một dòng thì thêm dòng tiếp theo, không lưu cả trang. */
  const onEnter = (e: KeyboardEvent) => {
    const el = e.target;
    if (e.key !== 'Enter' || !(el instanceof HTMLInputElement) || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (el.dataset.name !== undefined && el.value.trim()) el.closest('section')?.querySelector<HTMLButtonElement>('[data-add]')?.click();
  };
  return (
    <form className="settings" ref={form} data-unsaved={dirty || undefined} onKeyDown={onEnter} onSubmit={save} onInvalidCapture={e => {
      // Ô chưa đúng có thể nằm ở phần đang ẩn: mở phần đó ra rồi mới báo.
      const el = e.target as HTMLInputElement, at = el.closest<HTMLElement>('[data-part]')?.dataset.part as Part | undefined;
      if (!at || jumping.current) return;
      jumping.current = true;
      setTimeout(() => { jumping.current = false; if (at !== part) el.reportValidity(); }, 50);
      setPart(at);
    }}>
      <div className="settings-part" data-part="chung" hidden={part !== 'chung'}>
      {fresh && <section className="panel wide">
        <h2>Bộ cài đặt mẫu</h2>
        <div className="row">{TEMPLATES.map(t => <button type="button" key={t.key} onClick={() => set(fromTemplate(v, t))}>{t.name}</button>)}</div>
      </section>}
      <section className="panel">
        <h2>Bộ phận</h2>
        <ul className="own-steps teams">{units.map(u => {
          const n = staffed(u.key), at = teams.findIndex(t => t.key === u.key);
          return (
            <li key={u.key} data-key={u.key}>
              <input data-name required maxLength={at < 0 ? 40 : 60} aria-label="Tên bộ phận" value={u.name} onChange={e => (at < 0 ? set({ [u.key === 'KT' ? 'tech' : 'sales']: e.target.value }) : rule({ teams: teams.map((t, i) => (i === at ? { ...t, name: e.target.value } : t)) }))} />
              <span className="count">{n > 0 && `${n} người`}</span>
              <button type="button" className="danger" aria-label={`Xoá bộ phận ${u.name}`} title={n ? 'Đang có người' : 'Xoá bộ phận'} disabled={n > 0 || units.length < 2} onClick={() => dropUnit(u.key)}>✕</button>
            </li>
          );
        })}</ul>
        <AddRow label="Thêm bộ phận" disabled={teams.length >= 50} onAdd={() => rule({ teams: [...teams, { key: newId('b'), name: '', base: 'KT' }] })} />
      </section>
      <section className="panel">
        <h2>Thẻ đang dùng</h2>
        <div className="checks">{(Object.entries(OWN_TABS) as [OwnTab, string][]).map(([k, name]) => (
          <label key={k} className="check"><input type="checkbox" checked={tabOn(v, k)} onChange={e => rule({ tabsOff: e.target.checked ? r.tabsOff?.filter(x => x !== k) : [...(r.tabsOff ?? []), k] })} />{name}</label>
        ))}</div>
      </section>
      <section className="panel wide">
        <h2>Ngày làm việc</h2>
        <div className="seg" role="group" aria-label="Ngày làm việc trong tuần">{DAYS.map(n => {
          const week = weekOf(v), on = week.includes(n);
          return <button type="button" key={n} aria-pressed={on} disabled={on && week.length === 1} onClick={() => rule({ week: on ? week.filter(x => x !== n) : [...week, n] })}>{n ? `Thứ ${n + 1}` : 'Chủ nhật'}</button>;
        })}</div>
      </section>
      <section className="panel wide">
        <h2>Ngày lễ</h2>
        {holidays.length > 0 && <List className="holidays" heads={['Tên', 'Từ ngày', 'Đến ngày', 'Lặp lại']}>{holidays.map(x => {
          // Lễ lặp lại hiện ngày của năm nay.
          const at = holidayIn(x, year), put = (part: Partial<Holiday>) => rule({ holidays: holidays.map(y => (y === x ? { ...x, ...part } : y)) });
          return (
            <li key={x.key} data-key={x.key}>
              <input data-name required maxLength={60} aria-label="Tên ngày lễ" value={x.name} onChange={e => put({ name: e.target.value })} />
              <DateInput required value={at.from} onChange={d => d && put({ from: d, to: at.to < d ? d : at.to })} />
              <DateInput required min={at.from} value={at.to} onChange={d => d && put({ from: at.from, to: d })} />
              <select aria-label={`Lặp lại ${x.name}`} value={x.lunar ? 'am' : x.yearly ? 'duong' : ''} onChange={e => { const { lunar: _, ...rest } = x, how = e.target.value; rule({ holidays: holidays.map(y => (y === x ? { ...rest, from: at.from, to: at.to, yearly: how === 'duong', ...(how === 'am' ? { lunar: true } : {}) } : y)) }); }}><option value="">Một lần</option><option value="duong">Hằng năm</option><option value="am">Hằng năm, âm lịch</option></select>
              <button type="button" className="danger" aria-label={`Xoá ngày lễ ${x.name}`} title="Xoá ngày lễ" onClick={() => rule({ holidays: holidays.filter(y => y !== x) })}>✕</button>
            </li>
          );
        })}</List>}
        <AddRow label="Thêm ngày lễ" disabled={holidays.length >= 200} onAdd={() => rule({ holidays: [...holidays, { key: newId('n'), name: '', from: today(), to: today(), yearly: false }] })} off={HOLIDAYS.filter(x => !holidays.some(y => y.key === x.key))} onBack={key => rule({ holidays: [...holidays, ...HOLIDAYS.filter(x => x.key === key)] })} />
      </section>
      </div>
      <div className="settings-part" data-part="du-an" hidden={part !== 'du-an'}>
      <section className="panel wide">
        <h2>Vai trò trong dự án</h2>
        <List className="roles" heads={['', 'Tên', 'Bộ phận', 'Số người', 'Nhắc việc']}>{roles.filter(x => !x.off).map(x => {
          const name = roleName(v, x.key), help = x.key === HELPERS, unit = roleUnit(v, x.key), used = inUse.has(`vai ${x.key}`), last = !help && leads.length < 2;
          return (
            <li key={x.key} data-key={x.key}>
              <Grip name={name} onMove={to => setRoles(shift(roles, x.key, to))} />
              <input data-name required={unit === '' && !help} maxLength={40} aria-label="Tên vai trò" placeholder={roleName({ ...v, rules: { ...r, roles: roles.map(y => (y === x ? { ...x, name: undefined } : y)) } }, x.key)} value={x.name ?? name} onChange={e => setRole(x, { name: e.target.value })} />
              <select aria-label={`Bộ phận của ${name}`} value={unit} disabled={help || used} onChange={e => moveRole(x, e.target.value)}><option value="">Mọi bộ phận</option>{units.map(u => <option key={u.key} value={u.key}>{u.name || '…'}</option>)}{unit && !units.some(u => u.key === unit) && <option value={unit}>Bộ phận đã bỏ</option>}</select>
              {help ? <span className="blank" /> : <input required type="number" min={1} max={20} step={1} aria-label={`Số người của ${name}`} value={x.n || ''} onChange={e => setRole(x, { n: Math.trunc(Number(e.target.value)) })} />}
              <label className="check"><input type="checkbox" aria-label={`${name} được nhắc việc`} checked={!x.quiet} onChange={e => setRole(x, { quiet: !e.target.checked })} /><span className="narrow">Nhắc việc</span></label>
              <Drop name={name} what="vai trò" keep={used || help} disabled={last} onOff={() => setRole(x, { off: true })} onDrop={() => dropRole(x)} />
            </li>
          );
        })}</List>
        <AddRow label="Thêm vai trò" disabled={roles.length >= 50} onAdd={() => setRoles([...roles, { key: newId('v'), name: '', unit: '', n: 1 }])} off={roles.filter(x => x.off).map(x => ({ key: x.key, name: roleName(v, x.key) }))} onBack={key => setRoles(roles.map(x => (x.key === key ? { ...x, off: false } : x)))} />
      </section>
      <section className="panel wide">
        <h2>Quyền dự án</h2>
        <div className="grid">
          <Field label="Quyền xem của dự án mới"><select value={r.closed ? '1' : ''} onChange={e => rule({ closed: !!e.target.value })}><option value="">Mọi nhân viên đều xem được</option><option value="1">Chỉ người liên quan</option></select></Field>
        </div>
        <Rights rows={roles.filter(x => !x.off).map(x => ({ key: x.key, name: roleName(v, x.key), can: canOf(v, null, x.key) }))} onChange={(key, can) => setRoles(roles.map(y => (y.key === key ? { ...y, can } : y)))} />
      </section>
      <section className="panel">
        <h2>Loại hình dự án</h2>
        {v.types.length > 0 && <ul className="own-steps kinds">{v.types.map(x => {
          if (x.off) return null;
          const old = now.types.find(t => t.key === x.key), n = old ? typed(old.name) : 0;
          return (
            <li key={x.key} data-key={x.key}>
              <Grip name={x.name} onMove={to => set({ types: shift(v.types, x.key, to) })} />
              <input data-name required maxLength={60} pattern="[^+]*" aria-label="Tên loại hình" value={x.name} onChange={e => setType(x, { name: e.target.value })} />
              <span className="count">{n > 0 && `${n} dự án`}</span>
              <Drop name={x.name} what="loại hình" keep={n > 0} onOff={() => setType(x, { off: true })} onDrop={() => set({ types: v.types.filter(y => y !== x), steps: v.steps.map(y => (y.types?.includes(x.key) ? { ...y, types: y.types.filter(k => k !== x.key) } : y)) })} />
            </li>
          );
        })}</ul>}
        <AddRow label="Thêm loại hình" disabled={v.types.length >= 50} onAdd={() => set({ types: [...v.types, { key: newId('h'), name: '' }] })} off={v.types.filter(x => x.off)} onBack={key => set({ types: v.types.map(x => (x.key === key ? { ...x, off: false } : x)) })} />
      </section>
      <section className="panel">
        <h2>Thông tin thêm của dự án</h2>
        {v.fields.length > 0 && <ul className="own-steps fields">{v.fields.map((x, i) => {
          const n = used(x.key);
          if (x.off) return null;
          return (
            <li key={x.key} data-key={x.key}>
              <Grip name={x.name} onMove={to => set({ fields: shift(v.fields, x.key, to) })} />
              <input data-name required maxLength={100} aria-label="Tên mục" value={x.name} onChange={e => field(i, { name: e.target.value })} />
              <select aria-label={`Kiểu của mục ${x.name}`} value={x.options ? 'chon' : x.kind} onChange={e => field(i, e.target.value === 'chon' ? { kind: 'chu', options: [] } : { kind: e.target.value as OwnField['kind'], options: undefined })}>{Object.entries(FIELD_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}<option value="chon">Danh sách chọn</option></select>
              <Drop name={x.name} what="mục" keep={n > 0} onOff={() => field(i, { off: true })} onDrop={() => set({ fields: v.fields.filter(y => y !== x) })} />
              {x.options && <Options label={`Các lựa chọn của ${x.name}`} value={x.options} onChange={options => field(i, { options })} />}
            </li>
          );
        })}</ul>}
        <AddRow label="Thêm mục" disabled={v.fields.length >= 50} onAdd={() => set({ fields: [...v.fields, { key: newId('t'), name: '', kind: 'chu' }] })} off={v.fields.filter(x => x.off)} onBack={key => set({ fields: v.fields.map(x => (x.key === key ? { ...x, off: undefined } : x)) })} />
      </section>
      {hasPart(v, 'cho') && <section className="panel">
        <h2>Lý do chờ</h2>
        {waits.length > 0 && <ul className="own-steps waits">{waits.filter(x => !x.off).map(x => {
          const put = (part: Partial<Wait>) => rule({ waits: waits.map(y => (y === x ? { ...x, ...part } : y)) });
          return (
            <li key={x.key} data-key={x.key}>
              <Grip name={x.name} onMove={to => rule({ waits: shift(waits, x.key, to) })} />
              <input data-name required maxLength={60} aria-label="Lý do chờ" value={x.name} onChange={e => put({ name: e.target.value })} />
              <Drop name={x.name} what="lý do" keep={waiting(x.key) > 0} onOff={() => put({ off: true })} onDrop={() => rule({ waits: waits.filter(y => y !== x) })} />
            </li>
          );
        })}</ul>}
        <AddRow label="Thêm lý do" disabled={waits.length >= 20} onAdd={() => rule({ waits: [...waits, { key: newId('w'), name: '' }] })} off={waits.filter(x => x.off)} onBack={key => rule({ waits: waits.map(x => (x.key === key ? { ...x, off: false } : x)) })} />
      </section>}
      <section className="panel">
        <h2>Biểu mẫu dự án</h2>
        <div className="checks">{(Object.entries(PARTS) as [ProjectPart, string][]).filter(([k]) => k !== 'banhang' && k !== 'hotro').map(([k, name]) => (
          <label key={k} className="check"><input type="checkbox" checked={hasPart(v, k)} onChange={e => rule({ hide: e.target.checked ? r.hide?.filter(x => x !== k) : [...(r.hide ?? []), k] })} />{name}</label>
        ))}</div>
      </section>
      <section className="panel wide">
        <h2>Theo dõi</h2>
        <div className="grid">
          <Field label="Báo sắp đến hạn trước (ngày)"><input required type="number" min={1} max={90} step={1} value={r.near ?? NEAR} onChange={e => rule({ near: Math.trunc(Number(e.target.value)) })} /></Field>
          <div className="grid">
            <label className="check"><input type="checkbox" checked={v.max > 0} onChange={e => set({ max: e.target.checked ? 6 : 0 })} />Giới hạn số dự án mỗi người</label>
            {v.max > 0 && <Field label="Số dự án tối đa"><input required type="number" min={1} max={999} step={1} value={v.max} onChange={e => set({ max: Math.max(1, Math.trunc(Number(e.target.value)) || 1) })} /></Field>}
          </div>
        </div>
      </section>
      </div>
      <div className="settings-part" data-part="moc" hidden={part !== 'moc'}>
      <section className="panel wide">
        <h2>Loại mốc</h2>
        <List className="types" heads={['', 'Tên', 'Màu', 'Kéo dài', 'Chấm công', 'Phụ trách']}>{v.steps.map((x, i) => {
          if (x.off) return null;
          const open = wide.includes(x.key), more = !!x.who || !!x.types?.length || !!stageAfter(v, x);
          return (
            <li key={x.key} data-key={x.key}>
              <Grip name={x.name} onMove={to => set({ steps: shift(v.steps, x.key, to) })} />
              <input data-name required maxLength={100} aria-label="Tên mốc" value={x.name} onChange={e => step(i, { name: e.target.value })} />
              <ColorPick label={`Màu của mốc ${x.name}`} value={stepLook(v, x).color} onChange={n => step(i, paint(n))} />
              <select aria-label={`Kiểu của mốc ${x.name}`} value={x.range ? 'range' : 'day'} onChange={e => step(i, { range: e.target.value === 'range' })}><option value="day">Một ngày</option><option value="range">Nhiều ngày</option></select>
              <MarkSelect label={`Chấm công của mốc ${x.name}`} list={live} value={markOfStep(v, x)?.key ?? ''} none="Không lên lịch" onChange={mark => step(i, { mark })} />
              <Picker label={`Vai trò phụ trách mốc ${x.name}`} none="Mọi vai trò" options={leads.map(one)} value={stepUnits(v, x).filter(k => leads.some(y => y.key === k))} onChange={list => step(i, { units: same([...list].sort(), usualUnits(v, x.key).filter(k => leads.some(y => y.key === k)).sort()) ? undefined : list })} />
              <button type="button" className="more" aria-expanded={open} aria-label={`Chi tiết mốc ${x.name}`} onClick={() => setWide(open ? wide.filter(k => k !== x.key) : [...wide, x.key])}>Chi tiết{more && !open && <i aria-label="đã đặt" />}</button>
              <Drop name={x.name} what="mốc" keep={inUse.has(`moc ${x.key}`)} onOff={() => step(i, { off: true })} onDrop={() => set({ steps: v.steps.filter(y => y !== x) })} />
              {open && <div className="details">
                {markOfStep(v, x) && <Picker label="Người tham gia" none="Chưa chọn ai" options={roles.filter(y => !y.off).map(one)} value={(x.who ?? usualGoers(v)).filter(k => !roleAt(v, k).off)} onChange={ids => ids.length && step(i, { who: same([...ids].sort(), usualGoers(v).filter(k => !roleAt(v, k).off).sort()) ? undefined : ids })} />}
                {v.types.length > 0 && <Picker label="Loại hình dự án" none="Mọi loại hình" options={v.types.filter(t => !t.off || x.types?.includes(t.key)).map(t => ({ id: t.key, name: t.name || '…' }))} value={x.types ?? []} onChange={types => step(i, { types: types.length ? types : undefined })} />}
                <Field label="Xong thì sang giai đoạn"><select value={stageAfter(v, x)} onChange={e => { const k = e.target.value, own = phases.some(y => y.key === k); step(i, { stage: own ? 'lam' : (k || undefined) as Stage | undefined, phase: own ? k : undefined }); }}><option value="">Không đổi</option>{stagesOf(v, stageAfter(v, x)).filter(([k]) => AFTER.includes(k as Stage) || phases.some(y => y.key === k)).map(([k, name]) => <option key={k} value={k}>{name || '…'}</option>)}</select></Field>
              </div>}
            </li>
          );
        })}</List>
        <AddRow label="Thêm loại mốc" disabled={v.steps.length >= 30} onAdd={() => set({ steps: [...v.steps, { key: newId('m'), name: '', range: false, mark: '', color: v.steps.length % COLORS.length + 1 }] })} off={v.steps.filter(x => x.off)} onBack={key => set({ steps: v.steps.map(x => (x.key === key ? { ...x, off: undefined } : x)) })} />
      </section>
      <section className="panel wide">
        <h2>Giai đoạn</h2>
        <ul className="own-steps waits">{stages.map(k => {
          const own = phases.find(x => x.key === k), name = own ? own.name : stageName(v, k), off = own ? !!own.off : !!r.stages?.[k as Stage]?.off, fixed = k === 'sap' || k === 'xong';
          if (off) return null;
          return (
            <li key={k} data-key={fixed ? undefined : k}>
              {fixed ? <span /> : <Grip name={name} onMove={to => rule({ stageOrder: moveTo(stages, x => x, k, to) })} />}
              <input data-name required maxLength={40} aria-label={own ? 'Tên giai đoạn' : `Tên giai đoạn ${STAGE[k as Stage]}`} value={name} onChange={e => (own ? setPhase(k, { name: e.target.value }) : stage(k as Stage, { name: e.target.value }))} />
              {FIXED.includes(k as Stage) ? <span /> : <Drop name={name} what="giai đoạn" keep={!own || inUse.has(`giai-doan ${k}`)} onOff={() => (own ? setPhase(k, { off: true }) : stage(k as Stage, { off: true }))}
                onDrop={() => rule({ phases: phases.filter(x => x.key !== k) }, { steps: v.steps.map(x => (x.phase === k ? { ...x, stage: undefined, phase: undefined } : x)) })} />}
            </li>
          );
        })}</ul>
        <AddRow label="Thêm giai đoạn" disabled={phases.length >= 20} onAdd={() => { const key = newId('g'); rule({ phases: [...phases, { key, name: '' }], stageOrder: [...stages.slice(0, -1), key, 'xong'] }); }}
          off={stages.filter(k => !stagesOf(v).some(([x]) => x === k)).map(key => ({ key, name: stageName(v, key) }))} onBack={k => (phases.some(x => x.key === k) ? setPhase(k, { off: false }) : stage(k as Stage, { off: false }))} />
      </section>
      </div>
      <div className="settings-part" data-part="lich" hidden={part !== 'lich'}>
      <section className="panel wide">
        <h2>Loại việc</h2>
        <List className="works" heads={['', 'Tên', 'Dùng cho', 'Chấm công', 'Màu']}>{tasks.map(x => (
          <li key={x.key} data-key={x.work && x.key}>
            {x.work ? <Grip name={x.name} onMove={to => setWorks(shift(works, x.key, to))} /> : <span />}
            <input data-name required maxLength={60} aria-label="Tên loại việc" value={x.name} onChange={e => set(setTask(v, x, { name: e.target.value }))} />
            <select aria-label={`Nơi dùng ${x.name}`} value={useOf(x)} disabled={usesOf(v, x).length < 2} onChange={e => set(setUse(v, x, e.target.value as Use))}>{usesOf(v, x).map(u => <option key={u} value={u}>{USES[u]}</option>)}</select>
            <MarkSelect label={`Chấm công của ${x.name}`} list={live} off={x.key === 'nghi'} value={x.mark} onChange={mark => set(setTask(v, x, { mark }))} />
            {x.work ? <ColorPick label={`Màu của ${x.name}`} value={hueOf(x.work)} onChange={n => setWorks(works.map(y => (y.key === x.key ? { ...y, ...paint(n) } : y)))} /> : <span />}
            <button type="button" className="danger" aria-label={`Xoá loại việc ${x.name}`} title="Xoá loại việc" disabled={!canDrop(v, x)} onClick={() => set(dropTask(v, x, worked.has(x.key)))}>✕</button>
          </li>
        ))}</List>
        <AddRow label="Thêm loại việc" disabled={works.length >= 20} onAdd={() => setWorks([...works, { key: newId('v'), name: '', color: works.length % COLORS.length + 1, use: 'ca-hai' }])}
          off={dropped} onBack={key => { const t = dropped.find(x => x.key === key); if (t) set(setUse(v, t, t.job ? 'ngay' : 'ca-hai')); }} />
      </section>
      <section className="panel wide">
        <h2>Danh sách chuyến</h2>
        <div className="grid"><Field label="Hiện chuyến đã thực hiện trong (ngày)"><input required type="number" min={1} max={365} step={1} value={r.recent ?? RECENT} onChange={e => rule({ recent: Math.trunc(Number(e.target.value)) })} /></Field></div>
      </section>
      <section className="panel wide">
        <h2>Loại chấm công</h2>
        <List className="marks" heads={['', 'Tên', 'Ký hiệu', 'Nhóm', 'Công một ngày', 'Công một buổi thứ 7']}>{live.map(m => (
          <li key={m.key} data-key={m.key}>
            <Grip name={m.name} onMove={to => set({ marks: shift(marks, m.key, to) })} />
            <input data-name required maxLength={40} aria-label="Tên loại chấm công" value={m.name} onChange={e => setMark(m, { name: e.target.value })} />
            <input required maxLength={4} aria-label={`Ký hiệu của ${m.name}`} value={m.short} onChange={e => setMark(m, { short: e.target.value })} />
            <select aria-label={`Nhóm của ${m.name}`} value={m.base} onChange={e => setMark(m, { base: e.target.value as Base })}>{Object.entries(BASES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
            <Amount label={`Công một ngày ${m.name}`} value={m.day} onChange={day => setMark(m, { day })} />
            <Amount label={`Công một buổi thứ 7 ${m.name}`} value={m.sat} onChange={sat => setMark(m, { sat })} />
            <Drop name={m.name} what="loại chấm công" keep={marked.has(m.key)} onOff={() => retire(m, marks.map(x => (x === m ? { ...m, off: true } : x)))} onDrop={() => retire(m, marks.filter(x => x !== m))} />
          </li>
        ))}</List>
        <AddRow label="Thêm loại chấm công" disabled={marks.length >= 30} onAdd={() => { const like = live.find(m => m.base === 'lam'); set({ marks: [...marks, { key: newId('l'), name: '', short: '', base: 'lam', day: like?.day ?? 1, sat: like?.sat ?? 0.5 }] }); }} off={marks.filter(m => m.off)} onBack={key => set({ marks: marks.map(x => (x.key === key ? { ...x, off: false } : x)) })} />
      </section>
      {punches && <section className="panel wide">
        <h2>Quyền chấm công</h2>
        <div className="stack">
          <label className="check"><input type="checkbox" checked={staffMay(v, 'cong')} onChange={e => allow('cong', e.target.checked)} />{STAFF_JOBS.cong}</label>
          <label className="check"><input type="checkbox" checked={!!r.openDuties} onChange={e => rule({ openDuties: e.target.checked })} />Xem chấm công của nhau</label>
        </div>
        {staffMay(v, 'cong') && <div className="grid">
          <Field label="Khoá công của nhân viên"><select value={r.lock?.by ?? ''} onChange={e => { const by = e.target.value as DutyLock['by'] | ''; rule({ lock: by ? { by, n: by === 'ngay' ? 7 : 5 } : undefined }); }}><option value="">Không khoá</option><option value="ngay">Sau một số ngày</option><option value="thang">Chốt theo tháng</option></select></Field>
          {r.lock && <Field label={r.lock.by === 'ngay' ? 'Khoá công cũ hơn (ngày)' : 'Khoá công tháng trước từ ngày'}><input required type="number" min={1} max={LOCK_MAX[r.lock.by]} step={1} value={r.lock.n || ''} onChange={e => rule({ lock: { ...r.lock!, n: Math.trunc(Number(e.target.value)) } })} /></Field>}
        </div>}
      </section>}
      {punches && <section className="panel wide">
        <h2>Tự động chấm công</h2>
        <table className="auto-duty">
          <thead><tr><td />{autoHows.map(how => <th key={how} scope="col">{AUTO_HOW[how].name}</th>)}</tr></thead>
          <tbody>{(Object.entries(AUTO_CASES) as [AutoCase, string][]).filter(([k]) => autoHows.some(how => AUTO_HOW[how].cases.includes(k))).map(([k, name]) => (
            <tr key={k}><th scope="row">{name}</th>{autoHows.map(how => <td key={how} data-how={AUTO_HOW[how].name}>{AUTO_HOW[how].cases.includes(k) && (
              <select aria-label={`${name}, ${AUTO_HOW[how].name.toLowerCase()}`} value={r.auto?.[how]?.[k] ?? ''} onChange={e => setAuto(how, k, e.target.value)}>
                <option value="">Không tự chấm</option>
                {(k === 'di' || k === 'dile') && <option value={BY_WORK}>Theo loại việc</option>}
                {live.map(m => <option key={m.key} value={m.key}>{m.name || '…'}</option>)}
              </select>
            )}</td>)}</tr>
          ))}</tbody>
        </table>
      </section>}
      </div>
      {dirty && <div className="save-row">
        {error && <p className="warn" role="alert">{error}</p>}
        <button type="button" onClick={() => { setV(now); setError(''); }}>Bỏ thay đổi</button>
        <button className="primary">Lưu cài đặt</button>
      </div>}
    </form>
  );
}

/** `off` là chọn trong các loại nghỉ, không thì trong các loại đi làm. */
const MarkSelect = ({ label, list, value, none, off = false, onChange }: { label: string; list: Mark[]; value: string; none?: string; off?: boolean; onChange: (key: string) => void }) => (
  <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
    {none && <option value="">{none}</option>}{list.filter(m => (m.base === 'nghi') === off).map(m => <option key={m.key} value={m.key}>{m.name || '…'}</option>)}
  </select>
);

/** Các lựa chọn, cách nhau bằng dấu phẩy. */
function Options({ label, value, onChange }: { label: string; value: string[]; onChange: (list: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  return <input required className="row" aria-label={label} placeholder="Lựa chọn 1, Lựa chọn 2" value={text} onChange={e => {
    setText(e.target.value);
    onChange([...new Set(e.target.value.split(',').map(x => x.trim()).filter(Boolean))]);
  }} />;
}

/** Nhận cả dấu phẩy và dấu chấm. */
function Amount({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value).replace('.', ','));
  return <input required aria-label={label} inputMode="decimal" pattern="\d{1,2}([.,]\d{1,3})?" value={text} onChange={e => {
    setText(e.target.value);
    const n = Number(e.target.value.trim().replace(',', '.'));
    if (e.target.value.trim() && Number.isFinite(n)) onChange(n);
  }} />;
}
