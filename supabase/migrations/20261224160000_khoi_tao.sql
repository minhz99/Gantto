-- Bảng dữ liệu, phân quyền theo dòng và các hàm mà ứng dụng gọi.
-- Tên cột trùng tên trường trong src/types.ts, nên bản ghi đi thẳng giữa Postgres và giao diện.
-- Ngày là chuỗi YYYY-MM-DD, chuỗi rỗng nghĩa là chưa có, giống trong ứng dụng.

create schema private; -- không mở ra API
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------- Bảng ----------

create function private.milestones_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(m) = 'object'
        and jsonb_typeof(m -> 'key') is not distinct from 'string' and jsonb_typeof(m -> 'name') is not distinct from 'string'
        and coalesce(m ->> 'plan' ~ '^(\d{4}-\d{2}-\d{2})?$', false) and coalesce(m ->> 'done' ~ '^(\d{4}-\d{2}-\d{2})?$', false))
        and count(distinct m ->> 'key') = count(*)
      from jsonb_array_elements(v) m), true) end
$$;

create table public.people (
  id text primary key check (id <> ''),
  name text not null, short text not null,
  dept text not null check (dept in ('KT', 'KD')),
  active boolean not null
);
create table public.projects (
  id text primary key check (id <> ''),
  code text not null, company text not null, type text not null,
  status text not null check (status in ('auto', 'sap', 'lam', 'viet', 'tamdung', 'xong')),
  tech text not null, sales text not null,
  signed text not null check (signed ~ '^(\d{4}-\d{2}-\d{2})?$'),
  deadline text not null check (deadline ~ '^(\d{4}-\d{2}-\d{2})?$'),
  milestones jsonb not null check (private.milestones_ok(milestones)),
  industry text not null, toe numeric not null, address text not null, contact text not null,
  proposed text not null, applied text not null, note text not null
);
create table public.assignments (
  id text primary key check (id <> ''),
  person text not null references public.people (id),
  date text not null check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  kind text not null check (kind in ('khaosat', 'hientruong', 'nghi', 'trong', 'dichuyen', 'baocao', 'dihoc')),
  project text not null
);
create table public.duties (
  id text primary key check (id <> ''),
  person text not null references public.people (id),
  date text not null check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  place text not null check (place in ('CT', 'VP1', 'VP2', 'VP', 'NP')),
  shift text not null check (shift in ('S', 'C'))
);
create index on public.projects (tech);
create index on public.projects (sales);
create index on public.assignments (person);
create index on public.assignments (project);
create index on public.duties (person);

-- Mỗi người đăng nhập một dòng. Có tài khoản trong auth.users mà không có dòng ở đây thì không thấy gì.
create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  name text not null check (name <> ''),
  role text not null check (role in ('admin', 'dieuphoi', 'nhanvien', 'xem')),
  person text not null default '',
  active boolean not null default true,
  must_change boolean not null default true
);

-- Lịch sử sửa đổi. Số thứ tự cũng là phiên bản dữ liệu, để máy khách chỉ tải phần mới.
create table private.log (
  seq bigint generated always as identity primary key,
  at timestamptz not null default now(),
  who uuid, tbl text not null, id text not null, before jsonb, after jsonb
);

-- ---------- Ai đang gọi ----------
-- security definer để đọc accounts và projects mà không vướng chính sách của chúng (nếu không sẽ gọi vòng).

create function private.role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.accounts where id = (select auth.uid()) and active
$$;
create function private.person() returns text
language sql stable security definer set search_path = '' as $$
  select nullif(person, '') from public.accounts where id = (select auth.uid()) and active
$$;
create function private.manages() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.role() in ('admin', 'dieuphoi'), false)
$$;
/* "Dự án của mình": đang phụ trách, hoặc có tên trong lịch của dự án đó. */
create function private.my_projects() returns setof text
language sql stable security definer set search_path = '' as $$
  select id from public.projects where private.person() in (tech, sales)
  union
  select project from public.assignments where person = private.person() and project <> ''
$$;

-- ---------- Phân quyền theo dòng ----------

alter table public.people enable row level security;
alter table public.projects enable row level security;
alter table public.assignments enable row level security;
alter table public.duties enable row level security;
alter table public.accounts enable row level security;
alter table private.log enable row level security;

revoke all on public.people, public.projects, public.assignments, public.duties, public.accounts from public, anon, authenticated;
grant select, insert, update, delete on public.people, public.projects, public.assignments, public.duties to authenticated;
grant select, update (name, role, person, active) on public.accounts to authenticated;
grant select, insert, update, delete on public.accounts to service_role; -- hàm accounts dùng để tạo tài khoản

