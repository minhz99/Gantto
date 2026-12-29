// supabase/schema.sql phải đúng là database sau khi chạy hết migration, để đọc và so khi sửa quyền hay thân hàm.
import fs from 'node:fs';
import { assert, test } from 'vitest';
// @ts-expect-error script thuần JavaScript, không có khai báo kiểu
import { FILE, schemaOf } from '../scripts/schema.mjs';
import { STUBS } from './stubs';

test('bản chụp schema khớp với các file nâng cấp', async () => {
  const now = (await schemaOf(STUBS) as string).split('\n'), kept = fs.readFileSync(FILE, 'utf8').replaceAll('\r\n', '\n').split('\n');
  const at = now.findIndex((l, i) => l !== kept[i]);
  assert.isTrue(at < 0 && now.length === kept.length, `Chạy "npm run schema" rồi xem lại phần đổi. Lệch từ dòng ${at + 1}: ${now[at]}`);
  assert.notInclude(now.join('\n'), 'KHÔNG BẬT RLS');
}, 60_000);
