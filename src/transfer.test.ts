import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { afterAll, assert, test } from 'vitest';
import { bytes, freePath, safeName, type Disk } from './disk';
import { agree, inbox, LinkError, RefusedError, sendFile, takeFile, type Message, type Pipe } from './peer';
import { crc32, zipFolder } from './zipper';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ho-so-')), at = (...p: string[]) => path.join(tmp, ...p);
afterAll(() => fs.rmSync(tmp, { recursive: true }));
const disk: Disk = {
  sep: path.sep,
  async open(p) {
    const f = await fs.promises.open(p);
    return { size: (await f.stat()).size, read: async (from, n) => { const b = Buffer.alloc(n), r = await f.read(b, 0, n, from); return new Uint8Array(b.buffer, 0, r.bytesRead); }, close: () => f.close() };
  },
  stat: async p => { try { const s = fs.statSync(p); return { size: s.size, at: s.mtime }; } catch { return null; } },
  append: async (p, d) => fs.appendFileSync(p, d),
  patch: async (p, from, d) => { const f = fs.openSync(p, 'r+'); fs.writeSync(f, d, 0, d.length, from); fs.closeSync(f); },
  list: async p => fs.readdirSync(p, { withFileTypes: true }).map(e => ({ name: e.name, dir: e.isDirectory() })),
  mkdir: async p => { fs.mkdirSync(p, { recursive: true }); },
  copy: async (a, b) => fs.copyFileSync(a, b),
  rename: async (a, b) => fs.renameSync(a, b),
  remove: async p => fs.rmSync(p),
};
const noise = (n: number, seed = 1) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; b[i] = seed >> 16; } return b; };

/** Hai đầu nối trong bộ nhớ. `cut` là đứt sau bấy nhiêu byte. */
function pair(cut = Infinity, spoil = -1): [Pipe, Pipe] {
  const a = inbox(5000), b = inbox(5000);
  let sent = 0;
  const end = () => { a.fail(new LinkError('đứt')); b.fail(new LinkError('đứt')); };
  const to = (box: typeof a) => (m: Message) => {
    if (sent >= cut) { end(); throw new LinkError('đứt'); }
    if (typeof m !== 'string') { if (spoil >= sent && spoil < sent + m.byteLength) new Uint8Array(m)[spoil - sent] ^= 1; sent += m.byteLength; }
    box.put(m);
  };
  return [{ send: to(b), next: a.next, close: end }, { send: to(a), next: b.next, close: end }];
}
async function move(from: string, part: string, size: number | null, [a, b] = pair()) {
  const src = await disk.open(from), seen: number[] = [];
  const out = await Promise.allSettled([sendFile(a, src, n => seen.push(n)).catch(e => { a.close(); throw e; }), takeFile(b, disk, part, size).then(() => agree(b)).catch(e => { b.close(); throw e; })]);
  await src.close();
  return { why: out.map(r => (r.status === 'rejected' ? r.reason : null)), seen };
}

/** Đọc gói .zip theo mục lục ở cuối tệp, để đối chiếu với phần nén của ứng dụng. */
function unzip(zip: Buffer) {
  const end = zip.lastIndexOf('PK\x05\x06', undefined, 'latin1'), files = new Map<string, () => Buffer>();
  let p = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    const [size, name, at, method] = [zip.readUInt32LE(p + 20), zip.readUInt16LE(p + 28), zip.readUInt32LE(p + 42), zip.readUInt16LE(p + 10)];
    const start = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28), raw = zip.subarray(start, start + size);
    files.set(zip.toString('utf8', p + 46, p + 46 + name), () => (method ? inflateRawSync(raw) : raw));
    p += 46 + name + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  return files;
}

test('nén thư mục có tên tiếng Việt, thư mục con, file rỗng; giải nén ra đúng như cũ', async () => {
  fs.mkdirSync(at('Hồ sơ', 'Ảnh', 'trống'), { recursive: true });
  fs.writeFileSync(at('Hồ sơ', 'Báo cáo.txt'), 'nội dung '.repeat(400_000));
  fs.writeFileSync(at('Hồ sơ', 'Ảnh', 'a.jpg'), noise(5_000_000));
  fs.writeFileSync(at('Hồ sơ', 'rỗng.txt'), '');
  assert.equal(await zipFolder(disk, at('Hồ sơ'), 'Hồ sơ', at('ra.zip')), 3);
  const z = unzip(fs.readFileSync(at('ra.zip')));
  assert.sameMembers([...z.keys()], ['Hồ sơ/Báo cáo.txt', 'Hồ sơ/rỗng.txt', 'Hồ sơ/Ảnh/', 'Hồ sơ/Ảnh/a.jpg', 'Hồ sơ/Ảnh/trống/']);
  for (const [n, read] of z) if (!n.endsWith('/')) assert.isTrue(read().equals(fs.readFileSync(at(n))), n);
  assert.isBelow(fs.statSync(at('ra.zip')).size, 5_200_000);
  fs.mkdirSync(at('không có gì'));
  assert.match(await zipFolder(disk, at('không có gì'), 'x', at('x.zip')).then(() => '', e => e.message), /không có file/);
  try { execFileSync('unzip', ['-v']); } catch { return; }
  execFileSync('unzip', ['-tqq', at('ra.zip')]);
});