-- Tài khoản 'xem' không đọc bảng nào, chỉ gọi được board() bên dưới.
create policy "đọc" on public.people for select to authenticated using ((select private.role()) in ('admin', 'dieuphoi', 'nhanvien'));
create policy "đọc" on public.projects for select to authenticated
  using ((select private.manages()) or ((select private.role()) = 'nhanvien' and id in (select private.my_projects())));
create policy "đọc" on public.assignments for select to authenticated
  using ((select private.manages()) or ((select private.role()) = 'nhanvien'
    and (person = (select private.person()) or project in (select private.my_projects()))));
create policy "đọc" on public.duties for select to authenticated
  using ((select private.manages()) or ((select private.role()) = 'nhanvien' and person = (select private.person())));

create policy "thêm" on public.people for insert to authenticated with check ((select private.manages()));
create policy "sửa" on public.people for update to authenticated using ((select private.manages())) with check ((select private.manages()));
create policy "xoá" on public.people for delete to authenticated using ((select private.manages()));
create policy "thêm" on public.assignments for insert to authenticated with check ((select private.manages()));
create policy "sửa" on public.assignments for update to authenticated using ((select private.manages())) with check ((select private.manages()));
create policy "xoá" on public.assignments for delete to authenticated using ((select private.manages()));
create policy "thêm" on public.duties for insert to authenticated with check ((select private.manages()));
create policy "sửa" on public.duties for update to authenticated using ((select private.manages())) with check ((select private.manages()));
create policy "xoá" on public.duties for delete to authenticated using ((select private.manages()));

create policy "thêm" on public.projects for insert to authenticated with check ((select private.manages()));
create policy "xoá" on public.projects for delete to authenticated using ((select private.manages()));
-- Nhân viên sửa dự án mình phụ trách. Trigger keep_leads chặn việc đổi người phụ trách.
create policy "sửa" on public.projects for update to authenticated
  using ((select private.manages()) or ((select private.role()) = 'nhanvien' and (select private.person()) in (tech, sales)))
  with check ((select private.manages()) or ((select private.role()) = 'nhanvien' and (select private.person()) in (tech, sales)));

create policy "đọc" on public.accounts for select to authenticated using (id = (select auth.uid()) or (select private.role()) = 'admin');
create policy "sửa" on public.accounts for update to authenticated using ((select private.role()) = 'admin') with check ((select private.role()) = 'admin');

-- ---------- Ràng buộc ----------

create function private.keep_leads() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() = 'nhanvien' and (new.id, new.tech, new.sales) is distinct from (old.id, old.tech, old.sales) then
    raise exception 'Chỉ điều phối mới đổi được người phụ trách.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger keep_leads before update on public.projects for each row execute function private.keep_leads();

-- Cột tham chiếu được để rỗng nên không dùng được khoá ngoại.
create function private.check_refs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  if tg_op = 'DELETE' then
    ok := case tg_table_name
      when 'people' then not exists (select from public.projects where old.id in (tech, sales))
      else not exists (select from public.assignments where project = old.id) end;
  elsif tg_table_name = 'projects' then
    ok := (new.tech = '' or exists (select from public.people where id = new.tech))
      and (new.sales = '' or exists (select from public.people where id = new.sales));
  else
    ok := new.project = '' or exists (select from public.projects where id = new.project);
  end if;
  if not ok then raise exception 'Bản ghi trỏ tới mục không tồn tại.' using errcode = '23503'; end if;
  return coalesce(new, old);
end $$;
create trigger check_refs before insert or update of tech, sales on public.projects for each row execute function private.check_refs();
create trigger check_refs before insert or update of project on public.assignments for each row execute function private.check_refs();
create trigger check_unused before delete on public.projects for each row execute function private.check_refs();
create trigger check_unused before delete on public.people for each row execute function private.check_refs();

create function private.keep_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from public.accounts where role = 'admin' and active) then
    raise exception 'Phải còn ít nhất một tài khoản quản trị đang hoạt động.' using errcode = '23514';
  end if;
  return null;
end $$;
create trigger keep_admin after update on public.accounts for each statement execute function private.keep_admin();

-- ---------- Lịch sử và báo có thay đổi ----------

-- Mỗi lúc chỉ một người ghi, để số thứ tự trong log đúng thứ tự hoàn tất.
create function private.lock_writes() returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7131);
  return coalesce((select max(seq) from private.log), 0);
end $$;

