// Các việc làm được từ menu chuột phải. Chỉ đưa vào menu những việc người đang dùng có quyền làm.
import { clientOf, labelOf } from './customers';
import { HAS_DOCS } from './docs';
import * as L from './logic';
import { askFirst, openDialog, type Entry } from './menu';
import { newId, tell, update, updateSaying, type useAccess } from './store';
import { asStage, dayJobs, hasPart, roleName, roleOr, setStage, settingsOf, stagesOf, tabOn, waitsOf, workName } from './settings';
import { leadsOf, setLead } from './units';
import { blankTrip, swapProject, type Visit } from './trips';
import type { Assignment, Db, Milestone, Person, Project } from './types';
import { dm, dmy, NO_COPY, toClipboard } from './ui';
import { AssignForm, type Draft } from './views/AssignForm';
import { openClient } from './views/Customers';
import { openDocs } from './views/Docs';
import { PersonForm } from './views/People';
import { ProjectForm } from './views/ProjectForm';
import { AddStep, StepForm } from './views/StepForm';
import { openTrip } from './views/TripForm';

type Access = ReturnType<typeof useAccess>;

export const editProject = (p: Project) => openDialog(close => <ProjectForm initial={p} onClose={close} />);
export const assign = (draft: Draft) => openDialog(close => <AssignForm draft={draft} onClose={close} />);
const editPerson = (p: Person) => openDialog(close => <PersonForm initial={p} onClose={close} />);
const copy = (text: string) => void toClipboard(text).then(ok => { if (!ok) tell(NO_COPY); });

const swap = (id: string, change: (p: Project) => Project) => (d: Db): Db => ({ ...d, projects: d.projects.map(p => (p.id === id ? change(p) : p)) });
const setProject = (id: string, change: (p: Project) => Project) => update(swap(id, change));
const setStep = (id: string, key: string, change: (m: Milestone) => Milestone) =>
  setProject(id, p => ({ ...p, milestones: p.milestones.map(m => (m.key === key ? change(m) : m)) }));

/** Dời một mốc sang ngày bắt đầu mới, khoảng thì giữ nguyên số ngày. */
const placeAt = (m: Milestone, day: string): Milestone =>
  (m.from && m.plan ? { ...m, from: day, plan: L.addDays(day, L.diffDays(m.from, m.plan)) } : { ...m, plan: day });

/** Dời ngày dự kiến của một mốc hoặc thời hạn, khoảng thì dời cả hai đầu. Không cho thời hạn sớm hơn ngày ký. */
export function shiftStep(p: Project, step: L.Step, days: number) {
  const plan = L.addDays(step.plan, days);
  if (L.kindOf(step) !== 'han') return setStep(p.id, step.key, m => ({ ...m, plan, ...(m.from ? { from: L.addDays(m.from, days) } : {}) }));
  if (p.signed && plan < p.signed) return tell('Thời hạn không được sớm hơn ngày ký.');
  setDue(p, step.product, plan);
}
const setDue = (p: Project, product: string, day: string) => setProject(p.id, x => (product
  ? { ...x, products: x.products.map(y => (y.id === product ? { ...y, deadline: day } : y)) } : { ...x, deadline: day }));

/** Mốc đã xong thì ngày là sự thật, còn ngày khảo sát lấy từ lịch thì phải sửa ở lịch, nên đều không dời được. */
export const movable = (access: Access, p: Project, s: L.Step) => s.state !== 'done' && !!s.plan
  && (L.kindOf(s) === 'han' ? access.can(p, 'han') : access.can(p, 'moc') && !!p.milestones.find(m => m.key === s.key)?.plan);

const stepName = (p: Project, m: Milestone) => [m.name, p.products.find(x => x.id === m.product)?.name].filter(Boolean).join(', ');

/** Mốc đánh dấu xong được ngay từ danh sách: thời hạn và ngày ký thì không. */
export const finishable = (access: Access, p: Project, s: L.Step) => access.can(p, 'xong') && p.milestones.some(m => m.key === s.key && !m.done);
/** Đánh dấu xong thì danh sách dồn lên, nên cú bấm thứ hai của bấm đúp sẽ trúng mốc kế tiếp. */
export const TWICE = 600;
let finishedAt = 0;
export function finish(p: Project, s: L.Step) {
  if (Date.now() - finishedAt < TWICE) return;
  finishedAt = Date.now();
  updateSaying(`Đã xong ${s.name}, ${p.company}`, swap(p.id, x => ({ ...x, milestones: x.milestones.map(m => (m.key === s.key ? { ...m, done: L.doneDay(m, L.today()) } : m)) })));
}

