-- Biết việc chạy nền (sao lưu đêm, thông báo đẩy) còn chạy hay đã hỏng, và lượt gửi thông báo không có ai nhận thì không đọc cả database.

/* `ok_at` là lần gần nhất chạy xong, `fail_at` là lần gần nhất hỏng, `since` là lúc bắt đầu theo dõi. */
create table private.beats (
  name text primary key check (name in ('sao-luu', 'thong-bao')),
  since timestamptz not null default now(),
  ok_at timestamptz, fail_at timestamptz,
  note text not null default ''
);
alter table private.beats enable row level security;
revoke all on private.beats from public, anon, authenticated;

/* `problem` rỗng là chạy xong. */
create function private.beat(job text, problem text default '') returns void
language sql security definer set search_path = '' as $$
  insert into private.beats as b (name, ok_at, fail_at, note)
    values (job, case when problem = '' then now() end, case when problem <> '' then now() end, left(problem, 300))
    on conflict (name) do update set ok_at = coalesce(excluded.ok_at, b.ok_at), fail_at = coalesce(excluded.fail_at, b.fail_at), note = excluded.note
$$;

/* Sao lưu đêm. Không có gì mới thì không chụp thêm nhưng vẫn ghi là đã chạy. */
create function private.nightly() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.snapshot('auto');
  perform private.beat('sao-luu');
exception when others then
  perform private.beat('sao-luu', sqlerrm);
  raise warning 'Sao lưu đêm hỏng: %', sqlerrm;
end $$;

/* Đăng ký, số thứ tự và thay đổi đọc trong cùng một câu lệnh. Dữ liệu đọc sau chỉ có thể mới hơn, phần chênh được báo ở lượt sau. */
create or replace function public.push_work() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare head jsonb; nobody boolean;
begin
  delete from private.push_subs s where not exists (select from private.phones p join auth.sessions x on x.id = p.session where p.id = s.phone);
  select jsonb_build_object('key', coalesce((select k.public from private.push_key k), ''), 'site', coalesce((select x.url from private.site x), ''), 'seq', private.latest(),
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'morning', s.morning, 'remind', s.remind,
        'seq', s.seq, 'day', s.day, 'count', s.count, 'morning_on', s.morning_on, 'evening_on', s.evening_on, 'remind_on', s.remind_on, 'last_at', s.last_at, 'person', a.person,
        'notices', private.push_notices(a.id, a.person, s.seq), 'trips', private.push_trips(a.id, a.person, s.seq))), '[]')
      from private.push_subs s join private.phones p on p.id = s.phone join public.accounts a on a.id = p.account
      where a.active and not a.must_change and a.role in ('nhanvien', 'dieuphoi') and a.person <> '')) into head;
  nobody := head -> 'subs' = '[]';
  if nobody then
    perform private.beat('thong-bao'); -- không có gì để gửi thì lượt này đã xong
    return head || '{"db": {"version": 2, "people": [], "projects": [], "assignments": [], "duties": [], "trips": [], "settings": [], "groups": [], "customers": []}}';
  end if;
  return head || jsonb_build_object('db', jsonb_build_object('version', 2,
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.projects x),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.assignments x where x.date >= (private.vn_today() - 60)::text),
    'duties', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.duties x where x.date = private.vn_today()::text),
    'trips', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.trips x),
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'groups', '[]'::jsonb, 'customers', '[]'::jsonb));
end $$;

create or replace function public.push_done(results jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  for r in select value from jsonb_array_elements(results) loop
    if (r ->> 'gone')::boolean then delete from private.push_subs s where s.id = (r ->> 'id')::uuid; continue; end if;
    update private.push_subs s set seq = greatest(s.seq, (r ->> 'seq')::bigint), day = (r ->> 'day')::date, count = (r ->> 'count')::smallint,
      morning_on = (r ->> 'morning_on')::date, evening_on = (r ->> 'evening_on')::date, remind_on = (r ->> 'remind_on')::date, last_at = (r ->> 'last_at')::timestamptz
      where s.id = (r ->> 'id')::uuid;
  end loop;
  perform private.beat('thong-bao');
end $$;

/* Tình trạng phần chạy nền, chỉ quản trị xem được. null là chưa bật. `late` tính bằng giờ của database, không theo đồng hồ của máy đang xem.
   `pull` là số byte của một lần tải toàn bộ, `waiting` là số dòng lịch sử đủ cũ để chuyển đi. */
create function public.health() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare backup jsonb; push jsonb; bytes bigint := 0; n bigint; t text;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới xem được tình trạng hệ thống.' using errcode = '42501'; end if;
  select jsonb_build_object('ok', b.ok_at, 'fail', b.fail_at, 'note', b.note, 'late', coalesce(b.ok_at, b.since) < now() - interval '48 hours') into backup
    from private.beats b where b.name = 'sao-luu';
  -- Vừa bật thông báo đẩy thì tính giờ từ lúc bật.
  select jsonb_build_object('ok', b.ok_at, 'fail', b.fail_at, 'note', b.note, 'late', greatest(b.ok_at, b.since, k.at) < now() - interval '1 hour') into push
    from private.push_key k join private.beats b on b.name = 'thong-bao';
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] loop
    execute format('select coalesce(sum(octet_length(to_jsonb(x)::text) + 1), 0) from public.%I x', t) into n;
    bytes := bytes + n;
  end loop;
  return jsonb_build_object('backup', backup, 'push', push, 'pull', bytes, 'size', pg_catalog.pg_database_size(pg_catalog.current_database()),
    'waiting', (select count(*) from private.log l where l.seq < private.history_cut()));
end $$;

revoke all on function private.beat(text, text), private.nightly() from public, anon, authenticated;
revoke all on function public.health() from public, anon;
grant execute on function public.health() to authenticated;

insert into private.beats (name) values ('thong-bao');
-- Cùng tên với lịch cũ nên thay lịch cũ. Nơi không có pg_cron thì không có sao lưu đêm, và cũng không theo dõi.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('qlda-sao-luu', '0 18 * * *', 'select private.nightly()');
    insert into private.beats (name) values ('sao-luu');
  end if;
end $$;