create function private.track() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_writes();
  insert into private.log (who, tbl, id, before, after) values ((select auth.uid()), tg_table_name, coalesce(new.id, old.id),
    case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
create trigger track after insert or update or delete on public.people for each row execute function private.track();
create trigger track after insert or update or delete on public.projects for each row execute function private.track();
create trigger track after insert or update or delete on public.assignments for each row execute function private.track();
create trigger track after insert or update or delete on public.duties for each row execute function private.track();

-- Chỉ báo là có thay đổi, không gửi nội dung. Máy nhận tự tải lại qua hàm có phân quyền.
-- Báo hỏng thì vẫn phải lưu được, máy khách còn tự hỏi lại định kỳ.
create function private.announce(event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, event, 'qlda', true);
exception when others then raise warning 'Không báo được thay đổi: %', sqlerrm;
end $$;

create function private.accounts_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.announce('accounts');
  return null;
end $$;
create trigger announce after update on public.accounts for each statement execute function private.accounts_changed();

do $$ begin
  if to_regclass('realtime.messages') is not null then
    create policy "nghe báo thay đổi" on realtime.messages for select to authenticated
      using ((select private.role()) is not null and (select realtime.topic()) = 'qlda' and extension = 'broadcast');
  end if;
end $$;

-- ---------- Hàm ứng dụng gọi ----------

/* Tải dữ liệu. Có `since` thì chỉ trả phần đổi sau phiên bản đó. Chạy bằng quyền người gọi nên RLS vẫn lọc.
   Nhân viên luôn nhận bản đầy đủ của mình, vì đổi người phụ trách làm đổi cả những dòng không nằm trong log. */
create function private.latest() returns bigint
language sql stable security definer set search_path = '' as $$ select coalesce(max(seq), 0) from private.log $$;
create function private.changed(since bigint) returns table (tbl text, id text)
language sql stable security definer set search_path = '' as $$ select distinct l.tbl, l.id from private.log l where l.seq > since $$;

create function public.pull(since bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v bigint := private.latest();
  t text; list jsonb; out jsonb := '{}';
  whole boolean := since is null or since > v or v - since > 2000 or not private.manages();
begin
  if coalesce(private.role(), 'xem') = 'xem' then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties'] loop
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
create function public.save(changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  first bigint; c record; cur jsonb; nxt jsonb; k text; cols text; n int;
  saved jsonb[] := '{}'; -- mảng Postgres, vì nối dài một jsonb lớn rất chậm khi nhập cả file Excel
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  first := private.lock_writes();
  -- Thêm và sửa theo thứ tự people, projects, assignments, duties; xoá theo thứ tự ngược lại.
  for c in
    select r.tbl, r.id, nullif(r.b, 'null') as b, nullif(r.a, 'null') as a, r.pos from (
      select value ->> 'table' as tbl, value ->> 'id' as id, value -> 'before' as b, value -> 'after' as a,
        array_position(array['people', 'projects', 'assignments', 'duties'], value ->> 'table') as pos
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
create function public.board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare everything boolean := private.role() in ('admin', 'dieuphoi', 'xem');
begin
  if everything is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object('seq', private.latest(),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'type', p.type, 'status', p.status, 'tech', p.tech,
        'sales', p.sales, 'signed', p.signed, 'deadline', p.deadline, 'milestones', p.milestones) order by p.id), '[]')
      from public.projects p where everything or p.id in (select private.my_projects())),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from public.assignments a
      where everything or a.person = private.person() or a.project in (select private.my_projects())));
end $$;

/* Máy khách hỏi định kỳ, thấy số mới hơn thì mới tải. */
create function public.version() returns bigint
language plpgsql stable security invoker set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return private.latest();
end $$;

/* Hàm accounts dùng để biết người gọi có phải quản trị không. */
create function public.my_role() returns text
language sql stable security invoker set search_path = '' as $$ select private.role() $$;

create function public.password_changed() returns void
language sql security definer set search_path = '' as $$ update public.accounts set must_change = false where id = (select auth.uid()) $$;

/* Chạy một lần trong SQL Editor để có quản trị đầu tiên. Không ai gọi được qua API. */
create function private.make_admin(email text) returns text
language plpgsql set search_path = '' as $$
declare u uuid := (select id from auth.users where auth.users.email = lower(make_admin.email));
begin
  if u is null then raise exception 'Chưa có người dùng % trong Authentication, Users.', email; end if;
  insert into public.accounts (id, username, name, role, must_change) values (u, lower(email), 'Quản trị', 'admin', false)
    on conflict (id) do update set role = 'admin', active = true;
  return 'Đã đặt làm quản trị.';
end $$;

-- ---------- Quyền gọi hàm ----------
-- Supabase có thể tự cấp quyền cho anon với hàm mới, nên thu hồi đích danh rồi cấp lại.

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.pull(bigint), public.save(jsonb), public.board(), public.my_role(), public.version(), public.password_changed() from public, anon;
grant execute on function private.milestones_ok(jsonb), private.role(), private.person(), private.manages(), private.my_projects(),
  private.lock_writes(), private.latest(), private.changed(bigint), private.announce(text) to authenticated;
grant execute on function public.pull(bigint), public.save(jsonb), public.board(), public.my_role(), public.version(), public.password_changed() to authenticated;
