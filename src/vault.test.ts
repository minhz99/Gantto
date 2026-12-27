import { assert, test } from 'vitest';
import { openBackup, packed } from './backup';
import { extra } from './folder';
import { makeSeed } from './seed';
import { keyId, newKey, seal, unseal } from './vault';

const db = makeSeed('2026-12-25');
const fails = (b: ArrayBuffer, p: string) => unseal(b, p).then(() => '', (e: Error) => e.message);

test('chỉ khoá khôi phục mở được file, gõ thường hay thiếu gạch vẫn được', async () => {
  const { key, stored } = await newKey(), file = await seal(db, stored);
  assert.match(key, /^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
  assert.match(key.replace(/[\s-]/g, ''), /^[0-9A-HJKMNP-TV-Z]{32}$/, '160 bit, không có I, L, O, U');
  assert.deepEqual(await unseal(file.buffer, key), { data: db, key: stored });
  assert.deepEqual((await unseal(file.buffer, ` ${key.toLowerCase().replaceAll('-', ' ')}`)).data, db);
  const raw = new TextDecoder().decode(file);
  assert.notInclude(raw, 'Bình Minh');
  assert.notInclude(raw, key.replaceAll('-', ''));
});
test('khoá của công ty khác, file bị sửa hoặc bị cắt thì không mở được', async () => {
  const a = await newKey(), b = await newKey(), file = await seal(db, a.stored);
  assert.equal(await fails(file.buffer, b.key), `Khoá khôi phục không đúng. File này dùng khoá có mã ${await keyId(a.stored)}.`);
  for (const at of [30, file.length - 5]) {
    const bad = file.slice(); bad[at] ^= 1;
    assert.notEqual(await fails(bad.buffer, a.key), '', `byte ${at}`);
  }
  assert.match(await fails(file.slice(0, 200).buffer, a.key), /hỏng/);
  assert.match(await fails(new TextEncoder().encode('{"version":2}').buffer as ArrayBuffer, 'x'), /không phải file sao lưu/);
  // Tráo phần khoá của file khác vào thì nội dung không khớp.
  const other = await seal(db, b.stored), mixed = other.slice(); mixed.set(file.slice(0, 60), 0);
  assert.notEqual(await fails(mixed.buffer, a.key), '');
});
test('file cũ có mật khẩu vẫn mở được', async () => {
  // Làm từ bản 0.15.0: seal({ xin: 'chào' }, 'mật-khẩu-dài').
  const old = Uint8Array.from(atob(OLD_FILE), c => c.charCodeAt(0));
  assert.deepEqual(await unseal(old.buffer, 'mật-khẩu-dài'), { data: { xin: 'chào' }, key: null });
  assert.match(await fails(old.buffer, 'mật-khẩu-khác'), /Sai mật khẩu/);
});
test('file sao lưu mang theo dữ liệu và danh sách tài khoản, bản cũ thì chỉ có dữ liệu', async () => {
  const { key, stored } = await newKey(), staff = [{ username: 'a@vi-du.test', name: 'A', role: 'nhanvien' as const, person: 'kt1' }];
  const at = new Date('2026-12-27T01:00:00Z');
  assert.deepEqual(await openBackup((await seal(packed(db, staff, at, 'abcdefghijklmnopqrst'), stored)).buffer, key), { db, staff, key: stored, company: 'abcdefghijklmnopqrst', at: at.toISOString() });
  assert.deepEqual(await openBackup((await seal(db, stored)).buffer, key), { db, staff: [], key: stored });
  assert.deepEqual((await openBackup(new TextEncoder().encode(JSON.stringify(db)).buffer as ArrayBuffer, '')).db, db);
});
test('chỉ dọn file do phần mềm đặt tên, giữ 30 ngày gần nhất', () => {
  const names = Array.from({ length: 32 }, (_, i) => `sao-luu-2026-${i < 20 ? '11' : '12'}-${String(i < 20 ? i + 1 : i - 19).padStart(2, '0')}.qlda`);
  assert.deepEqual(extra(['hop-dong.docx', 'sao-luu-cua-toi.qlda', ...names]), ['sao-luu-2026-11-02.qlda', 'sao-luu-2026-11-01.qlda']);
});

const OLD_FILE = 'UUxEQTEH7iDXv3SqX/o58aHDIUmY+S6n5SrH1KhZvsYBHjr4l5mxI2sxdkBwj1q79zkvxsIAZJh+f4EqaI2iPDok5al6r3m+E/wfwgsT/r0X5djd';
