-- Công ty chỉ có một quản trị. Quên mật khẩu: vào bằng tài khoản Supabase của công ty, xem recover() trong src/install.ts.

/* Token còn hạn tới một giờ sau khi phiên bị đóng, nên phải hỏi cả phiên: quản trị lấy lại tài khoản thì máy cũ mất quyền ngay. */
create function private.signed_in() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from auth.sessions s where s.id::text = (select auth.jwt()) ->> 'session_id')
$$;
revoke all on function private.signed_in() from public, anon, authenticated;

create or replace function private.role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.accounts where id = (select auth.uid()) and active and not must_change and (role <> 'admin' or private.signed_in())
$$;
create or replace function private.person() returns text
language sql stable security definer set search_path = '' as $$
  select nullif(person, '') from public.accounts where id = (select auth.uid()) and active and not must_change and (role <> 'admin' or private.signed_in())
$$;

/* Công ty đang có nhiều quản trị thì vẫn chạy, nhưng không thêm được ai, chỉ bớt đi. */
create or replace function private.keep_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int := (select count(*) from public.accounts where role = 'admin' and active); more boolean;
begin
  if tg_op = 'UPDATE' then
    if n = 0 then raise exception 'Phải còn một tài khoản quản trị đang hoạt động.' using errcode = '23514'; end if;
    more := exists (select from after_rows a join before_rows b on b.id = a.id where a.role = 'admin' and a.active and not (b.role = 'admin' and b.active));
  else
    more := exists (select from after_rows a where a.role = 'admin' and a.active);
  end if;
  if n > 1 and more then raise exception 'Mỗi công ty chỉ có một quản trị. Dùng nút Chuyển quyền quản trị.' using errcode = '23514'; end if;
  return null;
end $$;
drop trigger keep_admin on public.accounts;
create trigger keep_admin after update on public.accounts referencing old table as before_rows new table as after_rows
  for each statement execute function private.keep_admin();
create trigger keep_admin_new after insert on public.accounts referencing new table as after_rows
  for each statement execute function private.keep_admin();

/* Chuyển quyền quản trị. Phải vừa nhập mật khẩu trong 5 phút, để máy bỏ quên đang mở không chuyển được. */
create function public.hand_over(heir uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); a public.accounts;
begin
  perform private.only_admin();
  if not exists (select from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]')) m
    where m ->> 'method' = 'password' and (m ->> 'timestamp')::numeric > extract(epoch from now()) - 300) then
    raise exception 'Nhập lại mật khẩu rồi chuyển quyền.' using errcode = '42501';
  end if;
  select * into a from public.accounts where id = heir;
  if a.id is null or a.id = me or not a.active or a.must_change then
    raise exception 'Chỉ chuyển được cho người đang dùng tài khoản và đã đổi mật khẩu tạm.' using errcode = '23514';
  end if;
  update public.accounts set role = case when id = heir then 'admin' else 'dieuphoi' end where id in (me, heir);
end $$;
revoke all on function public.hand_over(uuid) from public, anon;
grant execute on function public.hand_over(uuid) to authenticated;
