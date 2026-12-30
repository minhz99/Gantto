/* Thông báo đẩy: hôm nay đã nhận đủ số tin thì thôi xét tới mai. Trước đây người đó còn thay đổi chưa báo thì cứ 15 phút lại đọc cả dữ liệu mà không gửi gì.
   Chỉ thêm điều kiện s.count, phần còn lại như cũ. */
create or replace function public.push_work() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare head jsonb; t timestamp := private.vn_now(); d date := t::date; h numeric := extract(hour from t) + extract(minute from t) / 60;
begin
  delete from private.push_subs s where not exists (select from private.phones p join auth.sessions x on x.id = p.session where p.id = s.phone);
  select jsonb_build_object('key', coalesce((select k.public from private.push_key k), ''), 'site', coalesce((select x.url from private.site x), ''), 'seq', private.latest(),
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'morning', s.morning, 'remind', s.remind,
        'seq', s.seq, 'day', s.day, 'count', s.count, 'morning_on', s.morning_on, 'evening_on', s.evening_on, 'remind_on', s.remind_on, 'last_at', s.last_at, 'person', a.person,
        'notices', w.notices, 'trips', w.trips)), '[]')
      from private.push_subs s join private.phones p on p.id = s.phone join public.accounts a on a.id = p.account
      cross join lateral (select private.push_notices(a.id, a.person, s.seq) as notices, private.push_trips(a.id, a.person, s.seq) as trips) w
      where a.active and not a.must_change and a.role in ('nhanvien', 'dieuphoi') and a.person <> ''
        and (s.day is distinct from d or s.count < 3) -- MAX_A_DAY trong src/push/plan.ts: hôm nay đã nhận đủ thì chắc chắn không gửi nữa
        and ((h >= s.morning and h < 12 and s.morning_on is distinct from d)
          or (h >= 18 and h < 21.5 and s.evening_on is distinct from d)
          or (s.remind and h >= 17.5 and h < 21.5 and s.remind_on is distinct from d)
          or (h >= 7 and h < 21 and (w.notices <> '[]' or w.trips <> '[]') and (s.last_at is null or s.last_at <= now() - interval '3 hours'))))) into head;
  if head -> 'subs' = '[]' then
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
