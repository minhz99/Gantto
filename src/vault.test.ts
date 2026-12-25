import { assert, test } from 'vitest';
import { makeSeed } from './seed';
import { seal, unseal } from './vault';

test('file sao lưu: mở đúng mật khẩu, không lộ nội dung, sai hoặc hỏng thì từ chối', async () => {
  const db = makeSeed('2026-12-25'), file = await seal(db, 'mật-khẩu-dài');
  assert.deepEqual(await unseal(file.buffer, 'mật-khẩu-dài'), db);
  assert.notInclude(new TextDecoder().decode(file), 'Bình Minh');
  const fails = async (b: ArrayBuffer, p: string) => unseal(b, p).then(() => '', (e: Error) => e.message);
  assert.match(await fails(file.buffer, 'mật-khẩu-khác'), /Sai mật khẩu/);
  const bad = file.slice(); bad[bad.length - 5] ^= 1;
  assert.match(await fails(bad.buffer, 'mật-khẩu-dài'), /Sai mật khẩu/);
  assert.match(await fails(new TextEncoder().encode('{"version":2}').buffer as ArrayBuffer, 'x'), /không phải file sao lưu/);
});
