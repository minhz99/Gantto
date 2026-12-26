-- Đo dung lượng database để cảnh báo trước khi đầy. Chỉ thêm bảng và hàm, không đụng tới dòng nào đang có.

create table private.quota (
  one boolean primary key default true check (one),
  bytes bigint not null check (bytes between 100000000 and 100000000000000)
);
alter table private.quota enable row level security;
revoke all on private.quota from public, anon, authenticated;

/* Dung lượng gồm cả chỉ mục và phần chữ dài lưu riêng. `other` là phần của Supabase, không giảm được.
   Chưa chọn gói thì `quota` là null, ứng dụng tính theo gói miễn phí. */
create function public.storage_use() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare total bigint := pg_catalog.pg_database_size(pg_catalog.current_database()); parts jsonb; used bigint;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới xem được dung lượng.' using errcode = '42501'; end if;
  select jsonb_object_agg(g.part, g.size), sum(g.size) into parts, used from (
    select t.part, sum(pg_catalog.pg_total_relation_size(t.tbl::regclass))::bigint as size
    from (values ('projects', 'public.projects'), ('projects', 'public.assignments'), ('projects', 'public.trips'),
      ('duties', 'public.duties'), ('history', 'private.log'), ('snapshots', 'private.snapshots')) t (part, tbl)
    group by t.part) g;
  return jsonb_build_object('total', total, 'quota', (select q.bytes from private.quota q), 'parts', parts || jsonb_build_object('other', greatest(total - used, 0)));
end $$;

create function public.set_quota(bytes bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới đổi được mức dung lượng.' using errcode = '42501'; end if;
  insert into private.quota (bytes) values (set_quota.bytes) on conflict (one) do update set bytes = excluded.bytes;
end $$;

revoke all on function public.storage_use(), public.set_quota(bigint) from public, anon;
grant execute on function public.storage_use(), public.set_quota(bigint) to authenticated;
