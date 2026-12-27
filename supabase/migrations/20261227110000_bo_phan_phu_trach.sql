-- Một dự án có nhiều vai trò phụ trách, mỗi vai trò có thể nhiều người. Người đầu tiên của kỹ thuật và kinh doanh vẫn nằm ở cột tech, sales
-- như trước, cột units ghi các vai trò và những người thêm, rỗng là dự án cũ. Cột phase là giai đoạn công ty tự thêm, rỗng là không có. Chỉ thêm cột và thay hàm, không dòng cũ nào đổi, máy chưa cập nhật vẫn chạy.

create function private.units_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 50
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and jsonb_typeof(x -> 'n') is not distinct from 'number' and (x ->> 'n')::numeric between 1 and 20 and (x ->> 'n')::numeric = trunc((x ->> 'n')::numeric)
      and jsonb_typeof(x -> 'people') is not distinct from 'array' and private.viewers_ok(x -> 'people')), true)
      from jsonb_array_elements(v) x) end
$$;
revoke all on function private.units_ok(jsonb) from public, anon;
grant execute on function private.units_ok(jsonb) to authenticated, service_role;
alter table public.projects add column units jsonb not null default '[]' check (private.units_ok(units));
alter table public.projects add column phase text not null default '' check (length(phase) <= 60); -- chỉ có nghĩa khi status là 'lam'

/* Người này có phụ trách dự án không, ở bất kỳ vai trò nào. Phải khớp với leadsOf trong src/units.ts. */
create function private.leads(tech text, sales text, units jsonb, me text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(me, '') <> '' and (coalesce(me in (tech, sales), false)
    or coalesce(units @> jsonb_build_array(jsonb_build_object('people', jsonb_build_array(me))), false))
$$;
revoke all on function private.leads(text, text, jsonb, text) from public, anon;
grant execute on function private.leads(text, text, jsonb, text) to authenticated, service_role;

/* Như trước, thêm cột units, phase cho máy chưa cập nhật gửi dự án mới lên. */
create or replace function private.fill_new_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}'); new.units := coalesce(new.units, '[]'); new.phase := coalesce(new.phase, '');
  elsif tg_table_name = 'trips' then new.step := coalesce(new.step, ''); new.gear := coalesce(new.gear, '[]');
  elsif tg_table_name = 'people' then new.team := coalesce(new.team, '');
  elsif tg_table_name = 'assignments' then new.work := coalesce(new.work, '');
  else new.fields := coalesce(new.fields, '[]'); new.works := coalesce(new.works, '[]'); new.marks := coalesce(new.marks, '[]'); new.jobs := coalesce(new.jobs, '[]'); new.types := coalesce(new.types, '[]'); new.rules := coalesce(new.rules, '{}'); end if;
  return new;
end $$;

-- ---------- Quyền xem và sửa ----------

/* Vai trò này thuộc nhóm nào theo bộ phận của nó: 'KT', 'KD', hoặc rỗng khi dành cho mọi bộ phận. `rules` là cài đặt của công ty. Phải khớp với baseOf trong src/units.ts. */
create function private.base_of(rules jsonb, role text) returns text
language sql immutable set search_path = '' as $$
  with u as (select coalesce((select x ->> 'unit' from jsonb_array_elements(coalesce(rules -> 'roles', '[]')) x where x ->> 'key' = role limit 1), role) as unit)
  select case when u.unit in ('', 'KD') then u.unit else coalesce((select t ->> 'base' from jsonb_array_elements(coalesce(rules -> 'teams', '[]')) t where t ->> 'key' = u.unit limit 1), 'KT') end from u
$$;
revoke all on function private.base_of(jsonb, text) from public, anon, authenticated;

/* Người này có sửa được dự án mình phụ trách không. Quản trị chọn được vai trò chỉ xem ở rules.roles, chưa đặt thì mọi người phụ trách đều sửa được.
   Phải khớp với canWrite trong src/units.ts. */
