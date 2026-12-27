-- Một dự án có nhiều vai trò phụ trách, mỗi vai trò có thể nhiều người. Người đầu tiên của kỹ thuật và kinh doanh vẫn nằm ở cột tech, sales
-- như trước, cột units ghi các vai trò và những người thêm, rỗng là dự án cũ. Cột phase là giai đoạn công ty tự thêm, rỗng là không có.
-- Cột rights là quyền riêng của dự án, {} là theo quyền chung của công ty ở rules.roles. Chỉ thêm cột và thay hàm, không dòng cũ nào đổi, máy chưa cập nhật vẫn chạy.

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

create function private.rights_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'object' then false else (select count(*) <= 60 and coalesce(bool_and(length(k) between 1 and 60
    and case when jsonb_typeof(x) = 'array' then jsonb_array_length(x) <= 20 and private.viewers_ok(x) else false end), true) from jsonb_each(v) e (k, x)) end
$$;
revoke all on function private.rights_ok(jsonb) from public, anon;
grant execute on function private.rights_ok(jsonb) to authenticated, service_role;
alter table public.projects add column rights jsonb not null default '{}' check (private.rights_ok(rights));

/* Người này có phụ trách dự án không, ở bất kỳ vai trò nào. Phải khớp với leadsOf trong src/units.ts. */
create function private.leads(tech text, sales text, units jsonb, me text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(me, '') <> '' and (coalesce(me in (tech, sales), false)
    or coalesce(units @> jsonb_build_array(jsonb_build_object('people', jsonb_build_array(me))), false))
$$;
revoke all on function private.leads(text, text, jsonb, text) from public, anon;
grant execute on function private.leads(text, text, jsonb, text) to authenticated, service_role;

/* Như trước, thêm cột units, phase, rights cho máy chưa cập nhật gửi dự án mới lên. */
create or replace function private.fill_new_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}'); new.units := coalesce(new.units, '[]'); new.phase := coalesce(new.phase, ''); new.rights := coalesce(new.rights, '{}');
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

/* Người này được làm gì với dự án: gộp quyền của mọi vai trò đang giữ, đã phụ trách thì không tính quyền của người hỗ trợ. Quyền của một vai trò lấy theo dự án,
   rồi tới rules.roles của công ty, chưa đặt thì người phụ trách làm được mọi việc trừ ngày ký và thời hạn, người hỗ trợ chỉ xem. Phải khớp với rightsOf trong src/units.ts. */
create function private.rights(tech text, sales text, units jsonb, helpers jsonb, own jsonb, me text) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb := (select s.rules from public.settings s limit 1); keys text[];
begin
  if private.leads(tech, sales, units, me) then
    keys := array(select u ->> 'key' from jsonb_array_elements(units) u where u -> 'people' ? me);
    if me = tech then keys := keys || coalesce((select u.x ->> 'key' from jsonb_array_elements(units) with ordinality u (x, i) where private.base_of(r, u.x ->> 'key') = 'KT' order by u.i limit 1), 'KT'); end if;
    if me = sales then keys := keys || coalesce((select u.x ->> 'key' from jsonb_array_elements(units) with ordinality u (x, i) where private.base_of(r, u.x ->> 'key') = 'KD' order by u.i limit 1), 'KD'); end if;
  elsif coalesce(helpers ? me, false) then keys := '{helpers}';
  else return '{}'; end if;
  return array(select distinct c.job from unnest(keys) k (key)
    cross join lateral (select coalesce(own -> k.key, (select x -> 'can' from jsonb_array_elements(coalesce(r -> 'roles', '[]')) x where x ->> 'key' = k.key limit 1),
      case when k.key = 'helpers' then '[]'::jsonb else '["thongtin", "moc", "xong", "khach", "hotro", "hoso"]'::jsonb end) as list) l
    cross join lateral jsonb_array_elements_text(l.list) c (job));
