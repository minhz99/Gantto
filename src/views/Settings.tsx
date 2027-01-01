import '../trips.css';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { same } from '../changes';
import { dropPhase, dropRole, dropType, dropUnit, filled, keepUsed, moveRole, ready, retireMark, sealed, setAuto, usageOf, withRoles, wrongWith, type Usage } from '../company';
import { draftFor, keepDraft, sendDraft, useReturned } from '../draft';
import { useKept } from '../kept';
import { moveTo } from '../order';
import { newId, updateSaying, useAccess, useStore } from '../store';
import { fromTemplate, TEMPLATES } from '../templates';
import { AUTO_CASES, AUTO_HOW, BASES, BY_WORK, canDrop, COLORS, dropTask, FIELD_KINDS, hueOf, markAt, markOfStep, marksOf, openMarks, paint, retype, settingsOf, setTask, setUse, stepLook, tasksOf, useOf as placeOf, USES, usesOf, waitsOf, weekOf, worksOf, FIXED, AFTER, hasPart, NEAR, RECENT, PARTS, stagesOf, teamsOf, HELPERS, HOLIDAYS, holidayIn, holidaysOf, holidayWith, LOCK_MAX, OWN_TABS, allRoles, allStages, leadRoles, roleAt, roleName, roleUnit, STAFF_JOBS, stageAfter, stageName, usualGoers, staffMay, tabOn, unitsOf } from '../settings';
import { canOf, stepUnits, usualUnits } from '../units';
import { STAGE, today } from '../logic';
import type { AutoCase, Base, DutyLock, Holiday, Mark, OwnField, OwnTab, Part as ProjectPart, ProjectType, Role, Rules, Settings as Values, Stage, StaffJob, Use, Wait, Work } from '../types';
import { ColorPick, DateInput, dropRow, Field, swallowSecond } from '../ui';
import { Picker } from './PeoplePicker';
import { AddRow, Cell, Drop, Grip, List } from './Rows';
import { Rights } from './Rights';

