-- Người hỗ trợ, thông tin khách hàng mới, mốc theo khoảng thời gian, nhóm người xem, và bỏ quyền "Chỉ xem".
-- Không xoá cột hay dữ liệu nào. Chạy trước khi cài bản ứng dụng 0.3.0; bản cũ vẫn xem và sửa được, chỉ không thêm được dự án mới.

-- ---------- Mốc theo khoảng: có thêm trường from, không bắt buộc ----------

create or replace function private.milestones_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(m) = 'object'
        and jsonb_typeof(m -> 'key') is not distinct from 'string' and jsonb_typeof(m -> 'name') is not distinct from 'string'
        and coalesce(m ->> 'plan' ~ '^(\d{4}-\d{2}-\d{2})?$', false) and coalesce(m ->> 'done' ~ '^(\d{4}-\d{2}-\d{2})?$', false)
        and (not m ? 'from' or coalesce(m ->> 'from' ~ '^\d{4}-\d{2}-\d{2}$' and m ->> 'from' <= m ->> 'plan', false)))
        and count(distinct m ->> 'key') = count(*)
      from jsonb_array_elements(v) m), true) end
$$;

-- ---------- Dự án ----------

alter table public.projects
  add column helpers jsonb not null default '[]' check (private.viewers_ok(helpers)),
  add column phone text not null default '',
  add column "auditYear" text not null default '' check ("auditYear" ~ '^(\d{4})?$'),
  add column "auditBy" text not null default '',
  add column "firstAudit" boolean not null default false,
  add column copies integer not null default 0 check (copies >= 0);

-- Người hỗ trợ xem được dự án. Quyền sửa vẫn chỉ của người phụ trách.
create or replace function private.my_projects() returns setof text
language sql stable security definer set search_path = '' as $$
  select id from public.projects
    where private.role() = 'nhanvien'
      and (shared or private.person() in (tech, sales) or viewers ? private.person() or helpers ? private.person())
  union
  select project from public.assignments where person = private.person() and project <> ''
$$;

create or replace function private.keep_leads() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() = 'nhanvien' and (new.id, new.tech, new.sales, new.helpers, new.shared, new.viewers)
    is distinct from (old.id, old.tech, old.sales, old.helpers, old.shared, old.viewers) then
    raise exception 'Chỉ điều phối mới đổi được người phụ trách, người hỗ trợ và quyền xem.' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------- Nhóm người xem, chỉ quản lý dùng ----------

create table public.groups (
  id text primary key check (id <> ''),
  name text not null check (name <> ''),
  members jsonb not null check (private.viewers_ok(members))
);
alter table public.groups enable row level security;
revoke all on public.groups from public, anon, authenticated;
grant select, insert, update, delete on public.groups to authenticated;
create policy "đọc" on public.groups for select to authenticated using ((select private.manages()));
create policy "thêm" on public.groups for insert to authenticated with check ((select private.manages()));
create policy "sửa" on public.groups for update to authenticated using ((select private.manages())) with check ((select private.manages()));
create policy "xoá" on public.groups for delete to authenticated using ((select private.manages()));
create trigger track after insert or update or delete on public.groups for each row execute function private.track();

-- ---------- Bỏ quyền "Chỉ xem" ----------
-- Tài khoản cũ thành nhân viên không gắn với ai: chỉ thấy dự án Công khai, không sửa được gì.
-- Chỉ chạy khi có tài khoản như vậy, vì sửa bảng accounts đòi phải có sẵn một quản trị.
do $$ begin
  if exists (select from public.accounts where role = 'xem') then
    update public.accounts set role = 'nhanvien', person = '' where role = 'xem';
  end if;
end $$;
alter table public.accounts drop constraint accounts_role_check;
alter table public.accounts add constraint accounts_role_check check (role in ('admin', 'dieuphoi', 'nhanvien'));

-- ---------- Các hàm ứng dụng gọi: thêm bảng groups, bỏ quyền xem ----------

