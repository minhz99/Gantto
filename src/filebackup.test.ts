import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, assert, test } from 'vitest';
import { oldProjects, packProject, readPack, SHELF, toArchive, type Archive, type ArchiveApi, type Kept } from './archive';
import type { Disk } from './disk';
import { returnFiles, saveFiles, type Item } from './filebackup';
import { isOpen } from './logic';
import { makeSeed } from './seed';
import { disk } from './testdisk';
import type { Doc } from './transfer';
import { CHUNK, newKey, openBig, sealBig } from './vault';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sao-luu-')), at = (...p: string[]) => path.join(tmp, ...p);
afterAll(() => fs.rmSync(tmp, { recursive: true }));
const bytes = (n: number, seed = 1) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; b[i] = seed >> 16; } return b; };
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const doc = (n: number, file: string, over: Partial<Doc> = {}): Doc => ({ id: uuid(n), project: `p${n}`, kind: 'nop', name: path.basename(file), size: 0, ready: true, who: 'A', mine: false, at: '2026-12-01T00:00:00Z', path: file, ...over });
const { key, stored } = await newKey();
const company = (p: string) => `Công ty ${p}`;

/** Danh sách hồ sơ trong database, chỉ phần cần cho khôi phục. */
function api(list: Doc[]) {
  const packs: Archive[] = [];
  return { packs, archives: async () => ({ live: 0, list: [...packs], history: [] }), async restoreArchive(_: string, a: Kept) { const i = packs.findIndex(x => x.id === a.id); if (i < 0) packs.push({ ...a, state: 'xong', here: true }); else packs[i] = { ...packs[i], path: a.path }; }, list, docs: async () => ({ hub: null, list: [...list] }), async restoreFile(_: string, d: Omit<Doc, 'ready' | 'mine'>) { const i = list.findIndex(x => x.id === d.id), next = { ...d, ready: true, mine: false }; if (i < 0) list.push(next); else list[i] = { ...list[i], path: d.path, size: d.size }; } };
}

test('khối: đúng ở mọi cỡ, đảo khối, bớt khối, cắt đuôi hay sửa một byte đều không mở được', async () => {
  for (const n of [0, 1, CHUNK - 1, CHUNK, CHUNK + 1, 2 * CHUNK]) {
    const data = bytes(n), big = await sealBig(stored, { n }), parts = [big.head];
    for (let i = 0; ; i += CHUNK) { parts.push(await big.block(data.subarray(i, i + CHUNK), i + CHUNK >= n)); if (i + CHUNK >= n) break; }
    const open = async (file: Uint8Array) => {
      const o = await openBig(file.length, async (a, l) => file.slice(a, a + l), key), out: Uint8Array[] = [];
      for await (const b of o.blocks()) out.push(b);
      return { about: o.about, data: Buffer.concat(out) };
    };
    const whole = Buffer.concat(parts), got = await open(whole);
    assert.deepEqual(got.about, { n });
    assert.isTrue(got.data.equals(data), String(n));
    const bad = async (f: Uint8Array) => open(f).then(() => '', (e: Error) => e.message);
    const flipped = Buffer.from(whole); flipped[flipped.length - 1] ^= 1;
    assert.match(await bad(flipped), /hỏng/);
    assert.match(await bad(whole.subarray(0, whole.length - 1)), /hỏng/);
    if (parts.length > 2) assert.match(await bad(Buffer.concat(parts.slice(0, -1))), /hỏng/, 'mất khối cuối');
    if (n === 2 * CHUNK) assert.match(await bad(Buffer.concat([parts[0], parts[2], parts[1]])), /hỏng/);
    assert.match(await openBig(whole.length, async (a, l) => whole.subarray(a, a + l), (await newKey()).key).then(() => '', e => e.message), /không đúng/);
  }
}, 30_000);

