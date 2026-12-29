-- Hai chỗ siết lại sau lần rà bản 1.8.10. Chỉ thay hàm và thêm một hàm, không đụng tới dòng nào đang có.

/* Phiên máy tính bị đóng từ nơi khác (Đăng xuất khỏi các máy khác, đổi mật khẩu, ngắt Claude) thì mất quyền ngay, không chờ token hết hạn.
   Trước đây chỉ quản trị và điện thoại được kiểm như vậy. Quản trị vẫn phải ở đúng máy đang giữ tài khoản, xem 20261228010000_quan_tri_mot_may.sql. */
create or replace function private.let_in(role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.signed_in() and case when private.on_phone() then role <> 'admin'
      and exists (select from private.phones p where p.account = (select auth.uid()) and p.session::text = (select auth.jwt()) ->> 'session_id')
    else role <> 'admin' or private.right_machine() end
$$;

/* Chỉ nhận đăng ký ở máy chủ thông báo của các trình duyệt: Chrome và trình duyệt dùng chung lõi (Google), Firefox (Mozilla), Safari (Apple), Edge (Microsoft).
   Hàm push vốn chỉ gửi tới đúng các nơi này (knownPush trong src/push/webpush.ts), nay điện thoại được báo ngay lúc bật thông báo. */
create function private.push_host_ok(endpoint text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(endpoint ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.microsoft\.com)/', false)
$$;
revoke all on function private.push_host_ok(text) from public, anon, authenticated;

create or replace function public.push_join(endpoint text, p256dh text, auth text, morning int, remind boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare mine uuid := private.need_phone();
begin
  if not exists (select from private.push_key) then raise exception 'Người quản trị chưa bật thông báo đẩy.' using errcode = '55000'; end if;
  if not private.push_host_ok(push_join.endpoint) then raise exception 'Trình duyệt này chưa nhận được thông báo của Gantto. Hãy dùng Chrome, Safari, Firefox hoặc Edge.' using errcode = '22023'; end if;
  delete from private.push_subs s where s.endpoint = push_join.endpoint and s.phone <> mine;
  insert into private.push_subs (phone, endpoint, p256dh, auth, morning, remind, seq)
    values (mine, push_join.endpoint, push_join.p256dh, push_join.auth, push_join.morning, push_join.remind, private.latest())
    on conflict (phone) do update set endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, morning = excluded.morning, remind = excluded.remind;
end $$;