/** `day` là ngày đang trỏ trên dòng thời gian, `go` đưa dòng thời gian tới dự án. */
export function projectMenu(db: Db, access: Access, p: Project, { day, go }: { day?: string; go?: () => void } = {}): Entry[] {
  const own = access.own(p), info = access.can(p, 'thongtin'), dates = access.can(p, 'moc'), due = access.can(p, 'han'), left = p.milestones.filter(m => !m.done), when = day ? dmy(day) : '';
  const staff = (dept: Person['dept'], k: 'tech' | 'sales'): Entry[] => [
    ...db.people.filter(x => x.dept === dept && (x.active || x.id === p[k])).map((x): Entry => ({ label: x.name, checked: p[k] === x.id, run: () => setProject(p.id, y => setLead(y, k, x.id)) })),
    { label: 'Chưa phân công', checked: !p[k], run: () => setProject(p.id, y => setLead(y, k, '')) },
  ];
  const client = clientOf(db, p.id), s = settingsOf(db);
  return [
    { label: own ? 'Sửa dự án' : 'Xem dự án', run: () => editProject(p) },
    client && { label: 'Khách hàng này', run: () => openClient(client) },
    HAS_DOCS && tabOn(s, 'ho-so') && { label: 'Hồ sơ', run: () => openDocs(p) },
    go && { label: 'Đưa timeline tới dự án', run: go },
    '-',
    ...(day && own ? [
      dates && { label: `Thêm mốc ngày ${when}`, run: () => openDialog(close => <AddStep project={p.id} day={day} onClose={close} />) },
      dates && { label: `Đặt ngày ${when} cho mốc`, items: left.map((m): Entry => ({ label: stepName(p, m), run: () => setStep(p.id, m.key, x => placeAt(x, day)) })) },
      access.can(p, 'xong') && day <= L.today() && { label: `Đã xong ngày ${when}`, items: left.map((m): Entry => ({ label: stepName(p, m), run: () => setStep(p.id, m.key, x => ({ ...x, done: day })) })) },
      due && !p.products.length && !(p.signed && day < p.signed) && { label: `Đặt thời hạn ${when}`, run: () => setDue(p, '', day) },
      due && p.products.length > 0 && !(p.signed && day < p.signed) && { label: `Đặt thời hạn ${when} cho`, items: p.products.map((x): Entry => ({ label: x.name, run: () => setDue(p, x.id, day) })) },
    ] : [dates && { label: 'Thêm mốc', run: () => openDialog(close => <AddStep project={p.id} day="" onClose={close} />) }]),
    access.edit && { label: day ? `Phân công ngày ${when}` : 'Phân công', run: () => assign({ people: [], from: day ?? L.today(), to: day ?? L.today(), project: p.id }) },
    '-',
    info && { label: 'Giai đoạn', items: ([['auto', L.STATUS.auto], ...stagesOf(s, setStage(s, p))]).map(([k, label]) => ({ label, checked: setStage(s, p) === k, run: () => setProject(p.id, x => ({ ...x, ...asStage(s, k) })) })) },
    info && (hasPart(s, 'cho') || p.waiting) && { label: 'Đang chờ', items: [
      ...waitsOf(s).filter(w => !w.off || w.key === p.waiting).map(({ key: k, name: label }) => ({ label, checked: p.waiting === k, run: () => setProject(p.id, x => ({ ...x, waiting: k, waitingSince: x.waiting === k ? x.waitingSince : L.today() })) })),
      { label: 'Không chờ ai', checked: !p.waiting, run: () => setProject(p.id, x => ({ ...x, waiting: '', waitingSince: '' })) }] },
    access.edit && { label: roleOr(s, 'KT', 'Người phụ trách'), items: staff('KT', 'tech') },
    access.can(p, 'hotro') && (hasPart(s, 'hotro') || p.helpers.length > 0) && { label: roleName(s, 'helpers'), items: db.people.filter(x => (x.active || p.helpers.includes(x.id)) && !leadsOf(p).includes(x.id)).map((x): Entry => ({
      label: x.name, checked: p.helpers.includes(x.id), run: () => setProject(p.id, y => ({ ...y, helpers: y.helpers.includes(x.id) ? y.helpers.filter(h => h !== x.id) : [...y.helpers, x.id] })) })) },
    '-',
    { label: 'Sao chép', items: [
      { label: 'Tên công ty', run: () => copy(p.company) },
      p.address && { label: 'Địa chỉ', run: () => copy(p.address) },
      (p.contact || p.phone) && { label: 'Người liên hệ', run: () => copy([p.contact, p.phone].filter(Boolean).join(', ')) }] },
    access.edit && { label: 'Tạo dự án giống thế này', run: () => editProject(copyOf(p)) },
  ];
}

