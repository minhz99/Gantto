import { deflateRawSync } from 'node:zlib';
import { assert, test } from 'vitest';
import { newer, readInstaller } from './update';

/** Gói zip tối thiểu, nén như gói artifact của GitHub. */
function pack(files: Record<string, string>): ArrayBuffer {
  const parts: Buffer[] = [], index: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), data = deflateRawSync(Buffer.from(text));
    const head = Buffer.alloc(30), dir = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50); head.writeUInt16LE(8, 8); head.writeUInt16LE(n.length, 26);
    dir.writeUInt32LE(0x02014b50); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(n.length, 28); dir.writeUInt32LE(at, 42);
    parts.push(head, n, data); index.push(dir, n);
    at += 30 + n.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(at, 16);
  const all = Buffer.concat([...parts, ...index, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}

test('so phiên bản theo số, không theo chữ', () => {
  assert.deepEqual([['0.10.0', '0.9.0'], ['0.6.0', '0.6.0'], ['0.6.0', '0.6.1'], ['1.0.0', '0.99.9']].map(([a, b]) => newer(a, b)), [true, false, false, true]);
});

test('lấy đúng file cài, phiên bản và chữ ký trong gói', async () => {
  const exe = 'Quan ly du an_0.7.0_x64-setup.exe';
  const got = await readInstaller(pack({ [exe]: 'MZ chương trình', [`${exe}.sig`]: 'chữ ký\n' }));
  assert.deepEqual([got?.version, got?.signature, new TextDecoder().decode(got?.exe)], ['0.7.0', 'chữ ký', 'MZ chương trình']);
  assert.isNull(await readInstaller(pack({ [exe]: 'MZ' })), 'thiếu chữ ký');
  assert.isNull(await readInstaller(pack({ 'a.txt': 'x' })));
  assert.isNull(await readInstaller(new TextEncoder().encode('không phải zip, dài hơn hai mươi hai byte').buffer as ArrayBuffer));
});
