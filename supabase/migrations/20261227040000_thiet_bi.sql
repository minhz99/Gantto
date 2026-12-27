-- Thiết bị mang theo trong chuyến công tác, không bắt buộc: mỗi mục có tên và số lượng.
-- Chỉ thêm cột và thay hai hàm. Không dòng cũ nào đổi, máy chưa cập nhật vẫn chạy.

create function private.gear_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 100
    and (select coalesce(bool_and(jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'name') = 'string' and length(btrim(x ->> 'name')) between 1 and 100
      and jsonb_typeof(x -> 'count') = 'number' and (x ->> 'count')::numeric between 1 and 999 and (x ->> 'count')::numeric = trunc((x ->> 'count')::numeric)), true)
      from jsonb_array_elements(v) x) end
$$;
revoke all on function private.gear_ok(jsonb) from public, anon;
grant execute on function private.gear_ok(jsonb) to authenticated, service_role;
alter table public.trips add column gear jsonb not null default '[]' check (private.gear_ok(gear));

/* Như trước, thêm cột gear cho máy chưa cập nhật gửi chuyến mới lên. */
create or replace function private.fill_new_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}');
  elsif tg_table_name = 'trips' then new.step := coalesce(new.step, ''); new.gear := coalesce(new.gear, '[]');
  elsif tg_table_name = 'people' then new.team := coalesce(new.team, '');
  elsif tg_table_name = 'assignments' then new.work := coalesce(new.work, '');
  else new.fields := coalesce(new.fields, '[]'); new.works := coalesce(new.works, '[]'); new.marks := coalesce(new.marks, '[]'); new.jobs := coalesce(new.jobs, '[]'); new.types := coalesce(new.types, '[]'); new.rules := coalesce(new.rules, '{}'); end if;
  return new;
end $$;

/* Như trước, người không được xem dự án cũng không thấy thiết bị của chuyến đó. */
create or replace function private.hidden_trips() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('title', p.company, 'place', '', 'works', '[]'::jsonb, 'gear', '[]'::jsonb,
      'people', (select coalesce(jsonb_agg(jsonb_build_object('person', x.v ->> 'person', 'role', '') order by x.n), '[]') from jsonb_array_elements(t.people) with ordinality x(v, n))) order by t.id), '[]')
  from public.trips t join public.projects p on p.id = t.project
  where private.role() = 'nhanvien' and t.project not in (select private.my_projects())
$$;
