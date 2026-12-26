-- Bản web trên điện thoại: vào bằng mã QR hiện trong Gantto, không dùng mật khẩu. Chỉ thêm bảng và hàm, không đụng tới dòng nào đang có.

/* Địa chỉ bản web của công ty, Gantto Admin ghi sau khi đưa lên. */
create table private.site (
  one boolean primary key default true check (one),
  url text not null check (url ~ '^https://[a-z0-9][a-z0-9.-]{1,250}/$')
);
/* Mỗi lần mở mã QR là một dòng, sống ba phút. Mã và khoá riêng của điện thoại chỉ được giữ dạng băm. */
create table private.pairings (
  id uuid primary key default gen_random_uuid(),
  account uuid not null unique references public.accounts on delete cascade,
  code text not null unique,
  phone text, device text not null default '', number text not null default '',
  allowed boolean not null default false,
  at timestamptz not null default now()
);
/* Điện thoại đã nối. `session` còn trống là đã được cho vào nhưng chưa kịp mở phiên. */
create table private.phones (
  id uuid primary key default gen_random_uuid(),
  account uuid not null references public.accounts on delete cascade,
  device text not null, phone text not null,
  session uuid unique,
  at timestamptz not null default now()
);
create index phones_account on private.phones (account);
alter table private.site enable row level security;
alter table private.pairings enable row level security;
alter table private.phones enable row level security;
revoke all on private.site, private.pairings, private.phones from public, anon, authenticated;

create function private.hash(secret text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(secret, 'UTF8')), 'hex') $$;

