// Chụp lại database sau khi chạy hết supabase/migrations: bảng, ràng buộc, chỉ mục, trigger, phân quyền và thân hàm hiện hành.
// npm run schema   ghi supabase/schema.sql. Chỉ để đọc và so sánh khi sửa, không bao giờ chạy lên Supabase.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { read } from './sign-db.mjs';

const root = new URL('../', import.meta.url);
export const FILE = new URL('supabase/schema.sql', root);
const HEAD = '-- Do `npm run schema` tạo ra từ supabase/migrations, không sửa tay và không chạy lên Supabase.\n';
const OURS = "n.nspname in ('public', 'private')";

/** `stubs` là phần auth, realtime, storage giả lập, xem supabase/stubs.ts. */
export async function schemaOf(stubs) {
  const pg = new PGlite();
  try {
    await pg.exec(stubs);
    for (const m of read(new URL('supabase/migrations/', root))) await pg.exec(m.sql);
    const list = async sql => (await pg.query(sql)).rows.map(r => r.d);
    const tables = await list(`select format('-- %s.%s%s%s', n.nspname, c.relname, case when c.relrowsecurity then '' else ' KHÔNG BẬT RLS' end, E'\\n') ||
        (select string_agg(format('--   %I %s%s%s', a.attname, format_type(a.atttypid, a.atttypmod), case when a.attnotnull then ' not null' else '' end, coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), '')), E'\\n' order by a.attnum)
          from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) ||
        coalesce((select string_agg(format(E'\\n--   %s: %s', k.conname, pg_get_constraintdef(k.oid)), '' order by k.conname collate "C") from pg_constraint k where k.conrelid = c.oid and k.contype <> 'n'), '') ||
        coalesce((select string_agg(format(E'\\n--   quyền %s: %s', x.who, x.can), '' order by x.who collate "C") from (
          select coalesce(g.rolname, 'PUBLIC') as who, string_agg(e.privilege_type, ', ' order by e.privilege_type) as can from aclexplode(c.relacl) e left join pg_roles g on g.oid = e.grantee
          where e.grantee <> c.relowner group by 1) x), '') as d
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and ${OURS} order by n.nspname collate "C", c.relname collate "C"`);
    const indexes = await list(`select pg_get_indexdef(i.indexrelid) || ';' as d from pg_index i join pg_class c on c.oid = i.indexrelid join pg_namespace n on n.oid = c.relnamespace where ${OURS} order by n.nspname collate "C", c.relname collate "C"`);
    const triggers = await list(`select pg_get_triggerdef(t.oid) || ';' as d from pg_trigger t where not t.tgisinternal order by 1`);
    const policies = await list(`select format('create policy %I on %I.%I for %s to %s%s%s;', policyname, schemaname, tablename, lower(cmd), array_to_string(roles, ', '),
        coalesce(E'\\n  using (' || qual || ')', ''), coalesce(E'\\n  with check (' || with_check || ')', '')) as d from pg_policies order by schemaname collate "C", tablename collate "C", policyname collate "C"`);
    const functions = await list(`select format(E'-- gọi được: %s\\n%s;', coalesce((select string_agg(coalesce(g.rolname, 'PUBLIC'), ', ' order by g.rolname collate "C") from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) e
        left join pg_roles g on g.oid = e.grantee where e.grantee <> p.proowner), 'chỉ database'), rtrim(pg_get_functiondef(p.oid), E'\\n')) as d
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where ${OURS} order by n.nspname collate "C", p.proname collate "C", p.oid::regprocedure::text collate "C"`);
    const part = (name, items, gap = '\n') => `\n-- ---------- ${name} ----------\n\n${items.join(gap)}\n`;
    return HEAD + part('Bảng', tables, '\n\n') + part('Chỉ mục', indexes) + part('Trigger', triggers) + part('Phân quyền theo dòng', policies) + part('Hàm', functions, '\n\n');
  } finally { await pg.close(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { STUBS } = await import('../supabase/stubs.ts');
  fs.writeFileSync(FILE, await schemaOf(STUBS));
  console.log('Đã ghi supabase/schema.sql');
}
