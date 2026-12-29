// Bão ngẫu nhiên: bảy máy cùng sửa liên tục trong lúc mạng chập chờn, phần mềm bị tắt ngang. Cuối cùng mọi máy phải khớp máy chủ và không mất việc của ai.
// Chạy lại đúng một lượt đã hỏng: SIM_SEED=<số in ở tên bài> npm run test:sim -- storm
import { afterAll, assert, beforeAll, test } from 'vitest';
import * as L from '../src/logic';
import { seeded } from './random';
import { audit } from './audit';
import { GOOD, type Net, type Player } from './player';
import { sleep } from './stack';
import { World } from './world';
import type { Project } from '../src/types';

let world: World;
beforeAll(async () => { world = await World.start(); });
afterAll(() => world?.stop());

const given = Number(process.env.SIM_SEED), seeds = given ? [given] : Array.from({ length: Number(process.env.SIM_ROUNDS) || 3 }, (_, i) => i).map(n => n + Math.floor(Date.now() / 1000) * 100);
const NETS: Partial<Net>[] = [{}, {}, { slow: 60 }, { lost: 0.2 }, { mute: 0.25 }, { sick: 0.2 }, { lost: 0.15, mute: 0.15, sick: 0.1, slow: 80 }, { down: true }];

for (const seed of seeds) test(`lượt ${seed}`, async () => {
  await world.reset();
  const { rnd, one, some } = seeded(seed), join = (who: Parameters<World['join']>[0], name: string = who) => world.join(who, { rnd: () => rnd(1e6) / 1e6, name });
  const players = [await join('quantri'), await join('ql1'), await join('ql2'), await join('nv1'), await join('nv2'), await join('nv3'), await join('ql1', 'ql1 máy thứ hai')];
  let n = 0;
  const mark = () => `s${seed}-${++n}`, day = () => L.addDays(L.today(), rnd(30) - 10), KT = Array.from({ length: 13 }, (_, i) => `kt${i + 1}`);
  /** Biểu mẫu mở từ trước, lát nữa mới bấm Lưu. */
  const forms = new Map<Player, { was: Project; next: Project }>();
  const swap = (p: Player, change: (x: Project) => Project) => { const x = one(p.db.projects); if (x) p.app.update(d => ({ ...d, projects: d.projects.map(y => (y.id === x.id ? change(y) : y)) })); };
  const id = (p: Player, k: string) => () => p.app.newId(k);
  const own = (p: Player) => p.state.user!.person;

  const shared = [
    (p: Player) => swap(p, x => ({ ...x, note: mark() })),
    (p: Player) => swap(p, x => ({ ...x, address: mark() })),
    (p: Player) => swap(p, x => ({ ...x, contact: mark(), phone: mark() })),
    (p: Player) => swap(p, x => ({ ...x, milestones: x.milestones.map((m, i) => (i === rnd(3) ? { ...m, done: m.done ? '' : L.today() } : m)) })),
    (p: Player) => { const x = one(p.db.projects); if (x) forms.set(p, { was: x, next: { ...x, note: mark(), extra: { ...x.extra, so: mark() } } }); },
    (p: Player) => {
      const f = forms.get(p);
      forms.delete(p);
      if (!f) return;
      try { const saved = p.app.blend(p.find('projects', f.was.id), f.was, f.next); p.app.update(d => ({ ...d, projects: d.projects.map(x => (x.id === saved.id ? saved : x)) })); } catch { /* biểu mẫu hiện "Người khác vừa sửa đúng phần này" */ }
    },
    (p: Player) => p.app.undo(),
    (p: Player) => p.app.autoDuties(!rnd(2)),
  ];
  const manager = [
    ...shared, ...shared,
    (p: Player) => swap(p, x => ({ ...x, deadline: L.addDays(x.signed || L.today(), 30 + rnd(60)) })),
    (p: Player) => swap(p, x => p.app.setLead(x, 'tech', one(KT))),
    (p: Player) => swap(p, x => ({ ...x, helpers: some(KT, 5).filter(k => k !== x.tech) })),
    (p: Player) => swap(p, x => ({ ...x, shared: !x.shared })),
    (p: Player) => p.app.update(d => ({ ...d, projects: [...d.projects, { ...L.blankProject(), id: p.app.newId('p'), company: mark(), tech: one(KT), signed: L.today() }] })),
    (p: Player) => { const x = one(p.db.projects); if (x) p.app.update(d => ({ ...d, projects: d.projects.filter(y => y.id !== x.id), assignments: d.assignments.filter(a => a.project !== x.id), trips: d.trips.filter(t => t.project !== x.id) })); },
    (p: Player) => p.app.update(d => ({ ...d, assignments: [...d.assignments, ...some(KT, 4).map(person => ({ id: p.app.newId('a'), person, date: day(), kind: 'hientruong' as const, work: '', project: one(d.projects)?.id ?? '' }))] })),
    (p: Player) => { const gone = one(p.db.assignments); p.app.update(d => ({ ...d, assignments: d.assignments.filter(a => a !== gone) })); },
    (p: Player) => { const from = day(); p.app.update(d => p.app.saveTrip(d, null, { id: '', project: one(d.projects)?.id ?? '', survey: false, step: '', title: mark(), place: '', from, to: L.addDays(from, rnd(3)), month: '', firm: true, people: some(KT, 4).map(person => ({ person, role: '' })), works: [], gear: [] }, id(p, 'c'))); },
    (p: Player) => { const t = one(p.db.trips); if (t) p.edit('trips', t.id, { title: mark() }); },
    (p: Player) => { const t = one(p.db.trips); if (t) p.app.update(d => ({ ...d, trips: d.trips.filter(x => x.id !== t.id) })); },
    (p: Player) => p.app.update(d => p.app.setMarks(d, some(KT, 3).map(person => ({ person, date: day() })), ['S', 'C'], one(['VP1', 'CT', '']), id(p, 'd'))),
    (p: Player) => p.app.update(d => ({ ...d, customers: [...d.customers, { id: p.app.newId('kh'), name: mark(), short: '' }] })),
  ];
  const staff = [...shared, (p: Player) => p.app.update(d => p.app.setMarks(d, [{ person: own(p), date: L.addDays(L.today(), -rnd(5)) }], one([['S'], ['C'], ['S', 'C']]), one(['VP1', 'CT', '']), id(p, 'd')))];
  const boss = [(p: Player) => { const x = one(p.db.people); if (x) p.edit('people', x.id, { short: mark() }); }, (p: Player) => p.app.update(d => ({ ...d, people: [...d.people, { id: p.app.newId('n'), name: mark(), short: 'M', dept: 'KT', team: '', active: true }] })),
    (p: Player) => { const s = p.db.settings[0]; p.edit('settings', 'company', { rules: { ...s.rules, openDuties: !s.rules.openDuties } }); },
    (p: Player) => { const s = p.db.settings[0]; p.edit('settings', 'company', { rules: { ...s.rules, auto: s.rules.auto ? undefined : { from: L.addDays(L.today(), -rnd(5)), plan: { thuong: 'VP', di: '*' }, open: { thuong: 'CT' } } } }); }, (p: Player) => p.app.undo()];

  for (let i = 0; i < 500; i++) {
    const p = one(players), list = p.name === 'quantri' ? boss : p.name.startsWith('ql') ? manager : staff;
    if (!rnd(25)) Object.assign(p.net, GOOD, one(NETS));
    if (!rnd(60)) { forms.delete(p); await p.open(); if (p.state.phase === 'unreachable') { Object.assign(p.net, GOOD); await p.app.connect(); } }
    if (p.state.phase === 'ready' && p.state.user) one(list)(p);
    if (!rnd(3)) one(players).nudge();
    if (!rnd(4)) await sleep(rnd(40));
  }
  for (const p of players) Object.assign(p.net, GOOD);
  const { saved, refused, wrong } = await audit(world);
  assert.isAbove(saved, 200);
  if (process.env.SIM_LOG) (await import('node:fs')).appendFileSync(process.env.SIM_LOG, JSON.stringify({ seed, saved, refused, wrong }, null, 1) + '\n');
});
