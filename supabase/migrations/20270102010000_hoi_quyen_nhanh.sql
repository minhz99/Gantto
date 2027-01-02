-- Hỏi "người này là ai" nhanh hơn. Postgres 17 lập lại kế hoạch chạy cho hàm SQL ở mỗi câu lệnh, còn plpgsql giữ kế hoạch trong cả phiên. Điều kiện bên trong giữ nguyên, không nới hay siết quyền nào.
create or replace function private.on_phone() returns boolean
language plpgsql stable set search_path = '' as $$
begin
  return (select jsonb_typeof(m.amr) = 'array' and jsonb_array_length(m.amr) > 0
    and not exists (select from jsonb_array_elements(m.amr) x where coalesce(x ->> 'method', x #>> '{}') = 'password')
    from (select coalesce((select auth.jwt()) -> 'amr', '[]') as amr) m);
end $$;
create or replace function private.signed_in() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select from auth.sessions s where s.id::text = (select auth.jwt()) ->> 'session_id'
    and s.user_id = (select auth.uid()) and (s.not_after is null or s.not_after > now()));
end $$;
create or replace function private.let_in(role text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.signed_in() and case when private.on_phone() then let_in.role <> 'admin'
      and exists (select from private.phones p where p.account = (select auth.uid()) and p.session::text = (select auth.jwt()) ->> 'session_id')
    else let_in.role <> 'admin' or private.right_machine() end;
end $$;
create or replace function private.role() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select a.role from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change and private.let_in(a.role));
end $$;
create or replace function private.person() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select nullif(a.person, '') from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change and private.let_in(a.role));
end $$;
create or replace function private.manages() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return coalesce(private.role() in ('admin', 'dieuphoi'), false);
end $$;
create or replace function private.sees_duties() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return coalesce(private.role() = 'nhanvien', false) and not coalesce(private.on_phone(), false)
    and exists (select from public.settings s where s.rules -> 'openDuties' = 'true');
end $$;