test('sao lưu rồi hỏng ổ cứng: về đủ, đúng nội dung; lần sau chỉ chép phần mới', async () => {
  const home = at('goc'), dir = at('ban-sao'), back = at('may-moi');
  for (const d of [home, dir, back]) fs.mkdirSync(d);
  const a = bytes(9_000_000), files: Doc[] = [doc(1, path.join(home, 'Báo cáo.zip')), doc(2, path.join(home, 'rỗng.txt'), { kind: 'cu' }), doc(3, path.join(home, 'mất.zip')), doc(4, path.join(home, 'x'), { ready: false })];
  fs.writeFileSync(files[0].path, a);
  fs.writeFileSync(files[1].path, '');
  const save = (over = {}) => saveFiles({ disk, dir, docs: files, key: stored, company, ...over });
  assert.deepEqual(await save(), { added: 2, safe: 2, missing: ['mất.zip'], ids: [uuid(1), uuid(2)] });
  const names = fs.readdirSync(dir);
  assert.lengthOf(names, 2);
  assert.isFalse(names.some(n => n.includes('Báo') || fs.readFileSync(path.join(dir, n)).includes('Báo cáo')), 'không lộ tên');
  assert.deepEqual(await save(), { added: 0, safe: 2, missing: ['mất.zip'], ids: [uuid(1), uuid(2)] });

  // File sửa thì có bản mới, giữ thêm đúng một bản cũ.
  for (let i = 1; i <= 3; i++) { fs.writeFileSync(files[1].path, 'x'.repeat(i)); fs.utimesSync(files[1].path, 1e9 + i, 1e9 + i); assert.equal((await save()).added, 1); }
  assert.lengthOf(fs.readdirSync(dir).filter(n => n.includes(uuid(2))), 2);

  // Công ty dựng lại, danh sách trống.
  const db = api([]), go = (secret = key) => returnFiles({ disk, dir, secret, hub: { device: 'd', dir: back }, api: db });
  assert.match(await go('sai').then(() => '', e => e.message), /không đúng/);
  assert.lengthOf(db.list, 0);
  assert.deepEqual(await go(), { restored: 2, kept: 0, failed: [] });
  assert.isTrue(fs.readFileSync(path.join(back, 'Công ty p1', 'Báo cáo.zip')).equals(a));
  const second = db.list.find(d => d.id === uuid(2))!;
  assert.equal(fs.readFileSync(second.path, 'utf8'), 'xxx');
  assert.deepInclude(second, { project: 'p2', kind: 'cu', who: 'A', at: '2026-12-01T00:00:00Z' });
  assert.deepEqual(await go(), { restored: 0, kept: 2, failed: [] }, 'chạy lại không nhân đôi');
  assert.lengthOf(fs.readdirSync(path.join(back, 'Công ty p1')), 1);

  // Một bản sao hỏng thì các file khác vẫn về.
  const hurt = path.join(dir, fs.readdirSync(dir).find(n => n.includes(uuid(1)))!), f = fs.openSync(hurt, 'r+');
  fs.writeSync(f, Buffer.from([1, 2, 3]), 0, 3, 5_000_000);
  fs.closeSync(f);
  fs.rmSync(back, { recursive: true });
  fs.mkdirSync(back);
  const again = await go();
  assert.deepEqual([again.restored, again.failed.map(x => x.name)], [1, ['Báo cáo.zip']]);
  assert.deepEqual(fs.readdirSync(path.join(back, 'Đang nhận')), [], 'không để lại file dở');
}, 30_000);

test('ổ đĩa ghi sai, bị dừng, mất mạng: không để lại bản sao dở, không nhận nhầm', async () => {
  const home = at('goc2'), dir = at('ban-sao2'), back = at('may-moi2');
  for (const d of [home, dir, back]) fs.mkdirSync(d);
  const files = [doc(1, path.join(home, 'a.bin'))];
  fs.writeFileSync(files[0].path, bytes(6_000_000));
  const lying: Disk = { ...disk, append: async (p, d) => { const x = d.slice(); x[x.length - 1] ^= 1; await disk.append(p, x); } };
  assert.match(await saveFiles({ disk: lying, dir, docs: files, key: stored, company }).then(() => '', e => e.message), /không đúng/);
  assert.deepEqual(fs.readdirSync(dir), []);
  let n = 0;
  assert.equal((await saveFiles({ disk, dir, docs: files, key: stored, company, stop: () => ++n > 1 })).added, 0);
  assert.deepEqual(fs.readdirSync(dir), []);
  await saveFiles({ disk, dir, docs: files, key: stored, company });

  const db = api([]), offline = { ...db, restoreFile: () => Promise.reject(new Error('mất mạng')) };
  const r = await returnFiles({ disk, dir, secret: key, hub: { device: 'd', dir: back }, api: offline });
  assert.deepEqual(r.failed, [{ name: 'a.bin', error: 'mất mạng' }]);
  assert.deepEqual(fs.readdirSync(path.join(back, 'Công ty p1')), []);
  const late = { ...db, restoreFile: async (d: string, x: Omit<Doc, 'ready' | 'mine'>) => { await db.restoreFile(d, x); throw new Error('mất mạng'); } };
  assert.equal((await returnFiles({ disk, dir, secret: key, hub: { device: 'd', dir: back }, api: late })).restored, 1, 'đã ghi mà câu trả lời không về');
}, 30_000);

