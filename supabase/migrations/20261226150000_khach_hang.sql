-- Khách hàng có tên công ty và tên gọi ngắn. Loại hình dự án do quản trị đặt trong Cài đặt công ty.
-- Chỉ thêm bảng và cột. Dự án vẫn giữ tên khách hàng ở `company` và loại hình ở `type`, nên không dòng cũ nào đổi và máy chưa cập nhật vẫn chạy.
-- Dự án thuộc về khách hàng có tên gọi (hoặc tên công ty) trùng với `company`. Khách hàng chưa đặt tên gọi thì chưa cần có dòng ở đây.

create table public.customers (
  id text primary key check (length(id) between 1 and 60),
  name text not null check (length(btrim(name)) between 1 and 300), -- tên công ty đầy đủ
  short text not null default '' check (length(short) <= 300) -- tên gọi, rỗng là dùng tên công ty
);
/* Những tên mà dự án dùng để chỉ khách hàng này. */
create function private.called(c jsonb) returns text[]
language sql immutable set search_path = '' as $$ select array_remove(array[c ->> 'name', nullif(c ->> 'short', '')], null) $$;

alter table public.customers enable row level security;
revoke all on public.customers from public, anon, authenticated;
grant select, insert, update, delete on public.customers to authenticated;
-- Nhân viên chỉ thấy khách hàng của những dự án mình được xem.
create policy "đọc" on public.customers for select to authenticated using ((select private.manages())
  or name in (select p.company from public.projects p where p.id in (select private.my_projects()))
  or short <> '' and short in (select p.company from public.projects p where p.id in (select private.my_projects())));
create policy "thêm" on public.customers for insert to authenticated with check ((select private.manages()));
create policy "sửa" on public.customers for update to authenticated using ((select private.manages())) with check ((select private.manages()));
create policy "xoá" on public.customers for delete to authenticated using ((select private.manages()));
create trigger track after insert or update or delete on public.customers for each row execute function private.track();

-- ---------- Loại hình dự án ----------
-- Một dự án có nhiều loại hình thì `type` ghi các tên nối bằng " + ", nên tên không được có dấu "+".
create function private.types_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 50
    and (select count(*) = count(distinct x ->> 'key') and count(*) = count(distinct lower(btrim(x ->> 'name')))
      and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
        and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 60 and x ->> 'name' not like '%+%'), true) from jsonb_array_elements(v) x) end
$$;
revoke all on function private.called(jsonb), private.types_ok(jsonb) from public, anon;
grant execute on function private.called(jsonb), private.types_ok(jsonb) to authenticated, service_role;
alter table public.settings add column types jsonb not null default '[]' check (private.types_ok(types));

create or replace function private.fill_new_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}');
  elsif tg_table_name = 'trips' then new.step := coalesce(new.step, '');
  else new.fields := coalesce(new.fields, '[]'); new.works := coalesce(new.works, '[]'); new.marks := coalesce(new.marks, '[]'); new.jobs := coalesce(new.jobs, '[]'); new.types := coalesce(new.types, '[]'); end if;
  return new;
end $$;

-- Danh sách ban đầu lấy từ loại dự án đã gõ tay, dùng nhiều đứng trước. Phải khớp với typesFrom trong src/settings.ts.
alter table public.settings disable trigger track;
update public.settings set types = (select coalesce(jsonb_agg(jsonb_build_object('key', 'loai' || t.n, 'name', t.name) order by t.n), '[]') from (
  select g.name, row_number() over (order by g.used desc, g.name collate "C") as n from (
    select (array_agg(u.name order by u.used desc, u.name collate "C"))[1] as name, sum(u.used) as used from (
      select x.name, count(*) as used from public.projects p
        cross join lateral (select btrim(regexp_replace(s, '\s+', ' ', 'g')) as name from regexp_split_to_table(p.type, '[+]') s) x
        where length(x.name) between 1 and 60 group by x.name) u
    group by lower(u.name)) g
  order by n limit 50) t);
alter table public.settings enable trigger track;

-- ---------- Các hàm ứng dụng gọi: thêm bảng customers ----------

