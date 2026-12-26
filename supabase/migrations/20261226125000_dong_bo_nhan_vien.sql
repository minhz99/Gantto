-- Máy nhân viên chỉ tải phần vừa đổi, như máy quản lý. Trước đây ai sửa gì thì mọi máy nhân viên tải lại toàn bộ.
-- Chỉ thêm bảng, hàm, trigger, không đụng tới dòng nào đang có. Quyền xem vẫn do RLS quyết định như cũ.
-- Khi quyền xem của người gọi có thể đã đổi thì vẫn trả bản đầy đủ, nên máy đó mất ngay những gì không còn được xem.

/* Tài khoản được gắn với người khác hoặc đổi vai ở phiên bản nào. Máy còn dữ liệu từ phiên bản đó trở về trước phải tải lại toàn bộ. */
create table private.viewer_changed (id uuid primary key references public.accounts on delete cascade, seq bigint not null);
alter table private.viewer_changed enable row level security;
revoke all on private.viewer_changed from public, anon, authenticated;
create function private.viewer_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.viewer_changed (id, seq) values (new.id, private.lock_writes()) on conflict (id) do update set seq = excluded.seq;
  return null;
end $$;
create trigger viewer_changed after update of role, person, active on public.accounts for each row
  when ((old.role, old.person, old.active) is distinct from (new.role, new.person, new.active)) execute function private.viewer_changed();

/* Bản này của dự án có tự cho người đó xem không. Phải khớp với private.my_projects(). */
create function private.shows(p jsonb, me text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((p ->> 'shared')::boolean, false) or coalesce(me in (p ->> 'tech', p ->> 'sales'), false)
    or coalesce(p -> 'viewers' ? me, false) or coalesce(p -> 'helpers' ? me, false)
$$;
create function private.on_trip(t jsonb, me text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(me is not null and t -> 'people' @> jsonb_build_array(jsonb_build_object('person', me)), false)
$$;

/* Từ `since` tới nay, tập dự án mà nhân viên đang gọi được xem có thể đã đổi không. Thà báo thừa còn hơn thiếu. */
create function private.view_moved(since bigint) returns boolean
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
      else false end);
end $$;

/* Những dòng đã đổi mà nhân viên đang gọi được biết, kể cả dòng vừa bị xoá hoặc chuyển đi khỏi dự án của người đó.
   Chỉ có mã dòng. Thay đổi ở dự án không được xem thì không nhắc tới. Chỉ dùng khi view_moved() là false. */
create function private.changed_for_me(since bigint) returns table (tbl text, id text)
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person(); mine text[];
begin
  mine := array(select private.my_projects() union
    select l.id from private.log l where l.seq > since and l.tbl = 'projects' and (private.shows(l.before, me) or private.shows(l.after, me)));
  return query select distinct l.tbl, l.id from private.log l where l.seq > since and case l.tbl
    when 'people' then true when 'settings' then true when 'trips' then true
    when 'projects' then l.id = any (mine)
    when 'assignments' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
      or coalesce(l.before ->> 'project' = any (mine), false) or coalesce(l.after ->> 'project' = any (mine), false)
    when 'duties' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
    else false end;
end $$;

create or replace function public.pull(since bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v bigint := private.latest(); boss boolean := private.manages();
  t text; list jsonb; ids text[]; touched jsonb := '[]'; out jsonb := '{}';
  whole boolean := since is null or since > v or v - since > 2000;
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  if not whole and not boss then whole := private.view_moved(since); end if;
  if not whole then
    if boss then select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed(since) c;
    else select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed_for_me(since) c; end if;
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings'] loop
    if whole then
      execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t) into list;
      if t = 'trips' then list := list || private.hidden_trips(); end if;
    else
      ids := array(select e ->> 1 from jsonb_array_elements(touched) e where e ->> 0 = t);
      list := '[]';
      if cardinality(ids) > 0 then
        execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x where x.id = any ($1)', t) into list using ids;
        if t = 'trips' then list := list || (select coalesce(jsonb_agg(h order by h ->> 'id'), '[]') from jsonb_array_elements(private.hidden_trips()) h where h ->> 'id' = any (ids)); end if;
      end if;
    end if;
    out := out || jsonb_build_object(t, list);
  end loop;
  return jsonb_build_object('seq', v, 'whole', whole, 'rows', out, 'touched', touched);
end $$;

revoke all on function private.viewer_changed(), private.shows(jsonb, text), private.on_trip(jsonb, text), private.view_moved(bigint), private.changed_for_me(bigint) from public, anon, authenticated;
grant execute on function private.view_moved(bigint), private.changed_for_me(bigint) to authenticated;
