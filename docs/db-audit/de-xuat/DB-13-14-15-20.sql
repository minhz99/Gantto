-- DB-13, DB-14, DB-15, DB-20 gộp làm một. CHƯA DUYỆT, chưa chạy ở đâu ngoài PGlite.
-- Không đụng dòng dữ liệu nào của công ty. Chỉ khoá private.beats (hai hay ba dòng) trong tích tắc để nới điều kiện tên.
-- Quay lại: chạy lại định nghĩa cũ của pull(), board(), tidy(), health() trong supabase/schema.sql, rồi bỏ private.me_moved() và private.hidden_trips(text[]).
-- Lúc đưa vào supabase/migrations thì thêm mục tidy vào src/health.ts, để trang Lưu trữ báo khi việc dọn hỏng.
-- Cùng lúc đó sửa test "chuyển lịch sử về máy lưu hồ sơ" trong supabase/policies.test.ts: nó hỏi đúng số thứ tự lúc quản trị vừa bị đổi quyền, nay được tải đủ.

-- DB-20: quản lý vừa bị đổi quyền rồi được trả lại thì cũng tải đủ, như nhân viên.
create function private.me_moved(since bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from private.viewer_changed v where v.id = (select auth.uid()) and since <= v.seq)
$$;
revoke all on function private.me_moved(bigint) from public, anon;
grant execute on function private.me_moved(bigint) to authenticated;

-- DB-13: đổi một chuyến thì chỉ dựng đúng chuyến đó, không dựng lại mọi chuyến bị ẩn.
CREATE OR REPLACE FUNCTION private.hidden_trips(ids text[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('title', p.company, 'place', '', 'works', '[]'::jsonb, 'gear', '[]'::jsonb,
      'people', (select coalesce(jsonb_agg(jsonb_build_object('person', x.v ->> 'person', 'role', '') order by x.n), '[]') from jsonb_array_elements(t.people) with ordinality x(v, n))) order by t.id), '[]')
  from public.trips t join public.projects p on p.id = t.project
  where private.role() = 'nhanvien' and t.id = any (ids) and t.project not in (select private.my_projects())
$function$;
revoke all on function private.hidden_trips(text[]) from public, anon;
grant execute on function private.hidden_trips(text[]) to authenticated;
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
        if t = 'trips' then list := list || private.hidden_trips(ids); end if;
      end if;
    end if;
    out := out || jsonb_build_object(t, list);
  end loop;
  return jsonb_build_object('seq', v, 'whole', whole, 'rows', out, 'touched', touched);
end $function$;

-- DB-14: hỏi người đang xem một lần thay vì cho từng dòng phân công.
CREATE OR REPLACE FUNCTION public.board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare everything boolean := private.manages();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object('seq', private.latest(),
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'type', p.type, 'status', p.status, 'tech', p.tech,
        'sales', p.sales, 'signed', p.signed, 'deadline', p.deadline, 'milestones', p.milestones, 'products', p.products) order by p.id), '[]')
      from public.projects p where everything or p.id in (select private.my_projects())),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from public.assignments a
      where everything or a.person = (select private.person()) or a.project in (select private.my_projects())),
    'trips', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.trips t
      where everything or t.project = '' or t.project in (select private.my_projects())) || private.hidden_trips());
end $function$;

-- DB-15: một bước dọn hỏng thì các bước khác vẫn chạy, và ghi lại để health() báo.
alter table private.beats drop constraint beats_name_check, add constraint beats_name_check check (name in ('sao-luu', 'thong-bao', 'don-dep'));
create or replace function private.tidy() returns void
language plpgsql security definer set search_path = '' as $$
declare wrong text := '';
begin
  begin
    delete from private.calls c where c.at < now() - interval '1 day';
  exception when others then wrong := wrong || 'cuộc gọi: ' || sqlerrm || '. '; end;
  begin
    delete from private.pairings p where p.at < now() - interval '1 day';
  exception when others then wrong := wrong || 'mã nối điện thoại: ' || sqlerrm || '. '; end;
  begin
    if to_regclass('cron.job_run_details') is not null then
      execute 'delete from cron.job_run_details d where coalesce(d.end_time, d.start_time) < now() - interval ''7 days''';
    end if;
  exception when others then wrong := wrong || 'sổ chạy nền: ' || sqlerrm || '. '; end;
  perform private.beat('don-dep', wrong);
  if wrong <> '' then raise warning 'Dọn hằng đêm hỏng: %', wrong; end if;
end $$;
CREATE OR REPLACE FUNCTION public.health()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare backup jsonb; push jsonb; tidy jsonb; bytes bigint := 0; n bigint; t text;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới xem được tình trạng hệ thống.' using errcode = '42501'; end if;
  select jsonb_build_object('ok', b.ok_at, 'fail', b.fail_at, 'note', b.note, 'late', coalesce(b.ok_at, b.since) < now() - interval '48 hours') into backup
    from private.beats b where b.name = 'sao-luu';
  -- Vừa bật thông báo đẩy thì tính giờ từ lúc bật.
  select jsonb_build_object('ok', b.ok_at, 'fail', b.fail_at, 'note', b.note, 'late', greatest(b.ok_at, b.since, k.at) < now() - interval '1 hour') into push
    from private.push_key k join private.beats b on b.name = 'thong-bao';
  select jsonb_build_object('ok', b.ok_at, 'fail', b.fail_at, 'note', b.note, 'late', coalesce(b.ok_at, b.since) < now() - interval '48 hours') into tidy
    from private.beats b where b.name = 'don-dep';
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] loop
    execute format('select coalesce(sum(octet_length(to_jsonb(x)::text) + 1), 0) from public.%I x', t) into n;
    bytes := bytes + n;
  end loop;
  return jsonb_build_object('backup', backup, 'push', push, 'tidy', tidy, 'pull', bytes, 'size', pg_catalog.pg_database_size(pg_catalog.current_database()),
    'waiting', (select count(*) from private.log l where l.seq < private.history_cut()));
end $function$;
