-- Mật khẩu tạm được gửi qua tin nhắn nên có thể lọt ra ngoài. Database tự chặn, không trông vào ứng dụng:
-- chưa đổi mật khẩu tạm thì chưa đọc, chưa ghi được gì, và mật khẩu tạm chỉ dùng được 7 ngày.

alter table public.accounts add column temp_until timestamptz; -- hạn của mật khẩu tạm, rỗng khi đã đổi

create table private.temporary (id uuid primary key references public.accounts on delete cascade, hash text not null);
alter table private.temporary enable row level security;
revoke all on private.temporary from public, anon, authenticated;

/* Mỗi lần cấp mật khẩu tạm: đặt hạn mới, nhớ dấu của mật khẩu đó, và đóng các phiên đang mở của người này. */
create function private.temporary_issued() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.accounts set temp_until = now() + interval '7 days' where id = new.id;
  insert into private.temporary select new.id, coalesce((select u.encrypted_password from auth.users u where u.id = new.id), '')
    on conflict (id) do update set hash = excluded.hash;
  if tg_op = 'UPDATE' then delete from auth.sessions s where s.user_id = new.id; end if;
  return null;
end $$;
revoke all on function private.temporary_issued() from public, anon, authenticated;

-- Người đang giữ mật khẩu tạm từ trước có 7 ngày kể từ lúc nâng cấp.
insert into private.temporary select a.id, coalesce(u.encrypted_password, '') from public.accounts a join auth.users u on u.id = a.id where a.must_change;
do $$ begin
  if exists (select from public.accounts where must_change) then
    update public.accounts set temp_until = now() + interval '7 days' where must_change;
  end if;
end $$;

create trigger temporary_issued after insert or update of must_change on public.accounts
  for each row when (new.must_change) execute function private.temporary_issued();

create or replace function private.role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.accounts where id = (select auth.uid()) and active and not must_change
$$;
create or replace function private.person() returns text
language sql stable security definer set search_path = '' as $$
  select nullif(person, '') from public.accounts where id = (select auth.uid()) and active and not must_change
$$;

/* Chỉ mở khoá khi mật khẩu đã thật sự khác mật khẩu tạm và còn hạn. */
create or replace function public.password_changed() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); a public.accounts;
begin
  select * into a from public.accounts where id = me;
  if a.id is null or not a.must_change then return; end if;
  if a.temp_until is null or a.temp_until < now() then
    raise exception 'Mật khẩu tạm đã hết hạn. Nhờ người quản trị cấp lại.' using errcode = '42501';
  end if;
  if exists (select from private.temporary t join auth.users u on u.id = t.id where t.id = me and u.encrypted_password is not distinct from t.hash) then
    raise exception 'Bạn chưa đổi mật khẩu tạm.' using errcode = '42501';
  end if;
  update public.accounts set must_change = false, temp_until = null where id = me;
  delete from private.temporary where id = me;
end $$;