create function private.edits(tech text, sales text, units jsonb, me text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb := (select s.rules from public.settings s limit 1); readers text[]; tech_key text; sales_key text;
begin
  if not private.leads(tech, sales, units, me) then return false; end if;
  readers := array(select x ->> 'key' from jsonb_array_elements(coalesce(r -> 'roles', '[]')) x where x -> 'read' = 'true');
  if cardinality(readers) = 0 then return true; end if;
  select u.x ->> 'key' into tech_key from jsonb_array_elements(units) with ordinality u (x, i) where private.base_of(r, u.x ->> 'key') = 'KT' order by u.i limit 1;
  select u.x ->> 'key' into sales_key from jsonb_array_elements(units) with ordinality u (x, i) where private.base_of(r, u.x ->> 'key') = 'KD' order by u.i limit 1;
  return (me = tech and coalesce(tech_key, 'KT') <> all (readers)) or (me = sales and coalesce(sales_key, 'KD') <> all (readers))
    or exists (select from jsonb_array_elements(units) u where u -> 'people' ? me and u ->> 'key' <> all (readers));
end $$;
revoke all on function private.edits(text, text, jsonb, text) from public, anon;
grant execute on function private.edits(text, text, jsonb, text) to authenticated, service_role;

create or replace function private.my_projects() returns setof text
language sql stable security definer set search_path = '' as $$
  with me as materialized (select private.person() as id, private.role() as role)
  select p.id from public.projects p, me
    where me.role = 'nhanvien' and (p.shared or private.leads(p.tech, p.sales, p.units, me.id) or p.viewers ? me.id or p.helpers ? me.id)
  union
  select a.project from public.assignments a where a.person = (select me.id from me) and a.project <> ''
  union
  select t.project from public.trips t, me where t.project <> '' and me.id is not null and t.people @> jsonb_build_array(jsonb_build_object('person', me.id))
$$;

create or replace function private.shows(p jsonb, me text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((p ->> 'shared')::boolean, false) or private.leads(p ->> 'tech', p ->> 'sales', p -> 'units', me)
    or coalesce(p -> 'viewers' ? me, false) or coalesce(p -> 'helpers' ? me, false)
$$;

alter policy "sửa" on public.projects
  using ((select private.manages()) or ((select private.role()) = 'nhanvien' and private.edits(tech, sales, units, (select private.person()))))
  with check ((select private.manages()) or ((select private.role()) = 'nhanvien' and private.edits(tech, sales, units, (select private.person()))));

create or replace function private.keep_leads() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'nhanvien' then return new; end if;
  if (new.id, new.company, new.tech, new.sales, new.units, new.shared, new.viewers)
    is distinct from (old.id, old.company, old.tech, old.sales, old.units, old.shared, old.viewers) then
    raise exception 'Chỉ người quản lý dự án mới đổi được tên, người phụ trách và quyền xem.' using errcode = '42501';
  end if;
  if new.signed is distinct from old.signed or not private.same_due(old.deadline, old.products, new.deadline, new.products) then
    raise exception 'Chỉ người quản lý dự án mới đổi được ngày ký và thời hạn.' using errcode = '42501';
  end if;
  if (private.undone(new.milestones), new.products) is distinct from (private.undone(old.milestones), old.products) and not private.staff_may('moc') then
    raise exception 'Chỉ người quản lý dự án mới đổi được ngày và mốc.' using errcode = '42501';
  end if;
  if (new.industry, new.address, new.contact, new.phone) is distinct from (old.industry, old.address, old.contact, old.phone) and not private.staff_may('khach') then
    raise exception 'Chỉ người quản lý dự án mới đổi được thông tin liên hệ khách hàng.' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function private.check_refs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  if tg_op = 'DELETE' then
    ok := case tg_table_name
      when 'people' then not exists (select from public.projects p where private.leads(p.tech, p.sales, p.units, old.id))
      else not exists (select from public.assignments where project = old.id) end;
  elsif tg_table_name = 'projects' then
    ok := (new.tech = '' or exists (select from public.people where id = new.tech))
      and (new.sales = '' or exists (select from public.people where id = new.sales))
      and not exists (select from jsonb_array_elements(coalesce(new.units, '[]')) u, jsonb_array_elements_text(u -> 'people') x where not exists (select from public.people p where p.id = x));
  else
    ok := new.project = '' or exists (select from public.projects where id = new.project);
  end if;
  if not ok then raise exception 'Bản ghi trỏ tới mục không tồn tại.' using errcode = '23503'; end if;
  return coalesce(new, old);
end $$;
create trigger check_units before insert or update of units on public.projects for each row execute function private.check_refs();

create or replace function public.offer_file(project text, name text, size bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  if not exists (select from public.projects p where p.id = offer_file.project
    and (private.manages() or (private.role() = 'nhanvien' and private.edits(p.tech, p.sales, p.units, private.person())))) then
    raise exception 'Chỉ người phụ trách dự án mới nộp được hồ sơ.' using errcode = '42501';
  end if;
  -- Ứng dụng đã làm sạch tên bằng safeName trong src/disk.ts, ở đây chỉ chặn lời gọi không qua ứng dụng.
  if offer_file.name ~ '[\\/:*?"<>|[:cntrl:]]' or btrim(offer_file.name, '. ') = '' then
    raise exception 'Tên file không hợp lệ.' using errcode = '22023';
  end if;
  if (select count(*) from private.files f where f.sender = (select auth.uid()) and not f.ready) >= 200 then
    raise exception 'Đang có 200 file chờ gửi. Đợi gửi bớt rồi nộp tiếp.' using errcode = '22023';
  end if;
  insert into private.files (project, kind, name, size, sender, who) values (offer_file.project, 'nop', offer_file.name, offer_file.size, (select auth.uid()),
    (select a.name from public.accounts a where a.id = (select auth.uid()))) returning id into made;
  perform private.announce('ho-so');
  return made;
end $$;

-- ---------- Lịch và thông báo ----------

/* Các vai trò phụ trách trên trang Lịch của dự án không được xem: bỏ kinh doanh, vì trước nay không cho thấy. */
create function private.site_units(units jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by i), '[]') from jsonb_array_elements(units) with ordinality u (x, i)
  where private.base_of((select s.rules from public.settings s limit 1), x ->> 'key') <> 'KD'
$$;
revoke all on function private.site_units(jsonb) from public, anon, authenticated;

create or replace function public.surveys() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return (with types as (select x ->> 'key' as key, x ->> 'mark' as mark from public.settings s, jsonb_array_elements(s.steps) x)
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'tech', p.tech, 'helpers', p.helpers, 'units', private.site_units(p.units), 'milestones', l.list) order by p.id), '[]')
    from public.projects p
    cross join lateral (
      select jsonb_agg(jsonb_build_object('key', case when k.kind = 'khaosat' then k.kind else m ->> 'key' end, 'from', coalesce(m ->> 'from', ''), 'plan', m ->> 'plan', 'done', m ->> 'done') order by m ->> 'plan', m ->> 'done', m ->> 'key') as list
      from jsonb_array_elements(p.milestones) m
      cross join lateral (select split_part(m ->> 'key', '@', 1) as kind) k
      where coalesce((select t.mark from types t where t.key = k.kind), case when k.kind = 'khaosat' then 'CT' else '' end) <> ''
        and (m ->> 'done' <> '' or (m ->> 'plan' <> '' and p.status <> 'tamdung'))
    ) l
    where l.list is not null);
