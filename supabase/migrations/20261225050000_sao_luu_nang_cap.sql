-- Sao lưu tự động trong database, và sổ ghi các bản nâng cấp đã chạy để ứng dụng tự cài phần còn thiếu.

create table private.migrations (name text primary key, at timestamptz not null default now());
alter table private.migrations enable row level security;
revoke all on private.migrations from public, anon, authenticated;
insert into private.migrations (name) values ('20261224160000_khoi_tao'), ('20261224161000_quyen_xem'), ('20261225010000_tien_do_khach_hang'),
  ('20261225020000_san_pham_thong_bao'), ('20261225030000_cho_va_so_lieu'), ('20261225040000_cap_nhat_ung_dung');

create function public.schema_version() returns text
language sql stable security definer set search_path = '' as $$ select max(name) from private.migrations $$;
revoke all on function public.schema_version() from public, anon;
grant execute on function public.schema_version() to authenticated;

-- ---------- Sao lưu ----------

create table private.snapshots (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('auto', 'manual', 'before')), -- before: ngay trước một lần khôi phục
  seq bigint not null, -- phiên bản dữ liệu lúc sao lưu
  data jsonb not null
);
alter table private.snapshots enable row level security;
revoke all on private.snapshots from public, anon, authenticated;

/* Chụp toàn bộ dữ liệu dự án, không gồm tài khoản đăng nhập. Tự động thì bỏ qua khi chưa có gì đổi. Giữ 30 bản tự động và 20 bản còn lại. */
create function private.snapshot(wanted text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint := private.lock_writes(); made bigint;
begin
  if wanted = 'auto' and v = (select s.seq from private.snapshots s order by s.id desc limit 1) then return null; end if;
  insert into private.snapshots (kind, seq, data) values (wanted, v, jsonb_build_object('version', 2,
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.projects x),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.assignments x),
    'duties', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.duties x),
    'groups', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.groups x))) returning id into made;
  delete from private.snapshots s where (wanted = 'auto') = (s.kind = 'auto') and s.id not in (
    select k.id from private.snapshots k where (wanted = 'auto') = (k.kind = 'auto') order by k.id desc limit case when wanted = 'auto' then 30 else 20 end);
  return made;
end $$;

create function private.only_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới sao lưu và khôi phục được.' using errcode = '42501'; end if;
end $$;

create function public.snapshots() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'at', s.at, 'kind', s.kind,
    'projects', jsonb_array_length(s.data -> 'projects'), 'people', jsonb_array_length(s.data -> 'people')) order by s.id desc), '[]') from private.snapshots s);
end $$;
create function public.take_snapshot(before boolean default false) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  perform private.only_admin();
  return private.snapshot(case when before then 'before' else 'manual' end);
end $$;
create function public.read_snapshot(wanted bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_admin();
  return (select s.data from private.snapshots s where s.id = wanted);
end $$;

revoke all on function private.snapshot(text), private.only_admin() from public, anon, authenticated;
revoke all on function public.snapshots(), public.take_snapshot(boolean), public.read_snapshot(bigint) from public, anon;
grant execute on function public.snapshots(), public.take_snapshot(boolean), public.read_snapshot(bigint) to authenticated;

-- Mỗi đêm lúc 1 giờ sáng giờ Việt Nam. Nơi không có pg_cron thì vẫn sao lưu bằng tay được.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('qlda-sao-luu', '0 18 * * *', 'select private.snapshot(''auto'')');
  end if;
end $$;
