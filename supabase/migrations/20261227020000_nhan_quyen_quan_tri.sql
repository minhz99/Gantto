-- @can-ma-truy-cap
-- Quyền quản trị không chuyển vào tài khoản đang dùng nữa: người mới nhận bằng một tài khoản mới, qua lời mời dùng một lần.
-- Chỉ thêm cột và thay hàm. Quyền chỉ sang người mới lúc họ đặt xong mật khẩu, trước đó quản trị hiện tại vẫn làm việc và huỷ được.

alter table public.accounts add column heir boolean not null default false; -- đang chờ nhận quyền quản trị
create unique index accounts_one_heir on public.accounts (heir) where heir;

/* Đánh dấu tài khoản vừa tạo là người sẽ nhận quyền, hàm accounts gọi. Phải vừa nhập mật khẩu trong 5 phút, để máy bỏ quên đang mở không chuyển được. */
create or replace function public.hand_over(heir uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.accounts;
begin
  perform private.only_admin();
  if not exists (select from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]')) m
    where m ->> 'method' = 'password' and (m ->> 'timestamp')::numeric > extract(epoch from now()) - 300) then
    raise exception 'Nhập lại mật khẩu rồi chuyển quyền.' using errcode = '42501';
  end if;
  if exists (select from public.accounts x where x.heir) then raise exception 'Đang chờ một người khác nhận quyền. Hãy huỷ lời mời đó trước.' using errcode = '23514'; end if;
  select * into a from public.accounts x where x.id = hand_over.heir;
  if a.id is null or a.role = 'admin' or a.person <> '' or not a.active or not a.must_change then
    raise exception 'Quyền quản trị chỉ chuyển được sang tài khoản mới. Hãy cập nhật Gantto Admin.' using errcode = '23514';
  end if;
  update public.accounts x set heir = true where x.id = a.id;
end $$;

/* Lời mời hết tác dụng ngay. Tài khoản bị khoá chứ không xoá, lần sau mời lại đúng email đó được. */
create function public.cancel_hand_over() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.only_admin();
  update public.accounts set heir = false, active = false, role = 'admin' where heir;
end $$;
revoke all on function public.cancel_hand_over() from public, anon;
grant execute on function public.cancel_hand_over() to authenticated;

/* Như cũ, thêm phần cuối: người chờ nhận quyền đặt xong mật khẩu thì thành quản trị, quản trị trước bị khoá. */
create or replace function public.password_changed() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); a public.accounts;
begin
  select * into a from public.accounts where id = me for update;
  if a.id is null or not a.must_change then return; end if;
  if a.temp_until is null or a.temp_until < now() then
    raise exception 'Mật khẩu tạm đã hết hạn. Nhờ người quản trị cấp lại.' using errcode = '42501';
  end if;
  if exists (select from private.temporary t join auth.users u on u.id = t.id where t.id = me and u.encrypted_password is not distinct from t.hash) then
    raise exception 'Bạn chưa đổi mật khẩu tạm.' using errcode = '42501';
  end if;
  update public.accounts set must_change = false, temp_until = null where id = me;
  delete from private.temporary where id = me;
  if a.heir and a.active then
    update public.accounts set heir = false, active = (id = me), role = 'admin' where id = me or (role = 'admin' and active);
  end if;
end $$;
