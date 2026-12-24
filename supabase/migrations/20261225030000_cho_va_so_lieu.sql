-- Dự án đang chờ ai, và danh sách số liệu xin khách hàng.
-- Chỉ thêm, không xoá cột hay dữ liệu nào. Chạy sau file 20261225020000 và trước khi cài bản ứng dụng 0.5.0.

create or replace function private.data_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'name') is not distinct from 'string'
        and coalesce(x ->> 'state' in ('thieu', 'co', 'khong'), false))
      from jsonb_array_elements(v) x), true) end
$$;
revoke all on function private.data_ok(jsonb) from public, anon;
grant execute on function private.data_ok(jsonb) to authenticated, service_role;

alter table public.projects
  add column waiting text not null default '' check (waiting in ('', 'khach', 'coquan')),
  add column "waitingSince" text not null default '' check ("waitingSince" ~ '^(\d{4}-\d{2}-\d{2})?$'),
  add column data jsonb not null default '[]' check (private.data_ok(data));
