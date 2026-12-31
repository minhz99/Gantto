-- DB-20, CHƯA DUYỆT, chưa chạy ở đâu ngoài PGlite.
-- pull() của quản lý cũng xét lần đổi quyền gần nhất của chính tài khoản đó, như của nhân viên.
-- Chỉ thêm một hàm và thay thân một hàm: không đụng dòng dữ liệu nào, không khoá bảng.
-- Quay lại: chạy lại định nghĩa pull() cũ trong supabase/schema.sql rồi bỏ private.me_moved().

create or replace function private.me_moved(since bigint)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select exists (select from private.viewer_changed v where v.id = (select auth.uid()) and since <= v.seq)
$function$;
revoke all on function private.me_moved(bigint) from public, anon;
grant execute on function private.me_moved(bigint) to authenticated;

CREATE OR REPLACE FUNCTION public.pull(since bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v bigint := private.latest(); boss boolean := private.manages();
  t text; list jsonb; ids text[]; touched jsonb := '[]'; out jsonb := '{}';
  whole boolean := since is null or since > v or v - since > 2000 or since < private.trimmed_to();
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  if not whole then whole := case when boss then private.me_moved(since) else private.view_moved(since) end; end if;
  if not whole then
    if boss then select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed(since) c;
    else select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed_for_me(since) c; end if;
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] loop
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
end $function$;