/** Nội dung cài đặt, không kể thứ tự các mục trong một dòng: database trả về theo thứ tự khác lúc gửi. */
const textOf = (x: Values) => JSON.stringify(x, (_, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** Cài đặt đổi thì phần đang sửa dở được ghép vào bản mới, để không ghi đè lên bản nơi khác vừa lưu. */
export function Settings() {
  const { db, user } = useStore();
  const access = useAccess();
  const fresh = settingsOf(db), who = user?.id ?? '';
  const [now, setNow] = useState(fresh), at = textOf(now);
  if (fresh !== now && textOf(fresh) !== at) setNow(fresh);
  const usage = useMemo(() => usageOf(now, { projects: db.projects, people: db.people, places: db.duties.map(d => d.place), works: [...db.assignments.flatMap(a => a.work || []), ...db.trips.flatMap(t => t.works)] }),
    [now, db.projects, db.people, db.duties, db.assignments, db.trips]);
  // Nằm ngoài biểu mẫu để lưu xong vẫn ở nguyên phần đang sửa.
  const [part, setPart] = useKept<Part>('cai-dat/phan', 'chung');
  /** Bỏ thay đổi thì dựng lại cả biểu mẫu, vì có ô giữ riêng chữ đang gõ, như ô số công. */
  const [round, setRound] = useState(0);
  /** Năm đang hiện của những lễ lặp lại vừa được gõ ngày của năm khác. Lưu xong vẫn hiện đúng năm đã gõ. */
  const [years, setYears] = useState<Record<string, number>>({});
  return access.admin && <>
    <div className="tools"><div className="seg" role="group" aria-label="Phần cài đặt">
      {(Object.entries(PARTS_OF) as [Part, string][]).map(([k, label]) => <button type="button" key={k} aria-pressed={k === part} onClick={() => setPart(k)}>{label}</button>)}
    </div></div>
    <Form key={round} fresh={!db.projects.length} onReset={() => { keepDraft(null); setRound(round + 1); setYears({}); }} {...{ who, now, usage, part, setPart, years, setYears }} />
  </>;
}

type Part = 'chung' | 'du-an' | 'moc' | 'lich';
const PARTS_OF: Record<Part, string> = { chung: 'Chung', 'du-an': 'Dự án', moc: 'Mốc và giai đoạn', lich: 'Lịch và chấm công' };
const DAYS = [1, 2, 3, 4, 5, 6, 0];
const CLASH = 'Nơi khác vừa lưu cài đặt. Chỗ hai bên cùng sửa đã theo bản đó, xem lại trước khi lưu.';

function Form({ now, who, fresh, usage, part, setPart, years, setYears, onReset }: {
  /** Công ty chưa có dự án nào thì chọn được bộ cài đặt mẫu. */
  fresh: boolean; who: string;
  now: Values; usage: Usage; part: Part; setPart: (p: Part) => void; onReset: () => void;
  years: Record<string, number>; setYears: (y: Record<string, number>) => void;
}) {
  const { places, worked, typed, waiting, staffed, inUse, field: used } = usage;
  const returned = useReturned(), [start, setStart] = useState(() => ({ ...draftFor(who, now), returned, now })), [v, setV] = useState(start.value);
  /** Các loại mốc đang mở phần chi tiết. */
  const [wide, setWide] = useState<string[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState(start.clash ? CLASH : '');
  // Cài đặt vừa đổi, hoặc máy chủ trả lại phần vừa lưu: ghép vào biểu mẫu đang mở, con trỏ và chữ đang gõ còn nguyên.
  if (returned !== start.returned || now !== start.now) {
    const next = { ...draftFor(who, now), returned, now }, moved = !same(ready(next.value), ready(v));
    setStart(next);
    if (moved) setV(next.value);
    // Chưa xem lại thì câu nhắc còn đó, kể cả khi nơi khác lưu thêm lần nữa.
    if (moved || now !== start.now) setError(next.clash || (error === CLASH && !same(ready(next.value), now)) ? CLASH : '');
  }
  const jumping = useRef(false);
  const set = (part: Partial<Values>) => { setV({ ...v, ...part }); setError(''); };
  const step = (i: number, part: Partial<Values['steps'][number]>) => set({ steps: v.steps.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const r = v.rules, rule = (part: Partial<Rules>, more: Partial<Values> = {}) => set({ ...more, rules: { ...r, ...part } });
  const roles = allRoles(v), leads = leadRoles(v), punches = tabOn(v, 'cham-cong'), one = (x: Role) => ({ id: x.key, name: roleName(v, x.key) || '…' });
  const waits = waitsOf(v), teams = teamsOf(v), units = unitsOf(v), holidays = holidaysOf(v), year = Number(today().slice(0, 4));
  const setRoles = (list: Role[]) => set(withRoles(v, list));
  const setRole = (x: Role, part: Partial<Role>) => setRoles(roles.map(y => (y === x ? { ...x, ...part } : y)));
  const allow = (k: StaffJob, on: boolean) => rule({ deny: on ? r.deny?.filter(x => x !== k) : [...(r.deny ?? []), k] });
  const stage = (k: Stage, part: { name?: string; off?: boolean }) => rule({ stages: { ...r.stages, [k]: { ...r.stages?.[k], ...part } } });
  const phases = r.phases ?? [], stages = allStages(v), setPhase = (k: string, part: Partial<Wait>) => rule({ phases: phases.map(x => (x.key === k ? { ...x, ...part } : x)) });
  const works = worksOf(v), setWorks = (list: Work[]) => set({ works: list });
  /** Nhân viên không được tự chấm công thì cũng không tự chấm khi mở máy. */
  const autoHows = (['plan', 'open'] as const).filter(how => how === 'plan' || staffMay(v, 'cong'));
  const marks = marksOf(v), live = openMarks(v), setMark = (m: Mark, part: Partial<Mark>) => set({ marks: marks.map(x => (x === m ? { ...m, ...part } : x)) });
  const marked = useMemo(() => new Set([...places].map(p => markAt(now, p).key)), [places, now]);
  const setType = (t: ProjectType, part: Partial<ProjectType>) => set({ types: v.types.map(x => (x === t ? { ...t, ...part } : x)) });
  const all = tasksOf(v), tasks = all.filter(placeOf), dropped = all.filter(t => !placeOf(t));
  const field = (i: number, part: Partial<OwnField>) => set({ fields: v.fields.map((x, k) => (k === i ? { ...x, ...part } : x)) });
  const shift = <T extends { key: string }>(list: T[], key: string, to: string) => moveTo(list, x => x.key, key, to);
  const next = ready(v);
  const dirty = !same(next, now);
  useEffect(() => { keepDraft(dirty ? { user: who, base: now, value: v } : null); }, [v, dirty, who, now]);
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
    const full = filled(v, now), kept = keepUsed(full, now, usage), last = ready(kept), wrong = wrongWith(last, now);
    const form = { ...kept, types: full.types }; // loại hình giữ lại thì ẩn và trùng tên là không lưu được, nên lần lưu sau tính lại
    setV(form);
    if (wrong || same(last, now)) return setError(wrong);
    const row = sealed(last, now, places, today());
    swallowSecond(); // thanh lưu sắp đóng, cú thứ hai của bấm đúp trúng dòng nằm dưới
    sendDraft({ user: who, base: now, value: form }, row);
    updateSaying('Đã lưu cài đặt', d => ({ ...d, settings: [row], projects: retype(d.projects, now, last) }));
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
              <button type="button" className="danger" aria-label={`Xoá bộ phận ${u.name}`} title={n ? 'Đang có người' : 'Xoá bộ phận'} disabled={n > 0 || units.length < 2} onClick={() => dropRow(() => set(dropUnit(v, u.key, inUse)))}>✕</button>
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
          // Lễ lặp lại hiện ngày của năm nay, hoặc của năm vừa gõ.
          const at = holidayIn(x, years[x.key] ?? year), put = (part: Partial<Holiday>) => rule({ holidays: holidays.map(y => (y === x ? { ...x, ...part } : y)) });
          const move = (part: Partial<Holiday>) => { const span = holidayWith(x, part, year); put(span); setYears({ ...years, [x.key]: Number(span.from.slice(0, 4)) }); };
          return (
            <li key={x.key} data-key={x.key}>
              <input data-name required maxLength={60} aria-label="Tên ngày lễ" value={x.name} onChange={e => put({ name: e.target.value })} />
              <Cell name="Từ ngày"><DateInput label={`Từ ngày của ${x.name}`} required value={at.from} onChange={d => d && move({ from: d })} /></Cell>
              <Cell name="Đến ngày"><DateInput label={`Đến ngày của ${x.name}`} required min={at.from} value={at.to} onChange={d => d && move({ to: d })} /></Cell>
              <select aria-label={`Lặp lại ${x.name}`} value={x.lunar ? 'am' : x.yearly ? 'duong' : ''} onChange={e => { const { lunar: _, ...rest } = x, how = e.target.value; rule({ holidays: holidays.map(y => (y === x ? { ...rest, from: at.from, to: at.to, yearly: how === 'duong', ...(how === 'am' ? { lunar: true } : {}) } : y)) }); }}><option value="">Một lần</option><option value="duong">Hằng năm</option><option value="am">Hằng năm, âm lịch</option></select>
              <button type="button" className="danger" aria-label={`Xoá ngày lễ ${x.name}`} title="Xoá ngày lễ" onClick={() => dropRow(() => rule({ holidays: holidays.filter(y => y !== x) }))}>✕</button>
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
              <Cell name="Bộ phận"><select aria-label={`Bộ phận của ${name}`} value={unit} disabled={help || used} onChange={e => {
                // Đổi bộ phận là thành vai trò khác, dòng được dựng lại nên phải đưa con trỏ về ô này.
                const next = moveRole(v, x, e.target.value, newId('v'));
                set(next.settings);
                requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`.roles > li[data-key="${CSS.escape(next.key)}"] select`)?.focus());
              }}><option value="">Mọi bộ phận</option>{units.map(u => <option key={u.key} value={u.key}>{u.name || '…'}</option>)}{unit && !units.some(u => u.key === unit) && <option value={unit}>Bộ phận đã bỏ</option>}</select></Cell>
              {help ? <span className="blank" /> : <Cell name="Số người"><input required type="number" min={1} max={20} step={1} aria-label={`Số người của ${name}`} value={x.n || ''} onChange={e => setRole(x, { n: Math.trunc(Number(e.target.value)) })} /></Cell>}
              <label className="check"><input type="checkbox" aria-label={`${name} được nhắc việc`} checked={!x.quiet} onChange={e => setRole(x, { quiet: !e.target.checked })} /><span className="narrow">Nhắc việc</span></label>
              <Drop name={name} what="vai trò" keep={used || help} disabled={last} onOff={() => setRole(x, { off: true })} onDrop={() => set(dropRole(v, x))} />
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
              <Drop name={x.name} what="loại hình" keep={n > 0} onOff={() => setType(x, { off: true })} onDrop={() => set(dropType(v, x))} />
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
          <Field label="Báo sắp đến hạn trước (ngày)"><input required type="number" min={1} max={90} step={1} value={(r.near ?? NEAR) || ''} onChange={e => rule({ near: Math.trunc(Number(e.target.value)) })} /></Field>
          <div className="grid">
            <label className="check"><input type="checkbox" checked={v.max !== 0} onChange={e => set({ max: e.target.checked ? 6 : 0 })} />Giới hạn số dự án mỗi người</label>
            {/* 0 là không giới hạn, nên ô đang để trống ghi là NaN. Ô bắt buộc nên không lưu được khi còn trống. */}
            {v.max !== 0 && <Field label="Số dự án tối đa"><input required type="number" min={1} max={999} step={1} value={v.max || ''} onChange={e => set({ max: Math.trunc(Number(e.target.value)) || NaN })} /></Field>}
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
              <Cell name="Kéo dài"><select aria-label={`Kiểu của mốc ${x.name}`} value={x.range ? 'range' : 'day'} onChange={e => step(i, { range: e.target.value === 'range' })}><option value="day">Một ngày</option><option value="range">Nhiều ngày</option></select></Cell>
              <Cell name="Chấm công"><MarkSelect label={`Chấm công của mốc ${x.name}`} list={live} value={markOfStep(v, x)?.key ?? ''} none="Không lên lịch" onChange={mark => step(i, { mark })} /></Cell>
              <Cell name="Phụ trách"><Picker label={`Vai trò phụ trách mốc ${x.name}`} none="Mọi vai trò" options={leads.map(one)} value={stepUnits(v, x).filter(k => leads.some(y => y.key === k))} onChange={list => step(i, { units: same([...list].sort(), usualUnits(v, x.key).filter(k => leads.some(y => y.key === k)).sort()) ? undefined : list })} /></Cell>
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
                onDrop={() => set(dropPhase(v, k))} />}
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
            <Cell name="Dùng cho"><select aria-label={`Nơi dùng ${x.name}`} value={placeOf(x)} disabled={usesOf(v, x).length < 2} onChange={e => set(setUse(v, x, e.target.value as Use))}>{usesOf(v, x).map(u => <option key={u} value={u}>{USES[u]}</option>)}</select></Cell>
            <Cell name="Chấm công"><MarkSelect label={`Chấm công của ${x.name}`} list={live} off={x.key === 'nghi'} value={x.mark} onChange={mark => set(setTask(v, x, { mark }))} /></Cell>
            {x.work ? <ColorPick label={`Màu của ${x.name}`} value={hueOf(x.work)} onChange={n => setWorks(works.map(y => (y.key === x.key ? { ...y, ...paint(n) } : y)))} /> : <span />}
            <button type="button" className="danger" aria-label={`Xoá loại việc ${x.name}`} title="Xoá loại việc" disabled={!canDrop(v, x)} onClick={() => dropRow(() => set(dropTask(v, x, worked.has(x.key))))}>✕</button>
          </li>
        ))}</List>
        <AddRow label="Thêm loại việc" disabled={works.length >= 20} onAdd={() => setWorks([...works, { key: newId('v'), name: '', color: works.length % COLORS.length + 1, use: 'ca-hai' }])}
          off={dropped} onBack={key => { const t = dropped.find(x => x.key === key); if (t) set(setUse(v, t, t.job ? 'ngay' : 'ca-hai')); }} />
      </section>
      <section className="panel wide">
        <h2>Danh sách chuyến</h2>
        <div className="grid"><Field label="Hiện chuyến đã thực hiện trong (ngày)"><input required type="number" min={1} max={365} step={1} value={(r.recent ?? RECENT) || ''} onChange={e => rule({ recent: Math.trunc(Number(e.target.value)) })} /></Field></div>
      </section>
      <section className="panel wide">
        <h2>Loại chấm công</h2>
        <List className="marks" heads={['', 'Tên', 'Ký hiệu', 'Nhóm', 'Công một ngày', 'Công một buổi thứ 7']}>{live.map(m => (
          <li key={m.key} data-key={m.key}>
            <Grip name={m.name} onMove={to => set({ marks: shift(marks, m.key, to) })} />
            <input data-name required maxLength={40} aria-label="Tên loại chấm công" value={m.name} onChange={e => setMark(m, { name: e.target.value })} />
            <Cell name="Ký hiệu"><input required maxLength={4} aria-label={`Ký hiệu của ${m.name}`} value={m.short} onChange={e => setMark(m, { short: e.target.value })} /></Cell>
            <Cell name="Nhóm"><select aria-label={`Nhóm của ${m.name}`} value={m.base} onChange={e => setMark(m, { base: e.target.value as Base })}>{Object.entries(BASES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></Cell>
            <Cell name="Công một ngày"><Amount label={`Công một ngày ${m.name}`} value={m.day} onChange={day => setMark(m, { day })} /></Cell>
            <Cell name="Công một buổi thứ 7"><Amount label={`Công một buổi thứ 7 ${m.name}`} value={m.sat} onChange={sat => setMark(m, { sat })} /></Cell>
            <Drop name={m.name} what="loại chấm công" keep={marked.has(m.key)} onOff={() => set(retireMark(v, m, true))} onDrop={() => set(retireMark(v, m, false))} />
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
              <select aria-label={`${name}, ${AUTO_HOW[how].name.toLowerCase()}`} value={r.auto?.[how]?.[k] ?? ''} onChange={e => set(setAuto(v, how, k, e.target.value, today()))}>
                <option value="">Không tự chấm</option>
                {(k === 'di' || k === 'dile') && <option value={BY_WORK}>Theo loại việc</option>}
                {live.map(m => <option key={m.key} value={m.key}>{m.name || '…'}</option>)}
              </select>
            )}</td>)}</tr>
          ))}</tbody>
        </table>
      </section>}
      </div>
      {(dirty || error) && <div className="save-row">
        {error && <p className="warn" role="alert">{error}</p>}
        {dirty && <><button type="button" onClick={onReset}>Bỏ thay đổi</button>
        <button className="primary">Lưu cài đặt</button></>}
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
  const now = value.join(', '), [typed, setTyped] = useState({ text: now, of: now });
  return <input required className="row" aria-label={label} pattern=".*[^\s,].*" title="Cần ít nhất một lựa chọn" placeholder="Lựa chọn 1, Lựa chọn 2" value={typed.of === now ? typed.text : now} onChange={e => {
    const list = [...new Set(e.target.value.split(',').map(x => x.trim()).filter(Boolean))];
    setTyped({ text: e.target.value, of: list.join(', ') });
    onChange(list);
  }} />;
}

/** Nhận cả dấu phẩy và dấu chấm. */
function Amount({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const now = String(value).replace('.', ','), [typed, setTyped] = useState({ text: now, of: value });
  return <input required aria-label={label} inputMode="decimal" pattern="10([.,]0{1,3})?|\d([.,]\d{1,3})?" title="Từ 0 đến 10" value={typed.of === value ? typed.text : now} onChange={e => {
    const n = Number(e.target.value.trim().replace(',', '.')), ok = !!e.target.value.trim() && Number.isFinite(n);
    setTyped({ text: e.target.value, of: ok ? n : value });
    if (ok) onChange(n);
  }} />;
}
