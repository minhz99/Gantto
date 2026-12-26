-- Lưu trữ dự án cũ: lịch sử thay đổi của dự án đã xong chuyển sang máy lưu hồ sơ, dự án vẫn ở lại đây và chỉ đọc.
-- File này chỉ thêm bảng, hàm, trigger, không xoá dòng nào. Lịch sử chỉ bị xoá khi quản trị chạy archive_trim() cho từng dự án,
-- sau khi database tự đối chiếu gói đã ghi trên máy lưu hồ sơ với dữ liệu đang có.

create table private.archives (
  id uuid primary key default gen_random_uuid(),
  project text not null unique, -- không ràng buộc với projects, như private.files
  state text not null check (state in ('dang', 'giu', 'xong')), -- dang: đang đóng gói; giu: đã có gói, lịch sử còn ở đây; xong: lịch sử chỉ còn ở gói
  device text not null, path text not null default '', size bigint not null default 0,
  sha text not null default '', rows int not null default 0, upto bigint not null default 0,
  at timestamptz not null default now()
);
/* Số thứ tự lớn nhất đã bị xoá khỏi lịch sử. Máy nào còn dữ liệu cũ hơn mốc này thì phải tải lại toàn bộ. */
create table private.trimmed (one boolean primary key default true check (one), seq bigint not null);
alter table private.archives enable row level security;
alter table private.trimmed enable row level security;
revoke all on private.archives, private.trimmed from public, anon, authenticated;

-- ---------- Khoá ghi ----------

/* Dự án đang hoặc đã lưu trữ thì chỉ đọc. Câu lệnh SQL chạy thẳng trên database (nâng cấp) không có người gọi nên không bị chặn. */
create function private.keep_archived() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a text; b text;
begin
  if (select auth.uid()) is null then return coalesce(new, old); end if;
  if tg_table_name = 'projects' then a := case when tg_op <> 'INSERT' then old.id end; b := case when tg_op <> 'DELETE' then new.id end;
  else a := case when tg_op <> 'INSERT' then old.project end; b := case when tg_op <> 'DELETE' then new.project end; end if;
  if exists (select from private.archives x where x.project in (a, b)) then
    raise exception 'Dự án này đã lưu trữ nên chỉ xem được. Nhờ quản trị mở lại dự án.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger keep_archived before insert or update or delete on public.projects for each row execute function private.keep_archived();
create trigger keep_archived before insert or update or delete on public.assignments for each row execute function private.keep_archived();
create trigger keep_archived before insert or update or delete on public.trips for each row execute function private.keep_archived();

-- ---------- Nội dung gói ----------

/* Dòng lịch sử này thuộc về dự án nào. Lịch chuyển từ dự án này sang dự án khác thì không thuộc riêng ai, để lại. */
create function private.log_project(l private.log) returns text
language sql immutable set search_path = '' as $$
  select case when l.tbl = 'projects' then l.id
    when l.tbl in ('assignments', 'trips') and coalesce(l.before ->> 'project', l.after ->> 'project') = coalesce(l.after ->> 'project', l.before ->> 'project')
      then nullif(coalesce(l.after ->> 'project', l.before ->> 'project'), '') end
$$;

/* Chữ y hệt nhau mỗi lần gọi nếu dữ liệu không đổi, để so bằng mã băm. Ứng dụng giữ nguyên chữ này, không đọc ra ghi lại. */
create function private.archive_text(p text, upto bigint) returns text
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('format', 1,
    'project', (select to_jsonb(x) from public.projects x where x.id = p),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.assignments x where x.project = p),
    'trips', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.trips x where x.project = p),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('seq', l.seq, 'at', extract(epoch from l.at), 'who', l.who, 'tbl', l.tbl, 'id', l.id, 'before', l.before, 'after', l.after) order by l.seq), '[]')
      from private.log l where l.seq <= upto and private.log_project(l) = p))::text
$$;
create function private.sha(v text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(v, 'UTF8')), 'hex') $$;

-- ---------- Hàm ứng dụng gọi, đều chỉ dành cho quản trị ----------

/* Dự án nào đang lưu trữ, và lịch sử của từng dự án còn ở đây nặng bao nhiêu, sửa lần cuối khi nào.
   `live` là phần thật sự có dữ liệu của cả sổ lịch sử, để biết bao nhiêu chỗ đang trống chờ dọn. */
create function public.archives() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_admin();
  return jsonb_build_object('live', (select coalesce(sum(pg_catalog.pg_column_size(l.*)), 0)::bigint from private.log l),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'project', a.project, 'state', a.state, 'path', a.path, 'size', a.size, 'sha', a.sha, 'rows', a.rows, 'at', a.at,
      'here', exists (select from private.hub h where h.device = a.device)) order by a.at desc), '[]') from private.archives a),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('project', g.p, 'bytes', g.size, 'last', g.last) order by g.last), '[]') from (
      select private.log_project(l) as p, sum(pg_catalog.pg_column_size(l.*))::bigint as size, max(l.at) as last from private.log l group by 1) g where g.p is not null));
