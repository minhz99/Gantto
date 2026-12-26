import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, assert, test } from 'vitest';
import { copyName, copyPack, oldProjects, packProject, readCopy, readPack, SHELF, toArchive, type Archive, type ArchiveApi } from './archive';
import type { Disk } from './disk';
import { extra } from './folder';
import { isOpen } from './logic';
import { makeSeed } from './seed';
import { disk } from './testdisk';
import { newKey } from './vault';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'luu-tru-')), at = (...p: string[]) => path.join(tmp, ...p);
afterAll(() => fs.rmSync(tmp, { recursive: true }));
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const { key, stored } = await newKey();

test('gói lưu trữ: đúng chữ database đưa, hỏng thì báo; bản sao mã hoá mở được bằng khoá khôi phục', async () => {
  const home = at('kho'), dir = at('ban-sao');
  for (const d of [home, dir]) fs.mkdirSync(d);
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

  await copyPack(disk, dir, uuid(7), text, stored);
  await copyPack(disk, dir, uuid(7), text, stored);
  assert.deepEqual(fs.readdirSync(dir), [copyName(uuid(7))]);
  assert.isFalse(fs.readFileSync(path.join(dir, copyName(uuid(7)))).includes('Ghi chú'), 'đã mã hoá');
  assert.lengthOf(extra(fs.readdirSync(dir)), 0, 'dọn bản cũ không đụng tới gói');
  assert.equal(await readCopy(disk, dir, uuid(7), key), text);
  assert.match(await readCopy(disk, dir, uuid(7), 'sai').then(() => '', e => e.message), /không đúng/);
  assert.match(await readCopy(disk, dir, uuid(8), key).then(() => '', e => e.message), /không có bản sao/);
  assert.match(await copyPack(lying, dir, uuid(9), text, stored).then(() => '', e => e.message), /không đúng/);
  assert.lengthOf(fs.readdirSync(dir), 1, 'không để lại bản sao dở');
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
