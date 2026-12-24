-- Quản lý đặt ai được xem từng dự án: công khai cho mọi nhân viên, hoặc chọn từng người.
-- Người phụ trách và người có tên trong lịch luôn xem được. Quyền sửa không đổi.

create function private.viewers_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(x) = 'string') from jsonb_array_elements(v) x), true) end
$$;
revoke execute on function private.viewers_ok(jsonb) from public, anon;
grant execute on function private.viewers_ok(jsonb) to authenticated;

alter table public.projects
  add column shared boolean not null default false,
  add column viewers jsonb not null default '[]' check (private.viewers_ok(viewers));

/* Mọi dự án mà nhân viên này được xem. Chính sách đọc projects và assignments đều dựa vào hàm này. */
create or replace function private.my_projects() returns setof text
language sql stable security definer set search_path = '' as $$
  select id from public.projects
    where private.role() = 'nhanvien' and (shared or private.person() in (tech, sales) or viewers ? private.person())
  union
  select project from public.assignments where person = private.person() and project <> ''
$$;

create or replace function private.keep_leads() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() = 'nhanvien'
    and (new.id, new.tech, new.sales, new.shared, new.viewers) is distinct from (old.id, old.tech, old.sales, old.shared, old.viewers) then
    raise exception 'Chỉ điều phối mới đổi được người phụ trách và quyền xem.' using errcode = '42501';
  end if;
  return new;
end $$;