create or replace function public.pull(since bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v bigint := private.latest();
  t text; list jsonb; out jsonb := '{}';
  whole boolean := since is null or since > v or v - since > 2000 or not private.manages();
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'groups'] loop
    if whole then
      execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t) into list;
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x where x.id in (select c.id from private.changed($1) c where c.tbl = $2)', t)
        into list using since, t;
    end if;
    out := out || jsonb_build_object(t, list);
  end loop;
  return jsonb_build_object('seq', v, 'whole', whole, 'rows', out, 'touched', case when whole then '[]' else
    (select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') from private.changed(since) c) end);
end $$;

/* Ghi một nhóm thay đổi, được cả nhóm hoặc không gì cả. Ghép theo từng trường, giống merge() trong src/changes.ts. */
create or replace function public.save(changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  first bigint; c record; cur jsonb; nxt jsonb; k text; cols text; n int;
  saved jsonb[] := '{}'; -- mảng Postgres, vì nối dài một jsonb lớn rất chậm khi nhập cả file Excel
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  first := private.lock_writes();
  -- Thêm và sửa theo thứ tự people, projects, assignments, duties, groups; xoá theo thứ tự ngược lại.
  for c in
    select r.tbl, r.id, nullif(r.b, 'null') as b, nullif(r.a, 'null') as a, r.pos from (
      select value ->> 'table' as tbl, value ->> 'id' as id, value -> 'before' as b, value -> 'after' as a,
        array_position(array['people', 'projects', 'assignments', 'duties', 'groups'], value ->> 'table') as pos
      from jsonb_array_elements(changes)) r
    order by nullif(r.a, 'null') is null, case when nullif(r.a, 'null') is null then -r.pos else r.pos end
  loop
    if c.pos is null or c.id is null or (c.a is null and c.b is null) or (c.a is not null and c.a ->> 'id' is distinct from c.id) then
      raise exception 'Thay đổi không hợp lệ.' using errcode = '22023';
    end if;
    execute format('select to_jsonb(x) from public.%I x where x.id = $1', c.tbl) into cur using c.id;
    continue when cur is not distinct from c.a;
    if (c.b is null) <> (cur is null) then raise sqlstate 'PT409' using message = 'conflict'; end if;
    if c.a is null then
      if cur <> c.b then raise sqlstate 'PT409' using message = 'conflict'; end if;
      execute format('delete from public.%I x where x.id = $1', c.tbl) using c.id;
      nxt := null;
    elsif c.b is null then
      execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', c.tbl, c.tbl) using c.a;
      nxt := c.a;
    else
      nxt := cur;
      for k in select jsonb_object_keys(c.b || c.a) loop
        continue when c.b -> k is not distinct from c.a -> k or cur -> k is not distinct from c.a -> k;
        if cur -> k is distinct from c.b -> k then raise sqlstate 'PT409' using message = 'conflict'; end if;
        nxt := nxt || jsonb_build_object(k, c.a -> k);
      end loop;
      continue when nxt = cur;
      select string_agg(format('%I', attname), ', ' order by attnum) into cols from pg_catalog.pg_attribute
        where attrelid = format('public.%I', c.tbl)::regclass and attnum > 0 and not attisdropped;
      execute format('update public.%I x set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where x.id = $2', c.tbl, cols, cols, c.tbl)
        using nxt, c.id;
    end if;
    -- RLS không báo lỗi khi sửa hoặc xoá dòng không được phép, chỉ không đụng tới dòng nào.
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Bạn không có quyền sửa mục này.' using errcode = '42501'; end if;
    saved := array_append(saved, jsonb_build_object('table', c.tbl, 'id', c.id, 'before', cur, 'after', nxt));
  end loop;
  if cardinality(saved) > 0 then perform private.announce('db'); end if;
  return jsonb_build_object('from', first, 'seq', private.lock_writes(), 'saved', to_jsonb(saved));
end $$;

/* Dữ liệu cho trang chỉ xem: đủ để vẽ Gantt và lịch, không có khách hàng liên hệ, địa chỉ, ghi chú, số hợp đồng. */
create or replace function public.board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare everything boolean := private.manages();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object('seq', private.latest(),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'type', p.type, 'status', p.status, 'tech', p.tech,
        'sales', p.sales, 'signed', p.signed, 'deadline', p.deadline, 'milestones', p.milestones) order by p.id), '[]')
      from public.projects p where everything or p.id in (select private.my_projects())),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from public.assignments a
      where everything or a.person = private.person() or a.project in (select private.my_projects())));
end $$;
