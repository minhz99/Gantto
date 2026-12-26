-- Hai việc: máy nhân viên tải dữ liệu nhanh hơn, và từ bản sau Gantto Admin tự nâng cấp database, không phải dán mã truy cập.
-- Chỉ thêm hàm và thay một hàm bằng bản cho cùng kết quả, không đụng tới dòng nào đang có.

/* Như cũ, chỉ khác là hỏi "ai đang gọi" một lần cho cả câu thay vì một lần cho mỗi dòng. */
create or replace function private.my_projects() returns setof text
language sql stable security definer set search_path = '' as $$
  with me as materialized (select private.person() as id, private.role() as role)
  select p.id from public.projects p, me
    where me.role = 'nhanvien' and (p.shared or me.id in (p.tech, p.sales) or p.viewers ? me.id or p.helpers ? me.id)
  union
  select a.project from public.assignments a where a.person = (select me.id from me) and a.project <> ''
  union
  select t.project from public.trips t, me where t.project <> '' and me.id is not null and t.people @> jsonb_build_array(jsonb_build_object('person', me.id))
$$;

-- ---------- Tự nâng cấp ----------
-- Quản trị không được chạy SQL tuỳ ý: database chỉ chạy file do nhà phát hành ký, bằng đúng khoá đang ký bộ cài (plugins.updater.pubkey
-- trong src-tauri/tauri.conf.json), và chỉ đúng file kế tiếp. Ký ở scripts/sign-db.mjs. Postgres không có sẵn phép kiểm chữ ký Ed25519 nên viết ở đây, theo RFC 8032.

create function private.release_key() returns bytea
language sql immutable set search_path = '' as $$ select '\x58d96c841dec261082c2d18b316459c67dac07d8614f775a8b82b192cd038840'::bytea $$;

/* Số nguyên từ dãy byte, byte thấp đứng trước. */
create function private.le(b bytea) returns numeric
language plpgsql immutable strict set search_path = '' as $$
declare v numeric := 0;
begin
  for i in reverse length(b) - 1 .. 0 loop v := v * 256 + get_byte(b, i); end loop;
  return v;
end $$;
create function private.pow_mod(base numeric, exp numeric, m numeric) returns numeric
language plpgsql immutable strict set search_path = '' as $$
declare r numeric := 1; b numeric := base % m; e numeric := exp;
begin
  while e > 0 loop
    if e % 2 = 1 then r := r * b % m; end if;
    b := b * b % m; e := div(e, 2);
  end loop;
  return r;
end $$;
/* Cộng hai điểm trên đường cong, toạ độ (X, Y, Z, T). Công thức đúng cho mọi cặp điểm, kể cả hai điểm trùng nhau. */
create function private.ed_add(a numeric[], b numeric[], p numeric, d2 numeric) returns numeric[]
language plpgsql immutable strict set search_path = '' as $$
declare
  k numeric := (a[2] - a[1] + p) * (b[2] - b[1] + p) % p; l numeric := (a[2] + a[1]) * (b[2] + b[1]) % p;
  c numeric := a[4] * d2 % p * b[4] % p; d numeric := 2 * a[3] * b[3] % p;
  e numeric := l - k + p; f numeric := d - c + p; g numeric := d + c; h numeric := l + k;
begin
  return array[e * f % p, g * h % p, f * g % p, e * h % p];
end $$;
create function private.ed25519_ok(message bytea, signature bytea, key bytea) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  p constant numeric := 57896044618658097711785492504343953926634992332820282019728792003956564819949; -- 2^255 - 19
  n constant numeric := 7237005577332262213973186563042994240857116359379907606001950938285454250989; -- số điểm của nhóm
  d constant numeric := 37095705934669439343138083508754565189542113879843219016388785533085940283555;
  root constant numeric := 19681161376707505956807079304988542015446066515923890162744021073123829784752; -- căn bậc hai của -1
  gx constant numeric := 15112221349535400772501151409588531511454012693041857206046113283949847762202;
  gy constant numeric := 46316835694926478169428394003475163141307993866256225615783033603165251855960;
  half constant numeric := 57896044618658097711785492504343953926634992332820282019728792003956564819968; -- 2^255
  s numeric; k numeric; x numeric; y numeric; u numeric; v numeric; z numeric; i int;
  base numeric[]; minus numeric[]; pair numeric[]; q numeric[] := array[0, 1, 1, 0]; a int[]; b int[];
