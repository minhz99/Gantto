-- Lịch công tác: mỗi dòng là một chuyến đi của cả nhóm, thay cho bảng phân công bằng Excel.
-- Chỉ thêm bảng và cột mới, không đổi dòng nào đang có.

create function private.crew_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 200
    and (select coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'person', '')) between 1 and 200
      and coalesce(jsonb_typeof(x -> 'role') = 'string', false) and length(x ->> 'role') <= 60), true) from jsonb_array_elements(v) x) end
$$;
create function private.works_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 20
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 60 and coalesce(x ->> 'color' ~ '^[1-6]$', false)), true) from jsonb_array_elements(v) x) end
$$;
revoke all on function private.crew_ok(jsonb), private.works_ok(jsonb) from public, anon;
grant execute on function private.crew_ok(jsonb), private.works_ok(jsonb) to authenticated, service_role;

create table public.trips (
  id text primary key check (id <> ''),
  project text not null, -- rỗng là sự kiện. Không ràng buộc với projects, để máy chưa cập nhật vẫn xoá được dự án
  survey boolean not null, -- là mốc khảo sát của dự án
  title text not null check (length(btrim(title)) between 1 and 300),
  place text not null check (length(place) <= 300),
  "from" text not null, "to" text not null,
  month text not null, -- tháng dự kiến khi chưa có ngày
  firm boolean not null, -- kế hoạch chính thức
  people jsonb not null check (private.crew_ok(people)),
  works jsonb not null check (private.viewers_ok(works)),
  check (("from" ~ '^\d{4}-\d{2}-\d{2}$' and "to" ~ '^\d{4}-\d{2}-\d{2}$' and "from" <= "to" and month = '') or ("from" = '' and "to" = '' and month ~ '^\d{4}-\d{2}$'))
);
create index trips_project on public.trips (project);
alter table public.trips enable row level security;
revoke all on public.trips from public, anon, authenticated;
grant select, insert, update, delete on public.trips to authenticated;
-- Chỉ người quản lý xếp lịch. Quyền đọc đặt sau my_projects() ở dưới.
create policy "thêm" on public.trips for insert to authenticated with check ((select private.manages()));
create policy "sửa" on public.trips for update to authenticated using ((select private.manages())) with check ((select private.manages()));
create policy "xoá" on public.trips for delete to authenticated using ((select private.manages()));
create trigger track after insert or update or delete on public.trips for each row execute function private.track();

alter table public.settings add column works jsonb not null default '[]' check (private.works_ok(works)); -- loại việc của chuyến đi, rỗng là dùng bộ có sẵn

/* Máy chưa cập nhật gửi lên dòng thiếu cột mới thì điền giá trị trống. */
create or replace function private.fill_new_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}');
  else new.fields := coalesce(new.fields, '[]'); new.works := coalesce(new.works, '[]'); end if;
  return new;
end $$;

/* Có tên trong chuyến đi của dự án thì xem được dự án đó, như có tên trong lịch. */
create or replace function private.my_projects() returns setof text
language sql stable security definer set search_path = '' as $$
  select id from public.projects
    where private.role() = 'nhanvien'
      and (shared or private.person() in (tech, sales) or viewers ? private.person() or helpers ? private.person())
  union
  select project from public.assignments where person = private.person() and project <> ''
  union
  select project from public.trips where project <> '' and private.person() is not null and people @> jsonb_build_array(jsonb_build_object('person', private.person()))
$$;

-- Nhân viên đọc trọn chuyến không thuộc dự án nào và chuyến của dự án mình xem được.
create policy "đọc" on public.trips for select to authenticated using ((select private.manages())
  or ((select private.role()) = 'nhanvien' and (project = '' or project in (select private.my_projects()))));

/* Chuyến của dự án bị hạn chế người xem: chỉ có tên dự án, người đi, ngày, như ô khảo sát trong surveys(). */
create function private.hidden_trips() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('title', p.company, 'place', '', 'works', '[]'::jsonb,
      'people', (select coalesce(jsonb_agg(jsonb_build_object('person', x.v ->> 'person', 'role', '') order by x.n), '[]') from jsonb_array_elements(t.people) with ordinality x(v, n))) order by t.id), '[]')
  from public.trips t join public.projects p on p.id = t.project
  where private.role() = 'nhanvien' and t.project not in (select private.my_projects())
$$;
revoke all on function private.hidden_trips() from public, anon;
grant execute on function private.hidden_trips() to authenticated;

-- ---------- Các hàm ứng dụng gọi: thêm bảng trips ----------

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
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings'] loop
    if whole then
      execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t) into list;
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x where x.id in (select c.id from private.changed($1) c where c.tbl = $2)', t)
        into list using since, t;
    end if;
    if t = 'trips' then list := list || private.hidden_trips(); end if;
    out := out || jsonb_build_object(t, list);
  end loop;
  return jsonb_build_object('seq', v, 'whole', whole, 'rows', out, 'touched', case when whole then '[]' else
    (select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') from private.changed(since) c) end);
end $$;

create or replace function public.save(changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  first bigint; c record; cur jsonb; nxt jsonb; k text; cols text; n int;
  saved jsonb[] := '{}'; -- mảng Postgres, vì nối dài một jsonb lớn rất chậm khi nhập cả file Excel
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  first := private.lock_writes();
  -- Thêm và sửa theo thứ tự people, projects, assignments, duties, trips, groups, settings; xoá theo thứ tự ngược lại.
  for c in
    select r.tbl, r.id, nullif(r.b, 'null') as b, nullif(r.a, 'null') as a, r.pos from (
      select value ->> 'table' as tbl, value ->> 'id' as id, value -> 'before' as b, value -> 'after' as a,
        array_position(array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings'], value ->> 'table') as pos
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

create or replace function public.board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare everything boolean := private.manages();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object('seq', private.latest(),
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'type', p.type, 'status', p.status, 'tech', p.tech,
        'sales', p.sales, 'signed', p.signed, 'deadline', p.deadline, 'milestones', p.milestones, 'products', p.products) order by p.id), '[]')
      from public.projects p where everything or p.id in (select private.my_projects())),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from public.assignments a
      where everything or a.person = private.person() or a.project in (select private.my_projects())),
    'trips', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.trips t
      where everything or t.project = '' or t.project in (select private.my_projects())) || private.hidden_trips());
end $$;

create or replace function private.snapshot(wanted text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint := private.lock_writes(); made bigint;
begin
  if wanted = 'auto' and v = (select s.seq from private.snapshots s order by s.id desc limit 1) then return null; end if;
  insert into private.snapshots (kind, seq, data) values (wanted, v, jsonb_build_object('version', 2,
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.projects x),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.assignments x),
    'duties', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.duties x),
    'trips', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.trips x),
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'groups', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.groups x))) returning id into made;
  delete from private.snapshots s where (wanted = 'auto') = (s.kind = 'auto') and s.id not in (
    select k.id from private.snapshots k where (wanted = 'auto') = (k.kind = 'auto') order by k.id desc limit case when wanted = 'auto' then 30 else 20 end);
  return made;
end $$;