/* Phiên mở bằng mật khẩu luôn mang dấu "password". Phiên không có dấu đó là của điện thoại, kể cả khi điện thoại không chịu khai. */
create function private.on_phone() returns boolean
language sql stable set search_path = '' as $$
  select jsonb_typeof(m.amr) = 'array' and jsonb_array_length(m.amr) > 0
    and not exists (select from jsonb_array_elements(m.amr) x where coalesce(x ->> 'method', x #>> '{}') = 'password')
  from (select coalesce((select auth.jwt()) -> 'amr', '[]') as amr) m
$$;
/* Điện thoại bị gỡ, hoặc mọi phiên bị đóng vì đổi mật khẩu, thì mất quyền ngay chứ không chờ token hết hạn. Quản trị không dùng điện thoại. */
create function private.let_in(role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when private.on_phone() then role <> 'admin' and private.signed_in()
      and exists (select from private.phones p where p.account = (select auth.uid()) and p.session::text = (select auth.jwt()) ->> 'session_id')
    else role <> 'admin' or private.signed_in() end
$$;
create or replace function private.role() returns text
language sql stable security definer set search_path = '' as $$
  select a.role from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change and private.let_in(a.role)
$$;
create or replace function private.person() returns text
language sql stable security definer set search_path = '' as $$
  select nullif(a.person, '') from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change and private.let_in(a.role)
$$;

/* Điện thoại chỉ để xem, chặn ở database chứ không chỉ ở giao diện. */
create function private.no_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.on_phone() then raise exception 'Bản web trên điện thoại chỉ để xem.' using errcode = '42501'; end if;
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['public.people', 'public.projects', 'public.assignments', 'public.duties', 'public.trips', 'public.groups', 'public.settings', 'public.customers', 'public.accounts',
    'private.files', 'private.calls', 'private.hub', 'private.backup_key', 'private.site'] loop
    execute format('create trigger no_phone before insert or update or delete on %s for each statement execute function private.no_phone()', t);
  end loop;
end $$;

/* Phiên điện thoại vẫn gọi thẳng được máy chủ đăng nhập để đặt mật khẩu mới, rồi vào lại với đủ quyền. Còn điện thoại đang nối thì mật khẩu và email không đổi được:
   Gantto ở máy tính gỡ hết điện thoại trước rồi mới đổi. Quản trị cấp lại mật khẩu thì phiên cũ đã bị đóng từ bước khoá. */
create function private.keep_login() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (to_jsonb(new) -> 'encrypted_password', to_jsonb(new) -> 'email', to_jsonb(new) -> 'email_change', to_jsonb(new) -> 'phone', to_jsonb(new) -> 'phone_change')
      is distinct from (to_jsonb(old) -> 'encrypted_password', to_jsonb(old) -> 'email', to_jsonb(old) -> 'email_change', to_jsonb(old) -> 'phone', to_jsonb(old) -> 'phone_change')
    and exists (select from private.phone_sessions(new.id)) then raise exception 'Gỡ các điện thoại đã nối rồi mới đổi được mật khẩu.' using errcode = '42501'; end if;
  return new;
end $$;
create function private.phone_sessions(account uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from auth.sessions s join auth.mfa_amr_claims c on c.session_id = s.id where s.user_id = account
  group by s.id having not bool_or(c.authentication_method = 'password')
$$;
create trigger keep_login before update on auth.users for each row execute function private.keep_login();
create function public.drop_phones() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.on_phone() then raise exception 'Chỉ gỡ được từ Gantto trên máy tính.' using errcode = '42501'; end if;
  delete from private.pairings p where p.account = (select auth.uid());
  delete from private.phones p where p.account = (select auth.uid());
  delete from auth.sessions s where s.id in (select private.phone_sessions((select auth.uid())));
end $$;

create function public.site_address() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return coalesce((select s.url from private.site s), '');
end $$;
create function public.set_site_address(url text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới đổi được địa chỉ bản web.' using errcode = '42501'; end if;
  if set_site_address.url = '' then delete from private.site where one;
  else insert into private.site (url) values (set_site_address.url) on conflict (one) do update set url = excluded.url; end if;
end $$;

-- ---------- Trên Gantto ở máy tính ----------

create function private.may_pair() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(private.role(), 'admin') = 'admin' or private.on_phone() then raise exception 'Tài khoản này không nối được điện thoại.' using errcode = '42501'; end if;
end $$;
create function public.pair_start(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  perform private.may_pair();
  if length(pair_start.code) < 40 or length(pair_start.code) > 100 then raise exception 'Mã không hợp lệ.' using errcode = '22023'; end if;
  delete from private.pairings p where p.account = (select auth.uid()) or p.at < now() - interval '3 minutes';
  insert into private.pairings (account, code) values ((select auth.uid()), private.hash(pair_start.code)) returning id into made;
  return made;
end $$;
/* null là mã đã hết hạn, đã dùng hoặc bị huỷ. */
create function public.pair_state(pair uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.may_pair();
  return (select jsonb_build_object('device', p.device, 'number', p.number, 'allowed', p.allowed) from private.pairings p
    where p.id = pair and p.account = (select auth.uid()) and p.at > now() - interval '3 minutes');
end $$;
/* `number` là số người dùng đang thấy, để không xác nhận nhầm máy khác. */
create function public.pair_answer(pair uuid, number text, allow boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.may_pair();
  if not allow then delete from private.pairings p where p.id = pair and p.account = (select auth.uid()); return; end if;
  update private.pairings p set allowed = true where p.id = pair and p.account = (select auth.uid()) and p.phone is not null and p.number = pair_answer.number and p.at > now() - interval '3 minutes';
  if not found then raise exception 'Mã đã hết hạn. Tạo mã mới rồi quét lại.' using errcode = '23514'; end if;
end $$;
create function public.my_phones() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.may_pair();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'device', p.device, 'at', p.at) order by p.at desc), '[]')
    from private.phones p join auth.sessions s on s.id = p.session where p.account = (select auth.uid()));
end $$;
create function public.drop_phone(phone uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare gone uuid;
begin
  perform private.may_pair();
  delete from private.phones p where p.id = drop_phone.phone and p.account = (select auth.uid()) returning p.session into gone;
  delete from auth.sessions s where s.id = gone and s.user_id = (select auth.uid());
end $$;

-- ---------- Từ điện thoại, qua hàm accounts vì lúc này chưa đăng nhập ----------

/* Máy quét đầu tiên giữ mã, máy sau không chen vào được. Trả về số để người dùng so với màn hình máy tính. */
create function public.pair_scan(code text, phone text, device text) returns text
language plpgsql security definer set search_path = '' as $$
declare shown text;
begin
  update private.pairings p set phone = private.hash(pair_scan.phone), device = left(pair_scan.device, 60),
      number = case when p.number = '' then (100 + floor(random() * 900))::int::text else p.number end
    where p.code = private.hash(pair_scan.code) and p.at > now() - interval '3 minutes' and (p.phone is null or p.phone = private.hash(pair_scan.phone))
    returning p.number into shown;
  return shown;
end $$;
/* Đã xác nhận thì trả về tài khoản, đúng một lần. */
create function public.pair_claim(code text, phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p private.pairings; email text;
begin
  select * into p from private.pairings x where x.code = private.hash(pair_claim.code) and x.phone = private.hash(pair_claim.phone) and x.at > now() - interval '3 minutes' for update;
  if p.id is null then return jsonb_build_object('state', 'gone'); end if;
  if not p.allowed then return jsonb_build_object('state', 'wait'); end if;
  delete from private.pairings x where x.id = p.id;
  select a.username into email from public.accounts a where a.id = p.account and a.active and not a.must_change and a.role <> 'admin';
  if email is null then return jsonb_build_object('state', 'gone'); end if;
  -- Dòng cũ của điện thoại đã thoát hoặc chưa từng vào thì dọn luôn.
  delete from private.phones x where x.account = p.account and x.at < now() - interval '5 minutes' and not exists (select from auth.sessions s where s.id = x.session);
  insert into private.phones (account, device, phone) values (p.account, p.device, p.phone);
  return jsonb_build_object('state', 'in', 'email', email);
end $$;
/* Điện thoại vừa mở phiên thì nhận chỗ của mình. Trước đó phiên này chưa đọc được gì. */
create function public.phone_ready(phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare mine text := (select auth.jwt()) ->> 'session_id';
begin
  update private.phones p set session = mine::uuid where p.account = (select auth.uid()) and p.phone = private.hash(phone_ready.phone)
    and (p.session is null or p.session::text = mine) and p.at > now() - interval '5 minutes';
  if not found then raise exception 'Điện thoại này chưa được xác nhận.' using errcode = '42501'; end if;
end $$;

revoke all on function private.hash(text), private.on_phone(), private.let_in(text), private.no_phone(), private.may_pair(), private.keep_login(), private.phone_sessions(uuid) from public, anon, authenticated;
revoke all on function public.site_address(), public.set_site_address(text), public.pair_start(text), public.pair_state(uuid), public.pair_answer(uuid, text, boolean),
  public.my_phones(), public.drop_phone(uuid), public.drop_phones(), public.phone_ready(text) from public, anon;
grant execute on function public.site_address(), public.set_site_address(text), public.pair_start(text), public.pair_state(uuid), public.pair_answer(uuid, text, boolean),
  public.my_phones(), public.drop_phone(uuid), public.drop_phones(), public.phone_ready(text) to authenticated;
revoke all on function public.pair_scan(text, text, text), public.pair_claim(text, text) from public, anon, authenticated;
grant execute on function public.pair_scan(text, text, text), public.pair_claim(text, text) to service_role;
