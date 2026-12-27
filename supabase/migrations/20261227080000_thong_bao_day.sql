-- Thông báo đẩy tới điện thoại đã nối bằng mã QR. Hàm push trên Supabase chạy mỗi 15 phút (pg_cron, cài lúc Gantto Admin bật thông báo, xem src/install.ts).
-- Chỉ thêm bảng và hàm, không đụng tới dòng nào đang có.

/* Khoá công khai VAPID của công ty, trình duyệt cần để đăng ký. Khoá riêng là biến bí mật GANTTO_PUSH_KEY của hàm push, không nằm trong database. */
create table private.push_key (
  one boolean primary key default true check (one),
  public text not null check (public ~ '^[A-Za-z0-9_-]{87}$'),
  at timestamptz not null default now()
);
/* Mỗi điện thoại một đăng ký. Gỡ điện thoại, hoặc phiên của điện thoại bị đóng, là mất đăng ký. Các cột cuối ghi đã báo tới đâu để không báo lại. */
create table private.push_subs (
  id uuid primary key default gen_random_uuid(),
  phone uuid not null unique references private.phones on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://[a-z0-9.-]+/' and length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  morning smallint not null default 7 check (morning between 5 and 10),
  remind boolean not null default false,
  seq bigint not null default 0,
  day date, count smallint not null default 0 check (count between 0 and 50),
  morning_on date, evening_on date, remind_on date, last_at timestamptz, tried_at timestamptz,
  at timestamptz not null default now()
);
alter table private.push_key enable row level security;
alter table private.push_subs enable row level security;
revoke all on private.push_key, private.push_subs from public, anon, authenticated;
create trigger no_phone before insert or update or delete on private.push_key for each statement execute function private.no_phone();

/* Điện thoại đang gọi, chỉ khi phiên này đúng là phiên đã nối bằng mã QR và tài khoản gắn với một người trong Nhân sự. */
create function private.my_phone() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from private.phones p
  where private.on_phone() and private.person() is not null and p.account = (select auth.uid()) and p.session::text = (select auth.jwt()) ->> 'session_id'
$$;
create function private.need_phone() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare mine uuid := private.my_phone();
begin
  if mine is null then raise exception 'Chỉ điện thoại đã nối bằng mã QR, của tài khoản gắn với một người trong Nhân sự, mới nhận được thông báo.' using errcode = '42501'; end if;
  return mine;
end $$;

-- ---------- Trên điện thoại ----------

/* Rỗng là quản trị chưa bật thông báo đẩy. */
create function public.push_key() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return coalesce((select k.public from private.push_key k), '');
end $$;
/* Bật, hoặc đổi giờ báo. Thay đổi cũ không được báo lại. */
create function public.push_join(endpoint text, p256dh text, auth text, morning int, remind boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare mine uuid := private.need_phone();
begin
  if not exists (select from private.push_key) then raise exception 'Người quản trị chưa bật thông báo đẩy.' using errcode = '55000'; end if;
  delete from private.push_subs s where s.endpoint = push_join.endpoint and s.phone <> mine;
  insert into private.push_subs (phone, endpoint, p256dh, auth, morning, remind, seq)
    values (mine, push_join.endpoint, push_join.p256dh, push_join.auth, push_join.morning, push_join.remind, private.latest())
    on conflict (phone) do update set endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, morning = excluded.morning, remind = excluded.remind;
end $$;
create function public.push_leave() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_subs s where s.phone = private.need_phone();
end $$;
/* Đăng ký của điện thoại này, null là chưa bật. */
create function public.push_mine() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select jsonb_build_object('endpoint', s.endpoint, 'morning', s.morning, 'remind', s.remind) from private.push_subs s where s.phone = private.need_phone());
end $$;
/* Gửi thử về chính điện thoại này: hàm push gọi bằng phiên của điện thoại, nên chỉ lấy được đăng ký của chính nó. 20 giây một lần. */
create function public.push_test() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare mine uuid := private.need_phone(); t jsonb;
begin
  update private.push_subs s set tried_at = now() where s.phone = mine and (s.tried_at is null or s.tried_at < now() - interval '20 seconds')
    returning jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth) into t;
  if t is null then raise exception 'Chưa bật thông báo, hoặc vừa gửi thử. Đợi một lát rồi thử lại.' using errcode = '55000'; end if;
  return t;
end $$;

-- ---------- Hàm push trên Supabase, gọi bằng khoá bí mật ----------

