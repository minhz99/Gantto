import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assert, test } from 'vitest';
import { writeShot } from './pictures';
import { disk } from './testdisk';

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'chup-'));
const data = (s: string) => new TextEncoder().encode(s);

test('lưu ảnh: trùng tên thì thêm số, không ghi đè', async () => {
  const dir = temp();
  const a = await writeShot(disk, dir + path.sep, true, 'Tổng quan 1.png', data('a')), b = await writeShot(disk, dir, true, 'Tổng quan 1.png', data('b'));
  assert.deepEqual([a, b], [path.join(dir, 'Tổng quan 1.png'), path.join(dir, 'Tổng quan 1 (2).png')]);
  assert.deepEqual([a, b].map(f => fs.readFileSync(f, 'utf8')), ['a', 'b']);
});

test('lưu ảnh: thư mục mặc định thì tự tạo, thư mục người dùng chọn mà mất thì báo lỗi', async () => {
  const gone = path.join(temp(), 'Gantto');
  let failed = false;
  try { await writeShot(disk, gone, true, 'x.png', data('x')); } catch { failed = true; }
  assert.isTrue(failed);
  assert.isFalse(fs.existsSync(gone));
  assert.equal(await writeShot(disk, gone, false, 'x.png', data('x')), path.join(gone, 'x.png'));
});
