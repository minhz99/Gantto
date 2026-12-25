-- Khoá khôi phục riêng của công ty. Database chỉ giữ nửa công khai (để mã hoá file sao lưu) và nửa bí mật đã bị khoá lại bằng khoá khôi phục.
-- Bản thân khoá khôi phục chỉ hiện một lần trên máy quản trị, không gửi lên đây.

create table private.backup_key (
  one boolean primary key default true check (one),
  pub text not null check (length(pub) between 80 and 100),
  wrapped text not null check (length(wrapped) between 100 and 400),
  at timestamptz not null default now()
);
alter table private.backup_key enable row level security;
revoke all on private.backup_key from public, anon, authenticated;

/* Người quản lý dự án cũng cần, vì máy của họ có thể là máy tự lưu file sao lưu mỗi ngày. */
create function public.backup_key() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.manages() then raise exception 'Bạn không có quyền sao lưu.' using errcode = '42501'; end if;
  return (select jsonb_build_object('pub', k.pub, 'wrapped', k.wrapped) from private.backup_key k);
end $$;

create function public.set_backup_key(pub text, wrapped text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.only_admin();
  insert into private.backup_key (pub, wrapped) values (set_backup_key.pub, set_backup_key.wrapped)
    on conflict (one) do update set pub = excluded.pub, wrapped = excluded.wrapped, at = now();
end $$;

/* Danh sách tài khoản đi kèm file sao lưu, để tạo lại công ty thì mời lại được đúng người. Không có mật khẩu. */
create function public.backup_accounts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.manages() then raise exception 'Bạn không có quyền sao lưu.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('username', a.username, 'name', a.name, 'role', a.role, 'person', coalesce(a.person, '')) order by a.name), '[]')
    from public.accounts a where a.active);
end $$;

revoke all on function public.backup_key(), public.set_backup_key(text, text), public.backup_accounts() from public, anon;
grant execute on function public.backup_key(), public.set_backup_key(text, text), public.backup_accounts() to authenticated;
