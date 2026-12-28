-- Tài khoản quản trị chỉ dùng được trên một máy. Máy khác đăng nhập đúng mật khẩu vẫn không đọc, không ghi được gì cho tới khi chuyển hẳn sang máy đó.
-- Chỉ thêm bảng và hàm, thay một hàm. Chưa máy nào nhận chỗ thì mọi thứ như trước.

/* `device` là mã ngẫu nhiên của từng máy, để cùng một máy đăng nhập lại thì không bị coi là máy khác.
   `aside` là phiên phụ mà chính máy đó vừa mở để nhập lại mật khẩu. */
create table private.admin_machine (
  one boolean primary key default true check (one),
  session uuid not null, aside uuid,
  device text not null, name text not null,
  at timestamptz not null default now()
);
alter table private.admin_machine enable row level security;
revoke all on private.admin_machine from public, anon, authenticated;

/* Máy đang giữ tài khoản quản trị của người đang gọi. Đã đăng xuất, hết phiên hoặc quyền đã sang người khác thì coi như không có máy nào. */
create function private.held_machine() returns private.admin_machine
language sql stable security definer set search_path = '' as $$
  select m from private.admin_machine m join auth.sessions s on s.id = m.session
  where s.user_id = (select auth.uid()) and (s.not_after is null or s.not_after > now())
$$;
create function private.right_machine() returns boolean
language sql stable security definer set search_path = '' as $$
  select m.session is null or coalesce((select auth.jwt()) ->> 'session_id' in (m.session::text, m.aside::text), false) from private.held_machine() m
$$;

/* Như cũ, thêm điều kiện của quản trị: phải là máy đang giữ tài khoản. */
create or replace function private.let_in(role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when private.on_phone() then role <> 'admin' and private.signed_in()
      and exists (select from private.phones p where p.account = (select auth.uid()) and p.session::text = (select auth.jwt()) ->> 'session_id')
    else role <> 'admin' or (private.signed_in() and private.right_machine()) end
$$;

/* `op`: 'look' chỉ hỏi, 'claim' nhận chỗ nếu chưa máy nào giữ, 'take' chuyển hẳn sang máy này, 'join' cho phiên phụ của chính máy đang giữ.
   Trả về `state`: 'in' là dùng được, 'busy' là máy `name` đang giữ, 'gone' là phiên này đã bị đóng. */
create function public.admin_seat(device text, name text, op text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare held private.admin_machine; me uuid := (select auth.uid()); mine uuid := ((select auth.jwt()) ->> 'session_id')::uuid;
begin
  if private.on_phone() or not exists (select from public.accounts a where a.id = me and a.role = 'admin' and a.active and not a.must_change) then
    raise exception 'Chỉ dành cho tài khoản quản trị.' using errcode = '42501';
  end if;
  if admin_seat.op is null or admin_seat.op not in ('look', 'claim', 'take', 'join') or coalesce(length(admin_seat.device), 0) not between 20 and 100 or admin_seat.name is null then
    raise exception 'Yêu cầu không hợp lệ.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(7132); -- hai máy cùng đăng nhập thì chỉ một máy nhận được chỗ
  held := private.held_machine();
  if not private.signed_in() then return jsonb_build_object('state', 'gone', 'name', coalesce(held.name, '')); end if;
  if held.session = mine or (held.session is null and admin_seat.op in ('look', 'join')) then return jsonb_build_object('state', 'in', 'name', ''); end if;
  if admin_seat.op = 'join' and held.device = admin_seat.device then
    update private.admin_machine m set aside = mine where m.one;
    return jsonb_build_object('state', 'in', 'name', '');
  end if;
  if held.session is not null and (admin_seat.op in ('look', 'join') or (admin_seat.op = 'claim' and held.device <> admin_seat.device)) then
    return jsonb_build_object('state', 'busy', 'name', held.name);
  end if;
  insert into private.admin_machine (session, device, name) values (mine, admin_seat.device, left(admin_seat.name, 60))
    on conflict (one) do update set session = excluded.session, aside = null, device = excluded.device, name = excluded.name, at = now();
  delete from auth.sessions s where s.user_id = me and s.id <> mine;
  if held.session is not null then perform private.announce('db'); end if; -- máy vừa mất chỗ hỏi lại và về màn hình đăng nhập ngay
  return jsonb_build_object('state', 'in', 'name', '');
end $$;

revoke all on function private.held_machine(), private.right_machine() from public, anon, authenticated;
revoke all on function public.admin_seat(text, text, text) from public, anon;
grant execute on function public.admin_seat(text, text, text) to authenticated;