end $$;

create or replace function public.notices() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'seen', coalesce((select s.seq from private.seen s where s.id = (select auth.uid())), 0),
    'list', (select coalesce(jsonb_agg(to_jsonb(n) order by n.seq desc), '[]') from (
      select x.seq, x.at, coalesce(a.name, '') as who, x.id as project, x.added,
        case when not x.added then private.dates_of(x.before) end as before, case when not x.added then private.dates_of(x.after) end as after
      from (
        select l.*, not (private.leads(l.before ->> 'tech', l.before ->> 'sales', l.before -> 'units', me) or coalesce(l.before -> 'helpers' ? me, false)) as added
        from private.log l join public.projects p on p.id = l.id
        where l.tbl = 'projects' and l.at > now() - interval '30 days' and l.who is distinct from (select auth.uid()) and l.after is not null
          and (private.leads(p.tech, p.sales, p.units, me) or p.helpers ? me)
          and (private.leads(l.after ->> 'tech', l.after ->> 'sales', l.after -> 'units', me) or coalesce(l.after -> 'helpers' ? me, false))
      ) x left join public.accounts a on a.id = x.who
      where x.added or private.dates_of(x.before) is distinct from private.dates_of(x.after)
      order by x.seq desc limit 300) n));
end $$;

create or replace function private.push_notices(account uuid, me text, since bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(n) order by n.seq), '[]') from (
    select x.seq, x.at, coalesce(a.name, '') as who, x.id as project, x.added,
      case when not x.added then private.dates_of(x.before) end as before, case when not x.added then private.dates_of(x.after) end as after
    from (
      select l.*, not (private.leads(l.before ->> 'tech', l.before ->> 'sales', l.before -> 'units', me) or coalesce(l.before -> 'helpers' ? me, false)) as added
      from private.log l join public.projects p on p.id = l.id
      where l.tbl = 'projects' and l.seq > since and l.at > now() - interval '3 days' and l.who is distinct from account and l.after is not null
        and (private.leads(p.tech, p.sales, p.units, me) or p.helpers ? me)
        and (private.leads(l.after ->> 'tech', l.after ->> 'sales', l.after -> 'units', me) or coalesce(l.after -> 'helpers' ? me, false))
    ) x left join public.accounts a on a.id = x.who
    where x.added or private.dates_of(x.before) is distinct from private.dates_of(x.after)
    order by x.seq desc limit 50) n
$$;