begin
  if message is null or coalesce(length(signature), 0) <> 64 or coalesce(length(key), 0) <> 32 then return false; end if;
  s := private.le(substr(signature, 33));
  if s >= n then return false; end if;
  -- Điểm của khoá công khai, từ y và dấu của x.
  y := private.le(key) % half;
  u := (y * y - 1 + p) % p; v := (d * (y * y % p) + 1) % p;
  x := u * private.pow_mod(v, 3, p) % p * private.pow_mod(u * private.pow_mod(v, 7, p), div(p - 5, 8), p) % p;
  if v * (x * x % p) % p <> u then x := x * root % p; end if;
  if y >= p or v * (x * x % p) % p <> u or x = 0 then return false; end if;
  if x % 2 <> get_bit(key, 255) then x := p - x; end if;
  -- s·B - k·A phải ra đúng nửa đầu của chữ ký.
  k := private.le(sha512(substr(signature, 1, 32) || key || message)) % n;
  base := array[gx, gy, 1, gx * gy % p]; minus := array[p - x, y, 1, (p - x) * y % p]; pair := private.ed_add(base, minus, p, 2 * d % p);
  for i in 0 .. 252 loop a[i] := s % 2; s := div(s, 2); b[i] := k % 2; k := div(k, 2); end loop;
  for i in reverse 252 .. 0 loop
    q := private.ed_add(q, q, p, 2 * d % p);
    if a[i] + b[i] > 0 then q := private.ed_add(q, case when a[i] = 0 then minus when b[i] = 0 then base else pair end, p, 2 * d % p); end if;
  end loop;
  z := private.pow_mod(q[3], p - 2, p);
  return q[2] * z % p + half * (q[1] * z % p % 2) = private.le(substr(signature, 1, 32));
end $$;

/* Chạy các file nâng cấp đã ký: [{name, sql, sig}], theo thứ tự. Được cả, hoặc database trở lại nguyên như trước.
   Tự sao lưu trước, và mất một dòng hay đổi một giá trị cũ là huỷ, như migrate() trong src/install.ts. */
create function public.upgrade(steps jsonb) returns int
language plpgsql security definer set search_path = '' set statement_timeout = '120s' set lock_timeout = '20s' as $$
declare step record; last text; done int := 0; t text; n int; bad int := 0;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới nâng cấp được cơ sở dữ liệu.' using errcode = '42501'; end if;
  perform private.lock_writes();
  for step in select x ->> 'name' as name, x ->> 'sql' as sql, x ->> 'sig' as sig from jsonb_array_elements(steps) with ordinality e (x, i) order by i loop
    continue when exists (select from private.migrations m where m.name = step.name); -- máy khác vừa nâng cấp xong
    select max(m.name) into last from private.migrations m;
    if step.name is null or step.name <= last or step.sig !~ '^[0-9a-f]{128}$' or not private.ed25519_ok(
        convert_to(concat_ws(E'\n', 'gantto-nang-cap', last, step.name, encode(sha256(convert_to(step.sql, 'UTF8')), 'hex')), 'UTF8'), decode(step.sig, 'hex'), private.release_key()) is true then
      raise exception 'File nâng cấp không đúng chữ ký hoặc không đúng thứ tự.' using errcode = '22023';
    end if;
    if done = 0 then
      perform private.snapshot('before');
      create temp table qlda_truoc (tbl text, id text, row jsonb) on commit drop;
      for t in select c.table_name from information_schema.columns c join pg_catalog.pg_tables b on b.schemaname = c.table_schema and b.tablename = c.table_name
        where c.table_schema = 'public' and c.column_name = 'id' loop
        execute format('insert into pg_temp.qlda_truoc select %L, x.id::text, to_jsonb(x) from public.%I x', t, t);
      end loop;
    end if;
    perform set_config('search_path', 'public, extensions, pg_temp', true); -- như lúc chạy bằng mã truy cập
    execute step.sql;
    perform set_config('search_path', '', true);
    insert into private.migrations (name) values (step.name);
    done := done + 1;
  end loop;
  if done > 0 then
    for t in select distinct o.tbl from pg_temp.qlda_truoc o loop
      if to_regclass(format('public.%I', t)) is null then bad := bad + 1; continue; end if;
      execute format('select count(*) from pg_temp.qlda_truoc o left join public.%I x on x.id::text = o.id
        where o.tbl = %L and (x.id is null or exists (select from jsonb_each(o.row) e where to_jsonb(x) -> e.key is distinct from e.value))', t, t) into n;
      bad := bad + n;
    end loop;
    if bad > 0 then raise exception 'Đã dừng nâng cấp vì sẽ làm đổi % dòng dữ liệu đang có. Dữ liệu vẫn nguyên như trước.', bad using errcode = '23514'; end if;
    notify pgrst, 'reload schema';
  end if;
  return done;
end $$;

revoke all on function private.release_key(), private.le(bytea), private.pow_mod(numeric, numeric, numeric), private.ed_add(numeric[], numeric[], numeric, numeric), private.ed25519_ok(bytea, bytea, bytea) from public, anon, authenticated;
revoke all on function public.upgrade(jsonb) from public, anon;
grant execute on function public.upgrade(jsonb) to authenticated;
