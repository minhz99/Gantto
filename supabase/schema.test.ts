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

test('hàm hỏi quyền và hai hàm tải toàn bộ không quay lại cách chậm, tốn bộ nhớ', () => {
  const all = fs.readFileSync(FILE, 'utf8').replaceAll('\r\n', '\n'), head = (f: string) => all.split(`CREATE OR REPLACE FUNCTION ${f}(`)[1]!.split('AS $function$')[0]!;
  // Postgres 17 lập lại kế hoạch cho hàm "language sql" ở mỗi câu lệnh, xem DB-26 trong docs/db-audit/STATE.md.
  for (const f of ['on_phone', 'signed_in', 'let_in', 'role', 'person', 'manages', 'sees_duties']) assert.match(head(`private.${f}`), /LANGUAGE plpgsql/, f);
  // Trả về jsonb thì cả bộ dữ liệu nằm trong bộ nhớ hai lần, xem DB-27.
  for (const f of ['pull', 'claude_pull']) assert.match(head(`public.${f}`), /RETURNS json\n/, f);
});
