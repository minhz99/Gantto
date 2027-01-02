// Sao lưu và khôi phục: từ file mã hoá ra lại đúng dữ liệu, kể cả khi mạng hỏng, phần mềm bị tắt giữa chừng, hoặc phải dựng lại trên một Supabase trống.
import { afterAll, assert, beforeAll, beforeEach, test } from 'vitest';
import { addDays, today, validate } from '../src/logic';
import { makeSeed } from '../src/seed';
import type { Db } from '../src/types';
import { audit } from './audit';
import { GOOD, table, text, type Player } from './player';
import { sleep } from './stack';
import { World } from './world';

let world: World, spare: World;
beforeAll(async () => { [world, spare] = await Promise.all([World.start(), World.start(null)]); });
beforeEach(() => world.reset(big()));
afterAll(() => Promise.all([world?.stop(), spare?.stop()]));

/** Dữ liệu mẫu cộng thêm công của mấy tháng, để một lần khôi phục phải chia thành nhiều lần gửi. */
function big(): Db {
  const db = makeSeed(today()), start = addDays(today(), -200);
  const more = Array.from({ length: 90 }, (_, i) => addDays(start, i)).flatMap(date => db.people.slice(0, 10).flatMap(p => (['S', 'C'] as const).map(shift => ({ id: `cu-${p.id}-${date}-${shift}`, person: p.id, date, shift, place: 'VP1' }))));
  return { ...db, duties: [...db.duties.filter(d => d.date >= addDays(start, 90)), ...more] };
}
/** Như nút "Lưu file sao lưu", rồi "Mở file" bằng khoá khôi phục. */
async function toFile(p: Player) {
  const b = await p.app.backend, { key, stored } = await p.app.newKey();
  await b.setBackupKey(stored, 'mat-khau-thu-123').catch(() => b.setBackupKey(stored));
  const file = await p.app.sealNow(b, p.db);
  return { file: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, key };
}
/** Như nút "Thay toàn bộ dữ liệu". */
async function restore(p: Player, db: Db) {
  await (await p.app.backend).takeSnapshot(true);
  p.app.replaceAll(db);
}
/** Phá dữ liệu: xoá, sửa, thêm ở mọi bảng. */
function wreck(p: Player) {
  p.app.update(d => {
    const gone = new Set(d.projects.slice(0, 12).map(x => x.id));
    return {
      ...d, projects: d.projects.filter(x => !gone.has(x.id)).map((x, i) => (i % 2 ? { ...x, note: 'hỏng', milestones: [] } : x)), assignments: d.assignments.filter(a => !gone.has(a.project)).slice(20),
      trips: d.trips.filter(t => !gone.has(t.project)).slice(1), customers: [{ id: 'kh-moi', name: 'Khách mới', short: '' }],
      duties: d.duties.filter((_, i) => i % 3).map((x, i) => (i % 2 ? { ...x, id: `moi-${x.id}`, place: 'CT' } : x)), people: [...d.people, { id: 'moi', name: 'Người Mới', short: 'Mới', dept: 'KT', team: '', active: true }],
    };
  });
}

test('khôi phục từ file: mọi bảng trở lại đúng như lúc sao lưu, máy nào cũng thấy', async () => {
  const boss = await world.join('quantri'), a = await world.join('ql1'), staff = await world.join('nv1'), before = await world.data();
  const { file, key } = await toFile(boss);
  await assertRejects(boss.app.openBackup(file, 'SAI0-SAI0-SAI0-SAI0-SAI0-SAI0-SAI0-SAI0'));
  wreck(a);
  await a.settled();
  await boss.settled();
  assert.notEqual(text(await world.data()), text(before));
  const opened = await boss.app.openBackup(file, key, boss.db.settings);
  assert.sameMembers(opened.staff.map(s => s.username), ['quantri', 'ql1', 'ql2', 'nv1', 'nv2', 'nv3'].map(x => `${x}@vi-du.test`));
  await restore(boss, opened.db);
  assert.deepInclude(await audit(world), { refused: 0 });
  assert.deepEqual(table(await world.data()), table(before));
  assert.isAbove(staff.db.projects.length, 0);
  // Bản chụp trước khi khôi phục đưa được về đúng lúc đó.
  assert.include((await (await boss.app.backend).snapshots()).map(s => s.kind), 'before');
});

test('đang khôi phục thì mạng chập chờn rồi mất điện: mở lại phần mềm thì khôi phục nốt', async () => {
  const boss = await world.join('quantri'), a = await world.join('ql1'), before = await world.data(), { file, key } = await toFile(boss);
  wreck(a);
  await a.settled();
  await boss.settled();
  const { db } = await boss.app.openBackup(file, key, boss.db.settings);
  Object.assign(boss.net, { lost: 0.25, mute: 0.25 });
  await (await boss.app.backend).takeSnapshot(true).catch(() => {});
  boss.app.replaceAll(db);
  await sleep(700);
  assert.isAbove(boss.state.unsaved, 0, 'đang gửi dở');
  Object.assign(boss.net, GOOD);
  await boss.open();
  assert.deepInclude(await audit(world), { refused: 0 });
  assert.deepEqual(table(await world.data()), table(before));
});