/** Dự án mới cùng khách hàng và cùng các mốc, bỏ hết ngày tháng và tiến độ. */
const copyOf = (p: Project): Project => ({
  ...p, id: '', status: 'auto', phase: '', signed: L.today(), deadline: '', waiting: '', waitingSince: '',
  milestones: p.milestones.map(({ from, ...m }) => ({ ...m, ...(from ? { from: '' } : {}), plan: '', done: '' })),
  products: p.products.map(x => ({ ...x, deadline: '' })), data: p.data.map(x => ({ ...x, state: x.state === 'co' ? 'thieu' : x.state })),
});

const SHIFTS: [string, number][] = [['Muộn 1 ngày', 1], ['Muộn 1 tuần', 7], ['Muộn 2 tuần', 14], ['Muộn 30 ngày', 30], ['Sớm 1 ngày', -1], ['Sớm 1 tuần', -7]];

export function stepMenu(access: Access, p: Project, s: L.Step): Entry[] {
  const own = access.own(p), dates = access.can(p, 'moc'), tick = access.can(p, 'xong'), m = p.milestones.find(x => x.key === s.key), due = L.kindOf(s) === 'han', now = L.today();
  return [
    !due && { label: dates || tick ? 'Sửa mốc' : 'Xem mốc', run: () => openDialog(close => <StepForm project={p.id} step={s} onClose={close} />) },
    tick && m && !m.done && { label: `Đã xong ngày ${dm(L.doneDay(m, now))}`, run: () => setStep(p.id, m.key, x => ({ ...x, done: L.doneDay(x, now) })) },
    tick && m && !m.done && m.plan && m.plan < now && { label: 'Xong trễ, hôm nay', run: () => setStep(p.id, m.key, x => ({ ...x, done: now })) },
    tick && m?.done && { label: 'Đánh dấu chưa xong', run: () => setStep(p.id, m.key, x => ({ ...x, done: '' })) },
    movable(access, p, s) && { label: 'Dời ngày', items: SHIFTS.map(([label, n]) => ({ label: `${label}, ${dmy(L.addDays(s.plan, n))}`, off: due && !!p.signed && L.addDays(s.plan, n) < p.signed, run: () => shiftStep(p, s, n) })) },
    '-',
    { label: own ? 'Sửa dự án' : 'Xem dự án', run: () => editProject(p) },
    dates && m && askFirst('Xoá mốc', `Xoá mốc ${m.name}?`, () => update(d => swapProject(d, p.id, x => ({ ...x, milestones: x.milestones.filter(y => y.key !== m.key) }), access.edit))),
  ];
}

function addWork(list: Omit<Assignment, 'id'>[]) {
  let added = 0;
  update(d => {
    const fresh = list.map(a => ({ ...a, id: newId('a') })).filter(a => !d.assignments.some(b => L.sameWork(a, b)));
    added = fresh.length;
    return added ? { ...d, assignments: [...d.assignments, ...fresh] } : d;
  });
  if (!added) tell('Ngày đó đã có sẵn việc này.');
}
const dropWork = (ids: string[]) => update(d => ({ ...d, assignments: d.assignments.filter(a => !ids.includes(a.id)) }));

