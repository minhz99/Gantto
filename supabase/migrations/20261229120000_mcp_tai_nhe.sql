-- Kết nối MCP tải mọi thứ trừ chấm công: không công cụ nào dùng tới, mà đó là phần lớn nhất.

/* Như pull() tải toàn bộ, nhưng `duties` luôn rỗng. Chạy bằng quyền của người gọi, nên RLS quyết định thấy được gì. */
create function public.claude_pull() returns jsonb
language plpgsql stable set search_path = '' as $$
declare t text; list jsonb; out jsonb := '{"duties": []}';
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'trips', 'groups', 'settings', 'customers'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t) into list;
    if t = 'trips' then list := list || private.hidden_trips(); end if;
    out := out || jsonb_build_object(t, list);
  end loop;
  return jsonb_build_object('seq', private.latest(), 'whole', true, 'rows', out, 'touched', '[]'::jsonb);
end $$;

revoke all on function public.claude_pull() from public, anon;
grant execute on function public.claude_pull() to authenticated;