end $$;
/* Có sửa được gì trong dự án không, nộp hồ sơ thì không tính. */
create function private.edits(tech text, sales text, units jsonb, helpers jsonb, own jsonb, me text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.rights(tech, sales, units, helpers, own, me) && '{thongtin,moc,xong,han,khach,hotro}'
$$;
revoke all on function private.rights(text, text, jsonb, jsonb, jsonb, text), private.edits(text, text, jsonb, jsonb, jsonb, text) from public, anon;
grant execute on function private.edits(text, text, jsonb, jsonb, jsonb, text) to authenticated, service_role;

/* Mỗi lần nhân viên tải hay lưu một dòng đều gọi hàm này, nên viết bằng plpgsql để giữ lại kế hoạch chạy, và viết thẳng điều kiện của private.leads vì gọi hàm cho từng dự án chậm gấp năm. */
create or replace function private.my_projects() returns setof text
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person(); trip jsonb := jsonb_build_array(jsonb_build_object('person', me)); lead jsonb := jsonb_build_array(jsonb_build_object('people', jsonb_build_array(me)));
begin
  if private.role() = 'nhanvien' then
    return query select p.id from public.projects p where p.shared or p.tech = me or p.sales = me or p.viewers ? me or p.helpers ? me or p.units @> lead;
  end if;
  if me is not null then
    return query select distinct a.project from public.assignments a where a.person = me and a.project <> '';
    return query select t.project from public.trips t where t.project <> '' and t.people @> trip;
  end if;
end $$;

create or replace function private.shows(p jsonb, me text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((p ->> 'shared')::boolean, false) or private.leads(p ->> 'tech', p ->> 'sales', p -> 'units', me)
    or coalesce(p -> 'viewers' ? me, false) or coalesce(p -> 'helpers' ? me, false)
$$;

alter policy "sửa" on public.projects
  using ((select private.manages()) or ((select private.role()) = 'nhanvien' and private.edits(tech, sales, units, helpers, rights, (select private.person()))))
  with check ((select private.manages()) or ((select private.role()) = 'nhanvien' and private.edits(tech, sales, units, helpers, rights, (select private.person()))));

/* Các mốc không kể ngày xong: không được sửa mốc thì vẫn đánh dấu đã xong được. Phải khớp với undone trong src/access.ts. */
create function private.undone(milestones jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case when coalesce(m ->> 'from', '') in ('', m ->> 'plan') then m - 'done' - 'from' else m - 'done' end order by i), '[]')
  from jsonb_array_elements(milestones) with ordinality x (m, i)
$$;

/* Các sản phẩm không kể thời hạn. */
create function private.undated(products jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(x - 'deadline' order by i), '[]') from jsonb_array_elements(products) with ordinality p (x, i)
$$;
/* Không mốc nào đổi ngày xong, mốc mới thì chưa xong. Phải khớp với sameDone trong src/access.ts. */
create function private.same_done(old jsonb, new jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select not exists (select from jsonb_array_elements(new) n left join jsonb_array_elements(old) o on o ->> 'key' = n ->> 'key' where coalesce(n ->> 'done', '') <> coalesce(o ->> 'done', ''))
$$;
revoke all on function private.undone(jsonb), private.undated(jsonb), private.same_done(jsonb, jsonb) from public, anon, authenticated;

/* Nhân viên chỉ đổi được những phần mà vai trò của mình trong dự án cho phép, xét theo bản đang lưu. Phải khớp với mayChange trong src/access.ts. */
create or replace function private.keep_leads() returns trigger
language plpgsql security definer set search_path = '' as $$
declare can text[]; other text[] := '{id,company,tech,sales,units,shared,viewers,rights,signed,deadline,milestones,products,industry,address,contact,phone,helpers}';
begin
  if private.role() is distinct from 'nhanvien' then return new; end if;
  can := private.rights(old.tech, old.sales, old.units, old.helpers, old.rights, private.person());
  if (new.id, new.company, new.tech, new.sales, new.units, new.shared, new.viewers, new.rights)
    is distinct from (old.id, old.company, old.tech, old.sales, old.units, old.shared, old.viewers, old.rights) then
    raise exception 'Chỉ người quản lý dự án mới đổi được tên, người phụ trách và quyền của dự án.' using errcode = '42501';
  end if;
  if not 'han' = any (can) and (new.signed is distinct from old.signed or not private.same_due(old.deadline, old.products, new.deadline, new.products)) then
    raise exception 'Bạn không được đổi ngày ký và thời hạn của dự án này.' using errcode = '42501';
  end if;
  if not 'moc' = any (can) and (private.undone(new.milestones) is distinct from private.undone(old.milestones)
    or case when 'han' = any (can) then private.undated(new.products) is distinct from private.undated(old.products) else new.products is distinct from old.products end) then
    raise exception 'Bạn không được đổi mốc và sản phẩm của dự án này.' using errcode = '42501';
  end if;
  if not 'xong' = any (can) and not private.same_done(old.milestones, new.milestones) then
    raise exception 'Bạn không được đánh dấu xong mốc của dự án này.' using errcode = '42501';
  end if;
  if not 'khach' = any (can) and (new.industry, new.address, new.contact, new.phone) is distinct from (old.industry, old.address, old.contact, old.phone) then
    raise exception 'Bạn không được đổi thông tin liên hệ khách hàng của dự án này.' using errcode = '42501';
  end if;
  if not 'hotro' = any (can) and new.helpers is distinct from old.helpers then
    raise exception 'Bạn không được đổi người hỗ trợ của dự án này.' using errcode = '42501';
  end if;
  if not 'thongtin' = any (can) and (to_jsonb(new) - other) is distinct from (to_jsonb(old) - other) then
    raise exception 'Bạn không được đổi thông tin chung của dự án này.' using errcode = '42501';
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
    and (private.manages() or (private.role() = 'nhanvien' and 'hoso' = any (private.rights(p.tech, p.sales, p.units, p.helpers, p.rights, private.person()))))) then
    raise exception 'Bạn không được nộp hồ sơ cho dự án này.' using errcode = '42501';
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