test('crc32 đúng chuẩn, tính nối tiếp được', () => {
  const d = new TextEncoder().encode('123456789');
  assert.equal(crc32(d), 0xcbf43926);
  assert.equal(crc32(d.subarray(4), crc32(d.subarray(0, 4))), 0xcbf43926);
});

test('chuyển file: đủ, đúng; đứt giữa chừng thì gửi tiếp phần còn lại', async () => {
  const data = noise(20_000_000);
  fs.writeFileSync(at('goc'), data);
  fs.writeFileSync(at('rong'), '');
  assert.deepEqual((await move(at('goc'), at('moi'), data.length)).why, [null, null]);
  assert.isTrue(fs.readFileSync(at('moi')).equals(data));
  assert.deepEqual((await move(at('rong'), at('rong2'), 0)).why, [null, null]);
  assert.equal(fs.statSync(at('rong2')).size, 0);

  const first = await move(at('goc'), at('dut'), data.length, pair(9_000_000));
  assert.instanceOf(first.why[0], LinkError);
  const have = fs.statSync(at('dut')).size;
  assert.isAbove(have, 1_000_000);
  const second = await move(at('goc'), at('dut'), data.length);
  assert.deepEqual(second.why, [null, null]);
  assert.equal(second.seen[0], have, 'không gửi lại từ đầu');
  assert.isTrue(fs.readFileSync(at('dut')).equals(data));
}, 30_000);

test('bản gốc đã đổi, dữ liệu hỏng, sai dung lượng: không bao giờ nhận nhầm', async () => {
  const data = noise(3_000_000, 7);
  fs.writeFileSync(at('b'), data);
  fs.writeFileSync(at('b.part'), noise(1_000_000, 8));
  const again = await move(at('b'), at('b.part'), data.length);
  assert.deepEqual([again.why, again.seen[0]], [[null, null], 0], 'phần cũ không khớp thì gửi lại từ đầu');
  assert.isTrue(fs.readFileSync(at('b.part')).equals(data));

  const spoiled = await move(at('b'), at('c.part'), data.length, pair(Infinity, 2_000_000));
  assert.instanceOf(spoiled.why[1], LinkError);
  assert.isFalse(fs.existsSync(at('c.part')));

  assert.instanceOf((await move(at('b'), at('d.part'), 5)).why[1], RefusedError, 'khác dung lượng đã khai');
  assert.isFalse(fs.existsSync(at('d.part')));
  const [a, b] = pair(), taking = takeFile(b, disk, at('e.part'), 10).catch(e => e);
  await a.next();
  a.send(JSON.stringify({ size: 10, at: 0 }));
  a.send(new ArrayBuffer(11));
  assert.instanceOf(await taking, RefusedError, 'gửi quá');
});

test('tên file từ máy khác không trỏ ra ngoài thư mục, không ghi đè', async () => {
  for (const [given, want] of [['..\\..\\Windows\\a.exe', 'Windows a.exe'], ['../../etc/passwd', 'etc passwd'], ['C:\\x.zip', 'C x.zip'], ['..', 'ho-so'], ['', 'ho-so'], ['nul.txt', '_nul.txt'], ['com¹.txt', '_com¹.txt'], ['con .txt', '_con.txt'], ['Báo cáo.zip. .', 'Báo cáo.zip'], ['a\u202egpj.exe', 'a gpj.exe']]) assert.equal(safeName(given), want);
  assert.notMatch(safeName('📁'.repeat(200)), /\p{Surrogate}/u);
  assert.isAtMost(safeName('x'.repeat(500) + '.zip').length, 124);
  assert.match(safeName('x'.repeat(500) + '.zip'), /\.zip$/);
  fs.writeFileSync(at('y.zip'), '');
  fs.writeFileSync(at('y (2).zip'), '');
  assert.equal(await freePath(disk, tmp, 'y.zip'), at('y (3).zip'));
  assert.deepEqual([0, 999, 1500, 86_400_000].map(bytes), ['0 B', '999 B', '1,5 KB', '82 MB']);
});
