-- Tải toàn bộ tốn ít bộ nhớ hơn: ghép thẳng thành chữ thay vì dựng cả bộ dữ liệu thành jsonb rồi mới đổi ra chữ. Nội dung trả về như cũ.
drop function public.pull(bigint);
create function public.pull(since bigint default null) returns json
language plpgsql stable set search_path = '' as $$
declare
  v bigint := private.latest(); boss boolean := private.manages();
  t text; list json; ids text[]; touched jsonb := '[]'; out text := '';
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
    ids := case when whole then null else array(select e ->> 1 from jsonb_array_elements(touched) e where e ->> 0 = t) end;
    list := '[]';
    if whole or cardinality(ids) > 0 then
      -- Chuyến đi của dự án không được xem đứng sau, xem hidden_trips().
      execute format('select coalesce(json_agg(r.row order by r.part, r.id), ''[]'') from (select to_jsonb(x) as row, 0 as part, x.id from public.%I x where $2 or x.id = any ($1)%s) r', t,
        case when t = 'trips' then ' union all select h.value, 1, h.value ->> ''id'' from jsonb_array_elements(case when $2 then private.hidden_trips() else private.hidden_trips($1) end) h' else '' end)
        into list using ids, whole;
    end if;
    out := out || case when out = '' then '' else ', ' end || to_json(t)::text || ': ' || list::text;
  end loop;
  return json_build_object('seq', v, 'whole', whole, 'rows', ('{' || out || '}')::json, 'touched', touched);
end $$;
revoke all on function public.pull(bigint) from public, anon;
grant execute on function public.pull(bigint) to authenticated, service_role;