test('người khác vẫn sửa trong lúc khôi phục: dữ liệu vẫn dùng được, ai mất việc đều được báo', async () => {
  const boss = await world.join('quantri'), a = await world.join('ql1'), b = await world.join('nv1'), before = await world.data(), { file, key } = await toFile(boss);
  wreck(a);
  await a.settled();
  await boss.settled();
  const { db } = await boss.app.openBackup(file, key, boss.db.settings);
  a.edit('projects', a.db.projects[1].id, { note: 'ngay trước lúc khôi phục' }); // máy quản trị chưa kịp thấy
  await restore(boss, db);
  for (let i = 0; i < 40; i++) {
    const x = a.db.projects[i % a.db.projects.length];
    a.edit('projects', x.id, { note: `lúc khôi phục ${i}` });
    b.app.update(d => b.app.setMarks(d, [{ person: 'kt1', date: addDays(today(), -(i % 5)) }], ['S'], i % 2 ? 'VP2' : 'CT', () => b.app.newId('d')));
    await sleep(25);
  }
  const { lost } = await audit(world);
  // Khôi phục là để lấy lại những gì đã mất: việc của người khác không được làm hỏng cả một phần của nó.
  assert.deepEqual(lost.filter(x => x.startsWith('quantri')), []);
  const now = await world.data(), has = (t: 'projects' | 'assignments' | 'trips' | 'people') => (now[t] as { id: string }[]).map(x => x.id).sort();
  for (const t of ['projects', 'assignments', 'trips', 'people'] as const) assert.deepEqual(has(t), (before[t] as { id: string }[]).map(x => x.id).sort(), t);
});

test('dựng lại công ty trên một Supabase trống từ file sao lưu', async () => {
  const boss = await world.join('quantri'), before = await world.data(), { file, key } = await toFile(boss), next = await spare.join('quantri');
  assert.isEmpty(next.db.projects);
  const { db } = await next.app.openBackup(file, key, next.db.settings);
  next.app.replaceAll(db);
  await audit(spare);
  assert.deepEqual(table(await spare.data()), table(before));
  // Nhân viên vào công ty mới và làm việc tiếp được.
  const staff = await spare.join('nv1');
  staff.edit('projects', 'p1', { note: 'ở công ty mới' });
  await audit(spare);
  assert.equal((await spare.data()).projects.find(p => p.id === 'p1')?.note, 'ở công ty mới');
});

test('việc chạy đêm trên Postgres của Supabase: sao lưu, ghi đã chạy, dọn sổ pg_cron cũ', async () => {
  const jobs = await world.stack.sql<{ jobname: string; command: string }>("select jobname, command from cron.job where jobname = 'qlda-sao-luu'");
  assert.deepEqual(jobs, [{ jobname: 'qlda-sao-luu', command: 'select private.nightly()' }]);
  const left = async () => (await world.stack.sql<{ runid: number }>('select runid from cron.job_run_details where runid in (900001, 900002) order by 1')).map(r => Number(r.runid));
  await world.stack.exec("insert into cron.job_run_details (runid, jobid, username, status, start_time, end_time) values (900001, 1, 'postgres', 'succeeded', now() - interval '8 days', now() - interval '8 days'), (900002, 1, 'postgres', 'succeeded', now(), now())");
  assert.deepEqual(await left(), [900001, 900002]);
  await world.stack.exec('select private.nightly()');
  assert.deepEqual(await left(), [900002]);
  assert.lengthOf(await world.stack.sql("select 1 from private.beats where name = 'sao-luu' and note = '' and ok_at > now() - interval '1 minute'"), 1);
});

test('chỉ dọn bảng lịch sử hằng tuần khi vừa có lịch sử chuyển đi', async () => {
  const planned = async () => (await world.stack.sql<{ schedule: string; command: string }>("select schedule, command from cron.job where jobname = 'qlda-don-lich-su'"));
  const night = async () => { await world.stack.exec('select private.nightly()'); return planned(); };
  const job = [{ schedule: '30 19 * * 6', command: 'vacuum full private.log' }];
  assert.deepEqual(await night(), [], 'chưa chuyển gì');
  await world.stack.exec("insert into private.packs (first, last, since, until, rows, sha, size, device, path) values (-2, -1, now(), now(), 1, 'x', 1, 'd', 'p')");
  try {
    assert.deepEqual(await night(), job);
    assert.deepEqual(await night(), job, 'không đặt trùng');
    await world.stack.exec("update private.packs set at = now() - interval '16 days' where first = -2");
    assert.deepEqual(await night(), [], 'đã dọn xong từ lâu');
  } finally { await world.stack.exec('delete from private.packs where first = -2'); }
  assert.lengthOf(await world.stack.sql("select 1 from private.beats where name = 'don-dep' and note = ''"), 1);
});

test('sao lưu bất cứ lúc nào khi mọi người đang làm: file luôn mở lại được', async () => {
  const boss = await world.join('quantri'), a = await world.join('ql1'), b = await world.join('ql2'), { key } = await toFile(boss), bk = await boss.app.backend;
  for (let i = 0; i < 8; i++) {
    const id = a.db.projects[0].id;
    a.app.update(d => ({ ...d, projects: d.projects.filter(p => p.id !== id), assignments: d.assignments.filter(x => x.project !== id), trips: d.trips.filter(t => t.project !== id) }));
    b.app.update(d => ({ ...d, assignments: [...d.assignments, { id: `x${i}`, person: 'kt2', date: today(), kind: 'hientruong', work: '', project: id }] }));
    boss.nudge();
    const file = await boss.app.sealNow(bk, boss.db), opened = await boss.app.openBackup(file.buffer as ArrayBuffer, key);
    assert.equal(validate(opened.db), '');
    const snap = (await bk.takeSnapshot(false), (await bk.snapshots())[0]);
    assert.equal(validate(await bk.readSnapshot(snap.id)), '');
  }
  await audit(world);
});

async function assertRejects(job: Promise<unknown>) { assert.isTrue(await job.then(() => false, () => true), 'sai khoá thì không mở được'); }