test('gói lưu trữ: đúng chữ database đưa, hỏng thì báo, đi cùng bản sao lưu và về lại được', async () => {
  const home = at('kho'), dir = at('ban-sao3'), back = at('may-moi3');
  for (const d of [home, dir, back]) fs.mkdirSync(d);
  const text = `{"project": {"note": "Ghi chú có dấu"}, "n": 1.10}`, sha = createHash('sha256').update(text).digest('hex'), kept: unknown[][] = [];
  const db = { archiveStart: async () => ({ id: uuid(7), text, sha }), archiveKept: async (...a: unknown[]) => { kept.push(a); } } as unknown as ArchiveApi;
  const hub = { device: 'd', dir: home }, p = { id: 'p7', company: 'Công ty: A/B' };
  await packProject(disk, hub, db, p);
  await packProject(disk, hub, db, p);
  const [file, ...more] = fs.readdirSync(path.join(home, SHELF)), full = path.join(home, SHELF, file), size = fs.statSync(full).size;
  assert.lengthOf(more, 0, 'chạy lại không sinh file thừa');
  assert.deepEqual(kept, [['d', 'p7', full, size, sha], ['d', 'p7', full, size, sha]]);
  assert.equal(await readPack(disk, full, sha), text);
  const lying: Disk = { ...disk, append: async (f, d) => { const x = d.slice(); x[x.length >> 1] ^= 1; await disk.append(f, x); } };
  assert.match(await packProject(lying, hub, db, p).then(() => '', e => e.message), /hỏng/);
  assert.lengthOf(kept, 2, 'gói hỏng thì không báo với database');
  assert.equal(await readPack(disk, full, sha), text, 'gói đúng trước đó còn nguyên');

  const pack: Item = { id: uuid(7), project: 'p7', kind: 'luu', name: 'A, gói lưu trữ', size, ready: true, who: '', at: '2026-12-01T00:00:00Z', path: full, sha, rows: 3 };
  assert.deepEqual((await saveFiles({ disk, dir, docs: [pack], key: stored, company })).ids, [uuid(7)]);
  const fresh = api([]), go = () => returnFiles({ disk, dir, secret: key, hub: { device: 'd', dir: back }, api: fresh });
  assert.deepEqual(await go(), { restored: 1, kept: 0, failed: [] });
  assert.lengthOf(fresh.list, 0, 'không lẫn vào danh sách hồ sơ');
  assert.deepInclude(fresh.packs[0], { id: uuid(7), project: 'p7', sha, rows: 3, size });
  assert.equal(await readPack(disk, fresh.packs[0].path, sha), text);
  assert.deepEqual(await go(), { restored: 0, kept: 1, failed: [] });
  fs.writeFileSync(full, 'x');
  assert.match(await readPack(disk, full, sha).then(() => '', e => e.message), /hỏng/);
});

test('dự án đủ cũ: đã xong, 90 ngày không ai sửa, chưa lưu trữ', () => {
  const base = makeSeed('2026-12-24'), seed = { ...base, projects: [...base.projects, { ...base.projects.find(p => !isOpen(p))!, id: 'them' }] }, now = Date.parse('2026-12-24T00:00:00Z'), ago = (d: number) => new Date(now - d * 864e5).toISOString();
  const closed = seed.projects.filter(p => !isOpen(p)), open = seed.projects.find(isOpen)!;
  assert.isAtLeast(closed.length, 4);
  const row = (project: string, d: number) => ({ project, bytes: 5, last: ago(d) });
  const history = [row(closed[0].id, 91), row(closed[1].id, 400), row(closed[2].id, 89), row(closed[3].id, 400), row(open.id, 400), row('da-xoa', 400)];
  const list = [{ id: 'x', project: closed[3].id, state: 'xong', path: '', size: 1, sha: '', rows: 1, at: ago(1), here: true }] satisfies Archive[];
  assert.deepEqual(oldProjects(seed, { live: 0, list, history }, now).map(x => x.project.id), [closed[1].id, closed[0].id]);
});

test('tự lưu trữ: chỉ khi quá 80%, lâu nhất trước, dừng dưới 65%, không tính chỗ trống chờ dọn', () => {
  const base = makeSeed('2026-12-24'), one = base.projects.find(p => !isOpen(p))!, MB = 1e6;
  const seed = { ...base, projects: Array.from({ length: 5 }, (_, i) => ({ ...one, id: `c${i}` })) };
  const all = { live: 300 * MB, list: [], history: [3, 1, 0, 2, 4].map(i => ({ project: `c${i}`, bytes: 40 * MB, last: `2025-0${i + 1}-01T00:00:00Z` })) };
  const go = (total: number, history = 300 * MB, quota: number | null = null) => toArchive(seed, all, { total, quota, parts: { history, snapshots: 0, projects: 0, duties: 0, other: 0 } }, Date.parse('2026-12-24')).map(p => p.id);
  assert.deepEqual(go(399 * MB), []);
  assert.deepEqual(go(400 * MB), ['c0', 'c1']);
  assert.deepEqual(go(480 * MB, 400 * MB), [], 'đã xoá dòng, chờ dọn');
  assert.deepEqual(go(499 * MB), ['c0', 'c1', 'c2', 'c3', 'c4'], 'hết dự án cũ thì thôi');
  assert.deepEqual(go(499 * MB, 300 * MB, 8e9), []);
});
