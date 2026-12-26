-- Mỗi công ty tự đặt thêm: tuần làm việc, ngày lễ, tên giai đoạn, lý do chờ, số ngày báo sắp đến hạn, bộ phận, phần nào của biểu mẫu dự án được dùng.
-- Tất cả nằm trong một cột `rules`, nên thêm cài đặt mới sau này không phải nâng cấp database.
-- Chỉ thêm cột và nới điều kiện. Không dòng cũ nào đổi, máy chưa cập nhật vẫn chạy.

/* Ứng dụng kiểm tra từng mục (rulesError trong src/settings.ts), ở đây chỉ chặn dữ liệu sai kiểu hoặc quá lớn. */
create function private.rules_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$ select jsonb_typeof(v) = 'object' and length(v::text) <= 200000 $$;
revoke all on function private.rules_ok(jsonb) from public, anon;
grant execute on function private.rules_ok(jsonb) to authenticated, service_role;
alter table public.settings add column rules jsonb not null default '{}' check (private.rules_ok(rules));

alter table public.people add column team text not null default '' check (length(team) <= 60); -- bộ phận trong rules.teams, rỗng là chỉ thuộc khối
alter table public.assignments add column work text not null default '' check (length(work) <= 60); -- việc tự đặt trong settings.works, `kind` ghi việc gần nhất cho máy bản cũ

-- Lý do chờ do công ty đặt, 'khach' và 'coquan' là hai lý do có sẵn.
alter table public.projects drop constraint projects_waiting_check;
alter table public.projects add constraint projects_waiting_check check (length(waiting) <= 60);

create or replace function private.fill_new_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}');
  elsif tg_table_name = 'trips' then new.step := coalesce(new.step, '');
  elsif tg_table_name = 'people' then new.team := coalesce(new.team, '');
  elsif tg_table_name = 'assignments' then new.work := coalesce(new.work, '');
  else new.fields := coalesce(new.fields, '[]'); new.works := coalesce(new.works, '[]'); new.marks := coalesce(new.marks, '[]'); new.jobs := coalesce(new.jobs, '[]'); new.types := coalesce(new.types, '[]'); new.rules := coalesce(new.rules, '{}'); end if;
  return new;
end $$;
create trigger fill_new_columns before insert on public.people for each row execute function private.fill_new_columns();
create trigger fill_new_columns before insert on public.assignments for each row execute function private.fill_new_columns();

/* Như trước, chỉ khác lúc xoá: máy mở sẵn từ trước khi nâng cấp gửi dòng thiếu cột mới thì vẫn xoá được, không bị coi là người khác vừa sửa. */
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
      if cur || c.b <> cur then raise sqlstate 'PT409' using message = 'conflict'; end if;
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
