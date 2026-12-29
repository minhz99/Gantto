-- Quản trị xem và sửa cài đặt công ty qua kết nối MCP. Chỉ thay hai hàm và thêm ba hàm, không đụng tới dòng nào.

/* Phiên MCP của quản trị không có quyền quản trị: private.role() vẫn theo quy tắc một máy (20261228010000_quan_tri_mot_may.sql), nên ai có mật khẩu
   cũng không dùng đường này để đọc dự án, tài khoản hay bản sao lưu. Phiên đó chỉ gọi được claude_company và claude_settings bên dưới.
   Quản trị đăng nhập lại hoặc chuyển máy thì admin_seat đóng mọi phiên khác, kể cả phiên MCP. */
create or replace function public.claude_begin() returns void
language plpgsql security definer set search_path = '' as $$
declare mine text := (select auth.jwt()) ->> 'session_id';
begin
  if private.on_phone() or not private.signed_in() or not exists (select from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change) then
    raise exception 'Tài khoản này không kết nối được MCP.' using errcode = '42501';
  end if;
  delete from private.claude_sessions c where c.account = (select auth.uid()) and not exists (select from auth.sessions s where s.id = c.session);
  insert into private.claude_sessions (session, account) values (mine::uuid, (select auth.uid())) on conflict (session) do nothing;
end $$;

create or replace function public.claude_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', a.role, 'name', a.name, 'person', a.person) from public.accounts a
  where a.id = (select auth.uid()) and a.active and not a.must_change and a.role in ('admin', 'dieuphoi', 'nhanvien')
    and private.signed_in() and not private.on_phone()
    and ((select auth.jwt()) ->> 'session_id')::uuid in (select private.my_claude_sessions())
$$;

create function private.need_claude_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.claude_me() ->> 'role' is distinct from 'admin' then raise exception 'Chỉ quản trị xem và sửa được cài đặt theo cách này.' using errcode = '42501'; end if;
end $$;

/* Cài đặt, và phần của dữ liệu đủ để biết mục nào đang được dùng: đang dùng thì chỉ ngừng dùng chứ không xoá. Không có tên khách hàng, liên hệ, ghi chú. */
create function public.claude_company() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_claude_admin();
  return jsonb_build_object(
    'settings', (select to_jsonb(s) from public.settings s limit 1),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'type', p.type, 'status', p.status, 'phase', p.phase, 'tech', p.tech, 'sales', p.sales, 'units', p.units,
      'helpers', p.helpers, 'milestones', p.milestones, 'waiting', p.waiting, 'extra', p.extra)), '[]') from public.projects p),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'dept', p.dept, 'team', p.team)), '[]') from public.people p),
    'places', (select coalesce(jsonb_agg(distinct d.place), '[]') from public.duties d),
    'works', (select coalesce(jsonb_agg(distinct w.key), '[]') from (select a.work as key from public.assignments a where a.work <> ''
      union select x from public.trips t, jsonb_array_elements_text(to_jsonb(t.works)) x) w));
end $$;

/* Ghi cả dòng cài đặt. `types` là các dự án phải đổi tên loại hình theo: [{id, before, after}]. Ai vừa sửa thì báo trùng, không ghi đè. */
create function public.claude_settings(before jsonb, after jsonb, types jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare cur jsonb; t record; n int; cols text;
begin
  perform private.need_claude_admin();
  if after is null or jsonb_typeof(after) <> 'object' or after ->> 'id' is distinct from 'company' or jsonb_typeof(coalesce(types, '[]')) <> 'array' then
    raise exception 'Thay đổi không hợp lệ.' using errcode = '22023';
  end if;
  perform private.lock_writes();
  select to_jsonb(s) into cur from public.settings s where s.id = 'company';
  if cur is distinct from nullif(before, 'null') then raise sqlstate 'PT409' using message = 'conflict'; end if;
  if cur is null then insert into public.settings select * from jsonb_populate_record(null::public.settings, after);
  else
    select string_agg(format('%I', attname), ', ' order by attnum) into cols from pg_catalog.pg_attribute
      where attrelid = 'public.settings'::regclass and attnum > 0 and not attisdropped;
    execute format('update public.settings x set (%s) = (select %s from jsonb_populate_record(null::public.settings, $1)) where x.id = ''company''', cols, cols) using cur || after;
  end if;
  for t in select x ->> 'id' as id, x ->> 'before' as b, x ->> 'after' as a from jsonb_array_elements(coalesce(types, '[]')) x loop
    update public.projects p set type = t.a where p.id = t.id and p.type = t.b;
    get diagnostics n = row_count;
    if n = 0 then raise sqlstate 'PT409' using message = 'conflict'; end if;
  end loop;
  perform private.announce('db');
end $$;

revoke all on function private.need_claude_admin() from public, anon, authenticated;
revoke all on function public.claude_company(), public.claude_settings(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.claude_company(), public.claude_settings(jsonb, jsonb, jsonb) to authenticated;