/* Người khác vừa đổi gì ở dự án người này phụ trách hoặc hỗ trợ, sau `since`. Cùng điều kiện với public.notices(). */
create function private.push_notices(account uuid, me text, since bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(n) order by n.seq), '[]') from (
    select x.seq, x.at, coalesce(a.name, '') as who, x.id as project, x.added,
      case when not x.added then private.dates_of(x.before) end as before, case when not x.added then private.dates_of(x.after) end as after
    from (
      select l.*, not coalesce(me in (l.before ->> 'tech', l.before ->> 'sales') or l.before -> 'helpers' ? me, false) as added
      from private.log l join public.projects p on p.id = l.id
      where l.tbl = 'projects' and l.seq > since and l.at > now() - interval '3 days' and l.who is distinct from account and l.after is not null
        and (me in (p.tech, p.sales) or p.helpers ? me)
        and (me in (l.after ->> 'tech', l.after ->> 'sales') or coalesce(l.after -> 'helpers' ? me, false))
    ) x left join public.accounts a on a.id = x.who
    where x.added or private.dates_of(x.before) is distinct from private.dates_of(x.after)
    order by x.seq desc limit 50) n
$$;
/* Chuyến công tác người này vừa được thêm vào, sau `since`. */
create function private.push_trips(account uuid, me text, since bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('seq', l.seq, 'id', l.id) order by l.seq), '[]') from private.log l
  where l.tbl = 'trips' and l.seq > since and l.at > now() - interval '3 days' and l.who is distinct from account
    and l.after -> 'people' @> jsonb_build_array(jsonb_build_object('person', me))
    and not coalesce(l.before -> 'people' @> jsonb_build_array(jsonb_build_object('person', me)), false)
$$;
/* Mọi thứ hàm push cần cho một lượt: đăng ký còn dùng được, thay đổi của từng người, và dữ liệu để tính mốc sắp đến hạn. */
create function public.push_work() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_subs s where not exists (select from private.phones p join auth.sessions x on x.id = p.session where p.id = s.phone);
  return jsonb_build_object('key', coalesce((select k.public from private.push_key k), ''), 'site', coalesce((select x.url from private.site x), ''), 'seq', private.latest(),
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'morning', s.morning, 'remind', s.remind,
        'seq', s.seq, 'day', s.day, 'count', s.count, 'morning_on', s.morning_on, 'evening_on', s.evening_on, 'remind_on', s.remind_on, 'last_at', s.last_at, 'person', a.person,
        'notices', private.push_notices(a.id, a.person, s.seq), 'trips', private.push_trips(a.id, a.person, s.seq))), '[]')
      from private.push_subs s join private.phones p on p.id = s.phone join public.accounts a on a.id = p.account
      where a.active and not a.must_change and a.role in ('nhanvien', 'dieuphoi') and a.person <> ''),
    'db', jsonb_build_object('version', 2,
      'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
      'projects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.projects x),
      'assignments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.assignments x where x.date >= (private.vn_today() - 60)::text),
      'duties', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.duties x where x.date = private.vn_today()::text),
      'trips', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.trips x),
      'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
      'groups', '[]'::jsonb, 'customers', '[]'::jsonb));
end $$;
/* Ghi lại đã báo tới đâu. `gone` là trình duyệt đã huỷ đăng ký. */
create function public.push_done(results jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  for r in select value from jsonb_array_elements(results) loop
    if (r ->> 'gone')::boolean then delete from private.push_subs s where s.id = (r ->> 'id')::uuid; continue; end if;
    update private.push_subs s set seq = greatest(s.seq, (r ->> 'seq')::bigint), day = (r ->> 'day')::date, count = (r ->> 'count')::smallint,
      morning_on = (r ->> 'morning_on')::date, evening_on = (r ->> 'evening_on')::date, remind_on = (r ->> 'remind_on')::date, last_at = (r ->> 'last_at')::timestamptz
      where s.id = (r ->> 'id')::uuid;
  end loop;
end $$;

revoke all on function private.my_phone(), private.need_phone(), private.push_notices(uuid, text, bigint), private.push_trips(uuid, text, bigint) from public, anon, authenticated;
revoke all on function public.push_key(), public.push_join(text, text, text, int, boolean), public.push_leave(), public.push_mine(), public.push_test() from public, anon;
grant execute on function public.push_key(), public.push_join(text, text, text, int, boolean), public.push_leave(), public.push_mine(), public.push_test() to authenticated;
revoke all on function public.push_work(), public.push_done(jsonb) from public, anon, authenticated;
grant execute on function public.push_work(), public.push_done(jsonb) to service_role;
