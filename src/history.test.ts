import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, assert, test } from 'vitest';
import type { Disk } from './disk';
import { extra } from './folder';
import { copyName, moveHistory, packName, readPack, SHELF, type HistoryApi, type Pack } from './history';
import { disk } from './testdisk';
import { newKey, unseal } from './vault';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lich-su-'));
afterAll(() => fs.rmSync(tmp, { recursive: true }));

test('chuyển lịch sử: đúng ở cả hai nơi rồi mới xoá, hỏng giữa chừng thì chạy lại được', async () => {
  const dir = path.join(tmp, 'ban-sao'), hub = { device: 'd', dir: path.join(tmp, 'kho') }, { key, stored } = await newKey();
  for (const d of [dir, hub.dir]) fs.mkdirSync(d);
  const pack = (first: number, text: string): Pack => ({ first, last: first + 1, since: '2026-01-02T00:00:00Z', until: '2026-02-03T00:00:00Z', rows: 2, text, sha: createHash('sha256').update(text).digest('hex') });
  const all = [pack(1, '[{"note": "Ghi chú có dấu", "n": 1.10}]'), pack(3, '[2]')], trims: unknown[][] = [];
  let left = [...all];
  const api: HistoryApi = { historyState: async () => { throw new Error(); }, historyNext: async () => left[0] ?? null, historyTrim: async (...a) => { trims.push(a); left = left.slice(1); } };
  const go = (over = {}) => moveHistory({ disk, hub, dir, key: stored, api, ...over }), bad = (over: object) => go(over).then(() => '', (e: Error) => e.message);
  const lying = (only: string): Disk => ({ ...disk, append: async (f, d) => { const x = d.slice(); if (f.includes(only)) x[x.length >> 1] ^= 1; await disk.append(f, x); } });
  const home = path.join(hub.dir, SHELF);

  assert.match(await bad({ disk: lying('.json.gz') }), /không đúng/);
  assert.match(await bad({ disk: lying('.qlda') }), /không đúng/);
  assert.lengthOf(trims, 0, 'thiếu một nơi thì chưa xoá');
  assert.lengthOf(fs.readdirSync(dir), 0);
  assert.match(await bad({ api: { ...api, historyTrim: () => Promise.reject(new Error('mất mạng')) } }), /mất mạng/);

  assert.equal(await go(), 4);
  assert.equal(await go(), 0);
  assert.deepEqual(fs.readdirSync(home).sort(), all.map(p => `${packName(p)}.json.gz`).sort(), 'chạy lại không sinh file thừa');
  const full = path.join(home, `${packName(all[0])}.json.gz`);
  assert.deepEqual(trims[0], ['d', 2, all[0].sha, fs.statSync(full).size, full]);
  assert.equal(await readPack(disk, full, all[0].sha), all[0].text);
  const copy = path.join(dir, copyName(all[0]));
  const readCopy = async (secret: string) => ((await unseal(new Uint8Array(fs.readFileSync(copy)).buffer, secret)).data as { text: string }).text;
  assert.isFalse(fs.readFileSync(copy).includes('Ghi chú'), 'đã mã hoá');
  assert.equal(await readCopy(key), all[0].text);
  assert.match(await readCopy('sai').then(() => '', e => e.message), /không đúng/);
  assert.lengthOf(extra(fs.readdirSync(dir)), 0, 'dọn bản sao lưu cũ không đụng tới lịch sử');
  fs.writeFileSync(full, 'x');
  assert.match(await readPack(disk, full, all[0].sha).then(() => '', e => e.message), /không đúng/);
});
