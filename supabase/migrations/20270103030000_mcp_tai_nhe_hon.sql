-- Mỗi lần dùng một công cụ MCP là một lượt gọi hàm này. Ghép thẳng thành chữ như pull() thay vì dựng cả bộ dữ liệu thành jsonb rồi mới đổi ra chữ.
-- Đổi kiểu trả về nên phải xoá rồi tạo lại. Dữ liệu và quyền xem giữ nguyên.
drop function if exists public.claude_pull();
create function public.claude_pull() returns json language plpgsql stable set search_path = '' as $$
declare t text; list json; out text := '"duties": []';
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'trips', 'groups', 'settings', 'customers'] loop
    -- Chuyến đi của dự án không được xem đứng sau, xem hidden_trips().
    execute format('select coalesce(json_agg(r.row order by r.part, r.id), ''[]'') from (select to_jsonb(x) as row, 0 as part, x.id from public.%I x%s) r', t,
      case when t = 'trips' then ' union all select h.value, 1, h.value ->> ''id'' from jsonb_array_elements(private.hidden_trips()) h' else '' end) into list;
    out := out || ', ' || to_json(t)::text || ': ' || list::text;
  end loop;
  return json_build_object('seq', private.latest(), 'whole', true, 'rows', ('{' || out || '}')::json, 'touched', '[]'::json);
end $$;
revoke all on function public.claude_pull() from public, anon;
grant execute on function public.claude_pull() to authenticated, service_role;
notify pgrst, 'reload schema';
