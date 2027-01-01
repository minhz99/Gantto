-- DB-22, CHƯA DUYỆT, chưa chạy ở đâu ngoài PGlite.
-- Dự án bị xoá hoặc được thêm lại mà còn chuyến thì nhân viên tải lại đủ.
-- Chỉ thay thân một hàm: không đụng dòng dữ liệu nào, không khoá bảng.
-- Quay lại: chạy lại định nghĩa view_moved() cũ trong supabase/schema.sql.

CREATE OR REPLACE FUNCTION private.view_moved(since bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me text := private.person();
begin
  return exists (select from private.viewer_changed v where v.id = (select auth.uid()) and since <= v.seq)
    or exists (select from private.log l where l.seq > since and case l.tbl
      -- Dự án mới thêm hay vừa xoá thì chưa có, hoặc không còn, dòng nào khác đi kèm mà không nằm trong log.
      when 'projects' then case when l.before is null or l.after is null
        -- Trừ chuyến đi: xoá dự án vẫn giữ chuyến, nên chuyến cũ hiện ra hoặc ẩn đi theo dự án. Chuyến cũng vừa đổi thì changed_for_me() đã nhắc.
        then exists (select from public.trips t where t.project = l.id and not exists (select from private.log x where x.seq > since and x.tbl = 'trips' and x.id = t.id))
        else private.shows(l.before, me) <> private.shows(l.after, me)
        -- Chuyến đi của dự án không được xem vẫn hiện tên dự án, xem hidden_trips().
        or (l.before -> 'company' is distinct from l.after -> 'company' and l.id not in (select private.my_projects())) end
      when 'assignments' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
        and (l.before ->> 'person', l.before ->> 'project') is distinct from (l.after ->> 'person', l.after ->> 'project')
      when 'trips' then (private.on_trip(l.before, me) or private.on_trip(l.after, me))
        and (private.on_trip(l.before, me), l.before ->> 'project') is distinct from (private.on_trip(l.after, me), l.after ->> 'project')
      -- Quản trị vừa bật hoặc tắt việc xem chấm công của nhau.
      when 'settings' then coalesce(l.before -> 'rules' -> 'openDuties', 'false') is distinct from coalesce(l.after -> 'rules' -> 'openDuties', 'false')
      else false end);
end $function$;
