-- Cài đặt riêng của từng công ty. Bảng chỉ có một dòng, chưa có dòng nào thì ứng dụng dùng giá trị mặc định.

create function private.steps_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 30
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and coalesce(x ->> 'key', '') ~ '^[^@]{1,60}$'
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 100 and coalesce(jsonb_typeof(x -> 'range') = 'boolean', false)), true)
      from jsonb_array_elements(v) x) end
$$;
revoke all on function private.steps_ok(jsonb) from public, anon;
grant execute on function private.steps_ok(jsonb) to authenticated, service_role;

create table public.settings (
  id text primary key check (id = 'company'),
  tech text not null check (length(btrim(tech)) between 1 and 40), -- tên khối làm dự án
  sales text not null check (length(btrim(sales)) between 1 and 40), -- tên khối bán hàng
  max int not null check (max between 0 and 999), -- số dự án tối đa mỗi người, 0 là không giới hạn
  steps jsonb not null check (private.steps_ok(steps)), -- mốc có sẵn của dự án mới
  office numeric not null check (office between 0 and 10), -- công của một ngày văn phòng
  trip numeric not null check (trip between 0 and 10), -- công của một ngày công tác
  "satOffice" numeric not null check ("satOffice" between 0 and 10), -- công của một ca thứ 7
  "satTrip" numeric not null check ("satTrip" between 0 and 10),
  copies boolean not null, -- có hỏi số quyển báo cáo không
  audit text not null check (length(audit) <= 60) -- tên mục "lần làm trước" của khách hàng, rỗng là không dùng
);
alter table public.settings enable row level security;
revoke all on public.settings from public, anon, authenticated;
grant select, insert, update, delete on public.settings to authenticated;
create policy "đọc" on public.settings for select to authenticated using ((select private.role()) is not null);
create policy "thêm" on public.settings for insert to authenticated with check ((select private.role()) = 'admin');
create policy "sửa" on public.settings for update to authenticated using ((select private.role()) = 'admin') with check ((select private.role()) = 'admin');
create policy "xoá" on public.settings for delete to authenticated using ((select private.role()) = 'admin');
create trigger track after insert or update or delete on public.settings for each row execute function private.track();

-- Công ty đang dùng từ trước thì giữ đúng cách tính cũ. Công ty cài mới chưa có tài khoản nào nên bỏ qua.
insert into public.settings
  select 'company', 'Kỹ thuật', 'Kinh doanh', 6,
    '[{"key":"khaosat","name":"Khảo sát","range":true},{"key":"mem","name":"Gửi BC","range":false},{"key":"cung","name":"In BC","range":false}]',
    1, 1.1, 0.5, 1, true, 'KTNL/KKKNK gần nhất'
  where exists (select 1 from public.accounts);

-- ---------- Các hàm ứng dụng gọi: thêm bảng settings ----------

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
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'groups', 'settings'] loop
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

create or replace function public.save(changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  first bigint; c record; cur jsonb; nxt jsonb; k text; cols text; n int;
  saved jsonb[] := '{}'; -- mảng Postgres, vì nối dài một jsonb lớn rất chậm khi nhập cả file Excel
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  first := private.lock_writes();
  -- Thêm và sửa theo thứ tự people, projects, assignments, duties, groups, settings; xoá theo thứ tự ngược lại.
  for c in
    select r.tbl, r.id, nullif(r.b, 'null') as b, nullif(r.a, 'null') as a, r.pos from (
      select value ->> 'table' as tbl, value ->> 'id' as id, value -> 'before' as b, value -> 'after' as a,
        array_position(array['people', 'projects', 'assignments', 'duties', 'groups', 'settings'], value ->> 'table') as pos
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
      where everything or a.person = private.person() or a.project in (select private.my_projects())));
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
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'groups', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.groups x))) returning id into made;
  delete from private.snapshots s where (wanted = 'auto') = (s.kind = 'auto') and s.id not in (
    select k.id from private.snapshots k where (wanted = 'auto') = (k.kind = 'auto') order by k.id desc limit case when wanted = 'auto' then 30 else 20 end);
  return made;
end $$;