/** Một người trong một ngày của lịch điều phối. `trips` là các chuyến của người đó trong ngày. Người đã nghỉ việc thì không có các mục thêm việc. */
export function dayMenu(db: Db, access: Access, person: Person, date: string, trips: Visit[]): Entry[] {
  const here = db.assignments.filter(a => a.person === person.id && a.date === date);
  const project = (id: string) => db.projects.find(p => p.id === id);
  const s = settingsOf(db);
  const said = (a: Assignment) => [workName(s, a), project(a.project)?.company].filter(Boolean).join(': ');
  const open = db.projects.filter(L.isOpen).sort((a, b) => a.company.localeCompare(b.company, 'vi'));
  const linked = [...here, ...trips].flatMap(a => project(a.project) ?? []).filter((p, i, all) => all.indexOf(p) === i);
  const next = L.addDays(date, 1), adds = access.edit && person.active;
  return [
    ...trips.map((v): Entry => ({ label: `${access.edit ? 'Sửa' : 'Xem'} chuyến ${v.title}`, run: () => openTrip(v) })),
    adds && { label: 'Thêm chuyến', run: () => openTrip(blankTrip(date, [person.id])) },
    { label: adds ? 'Phân công' : 'Xem ngày này', run: () => assign({ people: [person.id], from: date, to: date }) },
    ...(adds ? dayJobs(s).map(({ kind, work, name, project: linkable, need }): Entry => (linkable
      ? { label: name, items: [!need && { label: 'Không thuộc dự án', run: () => addWork([{ person: person.id, date, kind, work, project: '' }]) }, ...open.map(p => ({ label: labelOf(db, p), run: () => addWork([{ person: person.id, date, kind, work, project: p.id }]) }))] }
      : { label: name, run: () => addWork([{ person: person.id, date, kind, work, project: '' }]) })) : []),
    '-',
    adds && here.length > 0 && { label: `Chép sang ${dm(next)}`, run: () => addWork(here.map(({ id: _, ...a }) => ({ ...a, date: next }))) },
    ...linked.map((p): Entry => ({ label: `Mở ${labelOf(db, p)}`, run: () => editProject(p) })),
    '-',
    ...(access.edit ? here.map((a): Entry => askFirst(`Xoá ${said(a)}`, `Xoá việc của ${person.short} ngày ${dm(date)}?`, () => dropWork([a.id]))) : []),
  ];
}

/** Một ô ngày của dự án trong lịch: mọi người đi hôm đó. */
export function workMenu(db: Db, access: Access, p: Project, date: string, list: Assignment[]): Entry[] {
  const next = L.addDays(date, 1), name = (id: string) => db.people.find(x => x.id === id)?.name ?? '';
  const still = list.filter(a => db.people.find(x => x.id === a.person)?.active);
  return [
    access.edit && { label: 'Phân công thêm người', run: () => assign({ people: [], from: date, to: date, project: p.id }) },
    access.edit && still.length > 0 && { label: `Chép cả nhóm sang ${dm(next)}`, run: () => addWork(still.map(({ id: _, ...a }) => ({ ...a, date: next }))) },
    { label: access.own(p) ? 'Sửa dự án' : 'Xem dự án', run: () => editProject(p) },
    '-',
    ...(access.edit ? list.map((a): Entry => askFirst(`Xoá ${name(a.person)}`, `Xoá việc của ${name(a.person)} ngày ${dm(date)}?`, () => dropWork([a.id]))) : []),
    access.edit && list.length > 1 && askFirst('Xoá cả nhóm', `Xoá ${list.length} lượt ngày ${dm(date)}?`, () => dropWork(list.map(a => a.id))),
  ];
}

export function personMenu(db: Db, access: Access, p: Person): Entry[] {
  const now = L.today(), leads = db.projects.filter(x => L.isOpen(x) && leadsOf(x).includes(p.id));
  return [
    access.admin && { label: 'Sửa thông tin', run: () => editPerson(p) },
    access.edit && p.dept === 'KT' && p.active && { label: 'Phân công', run: () => assign({ people: [p.id], from: now, to: now }) },
    access.projects && { label: 'Dự án đang phụ trách', items: leads.map(x => ({ label: labelOf(db, x), run: () => editProject(x) })) },
    { label: 'Sao chép tên', run: () => copy(p.name) },
    '-',
    access.admin && { label: p.active ? 'Chuyển sang đã nghỉ việc' : 'Chuyển sang đang làm', run: () => update(d => ({ ...d, people: d.people.map(x => (x.id === p.id ? { ...x, active: !x.active } : x)) })) },
  ];
}
