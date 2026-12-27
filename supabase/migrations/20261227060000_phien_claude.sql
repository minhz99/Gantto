-- Kết nối Claude: ghi lại phiên nào là của Claude, để mỗi người tự ngắt được mọi kết nối Claude của mình. Chỉ thêm bảng và hàm, không đụng tới dòng nào.

/* Mỗi lần kết nối Claude là một phiên đăng nhập mới bằng mật khẩu. Hàm mcp ghi phiên đó vào đây ngay lúc kết nối. */
create table private.claude_sessions (
  session uuid primary key,
  account uuid not null references public.accounts on delete cascade,
  at timestamptz not null default now()
);
create index claude_sessions_account on private.claude_sessions (account);
alter table private.claude_sessions enable row level security;
revoke all on private.claude_sessions from public, anon, authenticated;

create function private.my_claude_sessions() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.session from private.claude_sessions c join auth.sessions s on s.id = c.session where c.account = (select auth.uid())
$$;

/* Hàm mcp gọi bằng token của phiên vừa mở, hoặc của phiên kết nối từ trước khi có bảng này. Phiên của điện thoại hay phiên đã bị ngắt thì không nhận. */
create function public.claude_begin() returns void
language plpgsql security definer set search_path = '' as $$
declare mine text := (select auth.jwt()) ->> 'session_id';
begin
  if private.role() is null or private.on_phone() or not private.signed_in() then raise exception 'Tài khoản này không kết nối được Claude.' using errcode = '42501'; end if;
  delete from private.claude_sessions c where c.account = (select auth.uid()) and not exists (select from auth.sessions s where s.id = c.session);
  insert into private.claude_sessions (session, account) values (mine::uuid, (select auth.uid())) on conflict (session) do nothing;
end $$;

/* Người đang gọi qua Claude: rỗng là phiên này không phải của Claude, đã bị ngắt, hoặc tài khoản không dùng được nữa. */
create function public.claude_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', private.role(), 'name', a.name, 'person', a.person) from public.accounts a
  where a.id = (select auth.uid()) and private.role() in ('dieuphoi', 'nhanvien')
    and ((select auth.jwt()) ->> 'session_id')::uuid in (select private.my_claude_sessions())
$$;

/* Trong Gantto: số kết nối Claude đang mở, và ngắt tất cả. */
create function public.my_claude() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return (select count(*)::int from private.my_claude_sessions());
end $$;
create function public.drop_claude() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.on_phone() then raise exception 'Chỉ ngắt được từ Gantto trên máy tính.' using errcode = '42501'; end if;
  delete from auth.sessions s where s.id in (select c.session from private.claude_sessions c where c.account = (select auth.uid()));
  delete from private.claude_sessions c where c.account = (select auth.uid());
end $$;

revoke all on function private.my_claude_sessions() from public, anon, authenticated;
revoke all on function public.claude_begin(), public.claude_me(), public.my_claude(), public.drop_claude() from public, anon;
grant execute on function public.claude_begin(), public.claude_me(), public.my_claude(), public.drop_claude() to authenticated;
