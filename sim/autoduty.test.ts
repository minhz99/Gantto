// Tự chấm công trên nhiều máy cùng lúc: mỗi buổi một dòng, công chấm tay và công đã xoá được giữ, không ai bị báo lỗi.
import { afterAll, assert, beforeAll, test } from 'vitest';
import { addDays, today } from '../src/logic';
import { makeSeed } from '../src/seed';
import type { Rules } from '../src/types';
import { audit } from './audit';
import { World } from './world';

let world: World;
beforeAll(async () => { world = await World.start(); });
afterAll(() => world?.stop());

const now = today(), ALL = [0, 1, 2, 3, 4, 5, 6];
const company = (auto: Rules['auto']) => { const db = makeSeed(now); return { ...db, duties: [], assignments: [], trips: [], settings: [{ ...db.settings[0], rules: { week: ALL, holidays: [], auto } }] }; };
const of = async (person: string, date = now) => (await world.data()).duties.filter(d => d.person === person && d.date === date).map(d => d.shift + d.place).sort();

test('hai quản lý và nhân viên cùng tự chấm: mỗi buổi đúng một dòng', async () => {
  await world.reset(company({ from: addDays(now, -3), plan: { thuong: 'VP', di: 'CT' } }));
  const players = [await world.join('ql1'), await world.join('ql2'), await world.join('nv1'), await world.join('nv2')];
  for (const p of players) p.app.autoDuties(true);
  for (let i = 0; i < 3; i++) for (const p of players) { await p.settled(); p.app.autoDuties(true); }
  for (const p of players) { await p.settled(); assert.deepEqual(p.notices, [], p.name); }
  const { people, duties } = await world.data();
  assert.equal(duties.filter(d => d.date === now).length, people.filter(p => p.active).length * 2);
  await audit(world);
});

test('khi mở máy chỉ ghi cho người đó, công người khác vừa chấm tay thì giữ', async () => {
  await world.reset(company({ from: now, open: { thuong: 'VP' } }));
  const ql = await world.join('ql1'), nv1 = await world.join('nv1'), nv2 = await world.join('nv2');
  ql.app.update(d => ql.app.setMarks(d, [{ person: 'kt1', date: now }], ['S', 'C'], 'NP', () => ql.app.newId('d')));
  await ql.settled();
  nv1.app.autoDuties(true); // máy này chưa biết quản lý vừa chấm
  nv2.app.autoDuties(false);
  for (const p of [nv1, nv2, ql]) await p.settled();
  assert.deepEqual(await of('kt1'), ['CNP', 'SNP']);
  assert.deepEqual(nv1.notices, []);
  assert.deepEqual(await of('kt2'), [], 'chưa mở máy');
  nv2.app.autoDuties(true);
  await nv2.settled();
  assert.deepEqual(await of('kt2'), ['CVP', 'SVP']);
  assert.equal((await world.data()).duties.length, 4);
});

test('xoá công rồi thì máy khác không điền lại, mất mạng thì chưa tự chấm', async () => {
  await world.reset(company({ from: now, plan: { thuong: 'VP' } }));
  const ql = await world.join('ql1'), nv1 = await world.join('nv1');
  nv1.app.autoDuties(true);
  await nv1.settled();
  nv1.app.update(d => nv1.app.setMarks(d, [{ person: 'kt1', date: now }], ['S', 'C'], '', () => nv1.app.newId('d')));
  await nv1.settled();
  await ql.settled();
  ql.app.autoDuties(true);
  await ql.settled();
  assert.deepEqual(await of('kt1'), ['C-', 'S-']);
  assert.deepEqual(await of('kt2'), ['CVP', 'SVP']);
  await audit(world);
});