create or replace function private.changed_for_me(since bigint) returns table (tbl text, id text)
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person(); mine text[]; named text[]; renamed text[];
begin
  mine := array(select private.my_projects() union
    select l.id from private.log l where l.seq > since and l.tbl = 'projects' and (private.shows(l.before, me) or private.shows(l.after, me)));
  -- Tên khách hàng của những dự án đó, và riêng những tên vừa đổi: khách hàng ấy có thể vừa hiện ra hoặc không còn được xem.
  renamed := array(select n.name from private.log l cross join lateral (values (l.before ->> 'company'), (l.after ->> 'company')) n (name)
    where l.seq > since and l.tbl = 'projects' and l.id = any (mine) and n.name is not null and l.before -> 'company' is distinct from l.after -> 'company');
  named := renamed || array(select p.company from public.projects p where p.id = any (mine));
  return query select 'customers', c.id from public.customers c where private.called(to_jsonb(c)) && renamed
    union select distinct l.tbl, l.id from private.log l where l.seq > since and case l.tbl
    when 'people' then true when 'settings' then true when 'trips' then true
    when 'projects' then l.id = any (mine)
    when 'assignments' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
      or coalesce(l.before ->> 'project' = any (mine), false) or coalesce(l.after ->> 'project' = any (mine), false)
    when 'duties' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
    when 'customers' then private.called(l.before) && named or private.called(l.after) && named
    else false end;
end $$;

create or replace function public.pull(since bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v bigint := private.latest(); boss boolean := private.manages();
  t text; list jsonb; ids text[]; touched jsonb := '[]'; out jsonb := '{}';
  whole boolean := since is null or since > v or v - since > 2000 or since < private.trimmed_to();
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  if not whole and not boss then whole := private.view_moved(since); end if;
  if not whole then
    if boss then select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed(since) c;
    else select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed_for_me(since) c; end if;
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] loop
    if whole then
      execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t) into list;
      if t = 'trips' then list := list || private.hidden_trips(); end if;
    else
      ids := array(select e ->> 1 from jsonb_array_elements(touched) e where e ->> 0 = t);
      list := '[]';
      if cardinality(ids) > 0 then
        execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x where x.id = any ($1)', t) into list using ids;
        if t = 'trips' then list := list || (select coalesce(jsonb_agg(h order by h ->> 'id'), '[]') from jsonb_array_elements(private.hidden_trips()) h where h ->> 'id' = any (ids)); end if;
      end if;
    end if;
    out := out || jsonb_build_object(t, list);
  end loop;
  return jsonb_build_object('seq', v, 'whole', whole, 'rows', out, 'touched', touched);
end $$;

create or replace function public.save(changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  first bigint; c record; cur jsonb; nxt jsonb; k text; cols text; n int;
  saved jsonb[] := '{}'; -- mảng Postgres, vì nối dài một jsonb lớn rất chậm khi nhập cả file Excel
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  first := private.lock_writes();
  -- Thêm và sửa theo thứ tự people, projects, assignments, duties, trips, groups, settings, customers; xoá theo thứ tự ngược lại.
  for c in
    select r.tbl, r.id, nullif(r.b, 'null') as b, nullif(r.a, 'null') as a, r.pos from (
      select value ->> 'table' as tbl, value ->> 'id' as id, value -> 'before' as b, value -> 'after' as a,
        array_position(array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'], value ->> 'table') as pos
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
    'groups', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.groups x),
    'customers', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.customers x))) returning id into made;
  delete from private.snapshots s where (wanted = 'auto') = (s.kind = 'auto') and s.id not in (
    select k.id from private.snapshots k where (wanted = 'auto') = (k.kind = 'auto') order by k.id desc limit case when wanted = 'auto' then 30 else 20 end);
  return made;
end $$;

create or replace function public.storage_use() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare total bigint := pg_catalog.pg_database_size(pg_catalog.current_database()); parts jsonb; used bigint;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới xem được dung lượng.' using errcode = '42501'; end if;
  select jsonb_object_agg(g.part, g.size), sum(g.size) into parts, used from (
    select t.part, sum(pg_catalog.pg_total_relation_size(t.tbl::regclass))::bigint as size
    from (values ('projects', 'public.projects'), ('projects', 'public.assignments'), ('projects', 'public.trips'), ('projects', 'public.customers'),
      ('duties', 'public.duties'), ('history', 'private.log'), ('snapshots', 'private.snapshots')) t (part, tbl)
    group by t.part) g;
  return jsonb_build_object('total', total, 'quota', (select q.bytes from private.quota q), 'parts', parts || jsonb_build_object('other', greatest(total - used, 0)));
end $$;
