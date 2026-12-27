-- Quản trị chọn nhân viên có xem được chấm công của nhau không, ở rules.openDuties trong Cài đặt công ty.
-- Chỉ thêm một chính sách đọc và thay hai hàm đồng bộ, không đụng tới dòng nào. Chưa bật thì ai cũng chỉ đọc được chấm công của mình như trước.

/* Nhân viên đang gọi có đọc được chấm công của mọi người không. Điện thoại chỉ hiện công của mình nên không tải của người khác. */
create function private.sees_duties() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.role() = 'nhanvien', false) and not coalesce(private.on_phone(), false)
    and exists (select from public.settings s where s.rules -> 'openDuties' = 'true')
$$;
revoke all on function private.sees_duties() from public, anon;
grant execute on function private.sees_duties() to authenticated;

-- Chỉ thêm quyền đọc. Sửa công của người khác vẫn bị các chính sách ghi chặn như cũ.
create policy "đọc của nhau" on public.duties for select to authenticated using ((select private.sees_duties()));

/* Như trước, thêm trường hợp cài đặt trên vừa đổi: máy nhân viên tải lại toàn bộ, tắt đi thì mất ngay công của người khác. */
create or replace function private.view_moved(since bigint) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person();
begin
  return exists (select from private.viewer_changed v where v.id = (select auth.uid()) and since <= v.seq)
    or exists (select from private.log l where l.seq > since and case l.tbl
      -- Dự án mới thêm hay vừa xoá thì chưa có, hoặc không còn, dòng nào khác đi kèm mà không nằm trong log.
      when 'projects' then l.before is not null and l.after is not null and (private.shows(l.before, me) <> private.shows(l.after, me)
        -- Chuyến đi của dự án không được xem vẫn hiện tên dự án, xem hidden_trips().
        or (l.before -> 'company' is distinct from l.after -> 'company' and l.id not in (select private.my_projects())))
      when 'assignments' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
        and (l.before ->> 'person', l.before ->> 'project') is distinct from (l.after ->> 'person', l.after ->> 'project')
      when 'trips' then (private.on_trip(l.before, me) or private.on_trip(l.after, me))
        and (private.on_trip(l.before, me), l.before ->> 'project') is distinct from (private.on_trip(l.after, me), l.after ->> 'project')
      -- Quản trị vừa bật hoặc tắt việc xem chấm công của nhau.
      when 'settings' then coalesce(l.before -> 'rules' -> 'openDuties', 'false') is distinct from coalesce(l.after -> 'rules' -> 'openDuties', 'false')
      else false end);
end $$;

/* Như trước, chỉ thêm: đang cho xem chấm công của nhau thì nhắc tới mọi buổi vừa đổi. */
create or replace function private.changed_for_me(since bigint) returns table (tbl text, id text)
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person(); mine text[]; named text[]; renamed text[]; every_duty boolean := private.sees_duties();
begin
  mine := array(select private.my_projects() union
    select l.id from private.log l where l.seq > since and l.tbl = 'projects' and (private.shows(l.before, me) or private.shows(l.after, me)));
  -- Tên khách hàng của những dự án đó, và riêng những tên vừa đổi: khách hàng ấy có thể vừa hiện ra hoặc không còn được xem.
  renamed := array(select n.name from private.log l cross join lateral (values (l.before ->> 'company'), (l.after ->> 'company')) n (name)
    where l.seq > since and l.tbl = 'projects' and l.id = any (mine) and n.name is not null and l.before -> 'company' is distinct from l.after -> 'company');
  named := renamed || array(select p.company from public.projects p where p.id = any (mine));
  return query select 'customers', c.id from public.customers c where private.called(to_jsonb(c)) && renamed
    union select distinct l.tbl, l.id from private.log l where l.seq > since and case l.tbl
    when 'people' then true when 'settings' then true when 'trips' then true
    when 'projects' then l.id = any (mine)
    when 'assignments' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
      or coalesce(l.before ->> 'project' = any (mine), false) or coalesce(l.after ->> 'project' = any (mine), false)
    when 'duties' then every_duty or coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
    when 'customers' then private.called(l.before) && named or private.called(l.after) && named
    else false end;
end $$;