end $$;

/* Khoá dự án lại và trả về nội dung gói. Gọi lại được khi lần trước dở dang. */
create function public.archive_start(device text, project text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a private.archives; body text;
begin
  perform private.need_hub(archive_start.device);
  perform private.lock_writes();
  if not exists (select from public.projects p where p.id = archive_start.project) then raise exception 'Dự án không còn.' using errcode = '22023'; end if;
  if exists (select from private.files f where f.project = archive_start.project and not f.ready) then raise exception 'Dự án còn hồ sơ chưa gửi xong.' using errcode = '22023'; end if;
  -- Thông báo của nhân viên đọc lịch sử 30 ngày gần nhất.
  if exists (select from private.log l where l.at > now() - interval '30 days' and private.log_project(l) = archive_start.project) then
    raise exception 'Dự án vừa được sửa trong 30 ngày qua.' using errcode = '22023';
  end if;
  insert into private.archives (project, state, device, upto) values (archive_start.project, 'dang', archive_start.device, private.latest())
    on conflict on constraint archives_project_key do update set device = excluded.device, upto = excluded.upto, at = now() where archives.state = 'dang';
  if not found then raise exception 'Dự án này đã lưu trữ.' using errcode = '22023'; end if;
  select * into a from private.archives x where x.project = archive_start.project;
  body := private.archive_text(a.project, a.upto);
  return jsonb_build_object('id', a.id, 'text', body, 'sha', private.sha(body));
end $$;

/* Gói đã nằm trên đĩa và đọc lại đúng mã băm này. Database tự tính lại từ dữ liệu của mình rồi mới công nhận. */
create function public.archive_kept(device text, project text, path text, size bigint, sha text) returns void
language plpgsql security definer set search_path = '' as $$
declare a private.archives; body text;
begin
  perform private.need_hub(archive_kept.device);
  select * into a from private.archives x where x.project = archive_kept.project for update;
  if a.id is null then raise exception 'Dự án này chưa lưu trữ.' using errcode = '22023'; end if;
  if a.state <> 'dang' then
    if a.sha = archive_kept.sha and a.path = archive_kept.path then return; end if;
    raise exception 'Dự án này đã lưu trữ.' using errcode = '22023';
  end if;
  if length(archive_kept.path) not between 1 and 4000 or archive_kept.size <= 0 then raise exception 'Đường dẫn không hợp lệ.' using errcode = '22023'; end if;
  body := private.archive_text(a.project, a.upto);
  if private.sha(body) is distinct from archive_kept.sha then raise exception 'Gói lưu trữ không khớp với dữ liệu. Hãy thử lại.' using errcode = '22023'; end if;
  update private.archives x set state = 'giu', path = archive_kept.path, size = archive_kept.size, sha = archive_kept.sha,
    rows = jsonb_array_length(body::jsonb -> 'history'), at = now() where x.id = a.id;
end $$;

/* Bỏ phần lịch sử đã nằm trong gói. Ứng dụng chỉ gọi khi gói đã có thêm một bản sao ở nơi khác. Trả về số dòng đã bỏ. */
create function public.archive_trim(device text, project text, sha text) returns int
language plpgsql security definer set search_path = '' as $$
declare a private.archives; top bigint; gone int; high bigint;
begin
  perform private.need_hub(archive_trim.device);
  perform private.lock_writes();
  select * into a from private.archives x where x.project = archive_trim.project for update;
  if a.state = 'xong' and a.sha = archive_trim.sha then return 0; end if;
  if a.id is null or a.state <> 'giu' or a.sha <> archive_trim.sha then raise exception 'Gói lưu trữ chưa sẵn sàng.' using errcode = '22023'; end if;
  if private.sha(private.archive_text(a.project, a.upto)) <> a.sha then raise exception 'Gói lưu trữ không khớp với dữ liệu. Hãy mở lại dự án rồi lưu trữ lại.' using errcode = '22023'; end if;
  -- Dòng mới nhất của cả sổ là phiên bản dữ liệu hiện tại, luôn phải còn.
  top := private.latest();
  with d as (delete from private.log l where l.seq <= a.upto and l.seq < top and private.log_project(l) = a.project returning l.seq)
    select count(*), max(d.seq) into gone, high from d;
  if high is not null then
    insert into private.trimmed (seq) values (high) on conflict (one) do update set seq = greatest(trimmed.seq, excluded.seq);
  end if;
  update private.archives x set state = 'xong' where x.id = a.id;
  return gone;
end $$;

/* Mở lại dự án: đưa lịch sử trong gói về rồi mới cho sửa. Gói phải đúng mã băm đã ghi.
   `body` null là bỏ lịch sử cũ, chỉ dùng khi mất cả gói lẫn bản sao. Bản thân dự án chưa bao giờ rời khỏi đây nên không mất gì khác. */
create function public.archive_open(project text, body text) returns void
language plpgsql security definer set search_path = '' as $$
declare a private.archives;
begin
  perform private.only_admin();
  perform private.lock_writes();
  select * into a from private.archives x where x.project = archive_open.project for update;
  if a.id is null then return; end if;
  if a.state = 'xong' and body is not null then
    if private.sha(body) <> a.sha then raise exception 'Gói lưu trữ không đúng hoặc đã bị hỏng.' using errcode = '22023'; end if;
    insert into private.log (seq, at, who, tbl, id, before, after) overriding system value
      select (r ->> 'seq')::bigint, to_timestamp((r ->> 'at')::numeric), (r ->> 'who')::uuid, r ->> 'tbl', r ->> 'id', nullif(r -> 'before', 'null'), nullif(r -> 'after', 'null')
      from jsonb_array_elements(body::jsonb -> 'history') r
      -- Công ty dựng lại từ bản sao lưu đánh số lịch sử từ đầu, số cũ có thể lớn hơn hoặc trùng: chỉ nhận số còn trống và đã qua.
      where (r ->> 'seq')::bigint < private.latest()
      on conflict (seq) do nothing;
  end if;
  delete from private.archives x where x.id = a.id;
end $$;

/* Ghi nhận lại một gói sau khi khôi phục từ bản sao lưu: đổi máy, hoặc dựng lại công ty. */
create function public.restore_archive(device text, archive uuid, project text, path text, size bigint, sha text, rows int, at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_hub(restore_archive.device);
  if length(restore_archive.path) not between 1 and 4000 or restore_archive.sha !~ '^[0-9a-f]{64}$' then raise exception 'Gói lưu trữ không hợp lệ.' using errcode = '22023'; end if;
  update private.archives x set device = restore_archive.device, path = restore_archive.path where x.project = restore_archive.project and x.sha = restore_archive.sha;
  -- Dự án đã mở lại, hoặc đã có gói mới hơn, thì gói cũ chỉ còn là file.
  if not found and exists (select from public.projects p where p.id = restore_archive.project) and not exists (select from private.archives x where x.project = restore_archive.project)
    and not exists (select from private.log l where private.log_project(l) = restore_archive.project and l.at <= restore_archive.at) then
    insert into private.archives (id, project, state, device, path, size, sha, rows, at)
      values (restore_archive.archive, restore_archive.project, 'xong', restore_archive.device, restore_archive.path, restore_archive.size, restore_archive.sha, restore_archive.rows, restore_archive.at);
  end if;
end $$;

-- ---------- Đồng bộ ----------

create or replace function public.pull(since bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v bigint := private.latest();
  t text; list jsonb; out jsonb := '{}';
  whole boolean := since is null or since > v or v - since > 2000 or since < private.trimmed_to() or not private.manages();
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings'] loop
    if whole then
      execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t) into list;
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x where x.id in (select c.id from private.changed($1) c where c.tbl = $2)', t)
        into list using since, t;
    end if;
    if t = 'trips' then list := list || private.hidden_trips(); end if;
    out := out || jsonb_build_object(t, list);
  end loop;
  return jsonb_build_object('seq', v, 'whole', whole, 'rows', out, 'touched', case when whole then '[]' else
    (select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') from private.changed(since) c) end);
end $$;
create function private.trimmed_to() returns bigint
language sql stable security definer set search_path = '' as $$ select coalesce(max(t.seq), 0) from private.trimmed t $$;

revoke all on function private.keep_archived(), private.log_project(private.log), private.archive_text(text, bigint), private.sha(text), private.trimmed_to() from public, anon, authenticated;
grant execute on function private.trimmed_to() to authenticated;
revoke all on function public.archives(), public.archive_start(text, text), public.archive_kept(text, text, text, bigint, text), public.archive_trim(text, text, text), public.archive_open(text, text),
  public.restore_archive(text, uuid, text, text, bigint, text, int, timestamptz) from public, anon;
grant execute on function public.archives(), public.archive_start(text, text), public.archive_kept(text, text, text, bigint, text), public.archive_trim(text, text, text), public.archive_open(text, text),
  public.restore_archive(text, uuid, text, text, bigint, text, int, timestamptz) to authenticated;

-- Xoá dòng thì Postgres chỉ để trống chỗ, dung lượng không giảm. Mỗi tuần dọn một lần lúc 2 giờ 30 sáng Chủ nhật giờ Việt Nam, mất vài giây.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('qlda-don-lich-su', '30 19 * * 6', 'vacuum full private.log');
  end if;
end $$;
