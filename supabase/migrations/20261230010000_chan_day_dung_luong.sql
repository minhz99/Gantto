-- Không để database đầy vì một dòng quá lớn hay sổ chạy nền dồn lại, và không tải lại những gì máy khách đang có.

/* Mọi thay đổi ghi hai bản của cả dòng vào lịch sử rồi vào từng bản sao lưu, nên một ghi chú vài MB làm đầy database rất nhanh.
   Dòng đã quá lớn từ trước vẫn sửa được, miễn là không lớn thêm. */
create or replace function private.track() returns trigger
language plpgsql security definer set search_path = '' as $$
declare was jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; made jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  most int := case tg_table_name when 'settings' then 1000000 when 'projects' then 200000 when 'trips' then 50000 when 'groups' then 50000 else 5000 end;
begin
  if made is not null and octet_length(made::text) > greatest(most, coalesce(octet_length(was::text), 0)) then
    raise exception 'Nội dung quá dài nên chưa lưu được. Hãy rút ngắn lại, phần dài thì để trong file hồ sơ.' using errcode = '22023';
  end if;
  perform private.lock_writes();
  insert into private.log (who, tbl, id, before, after) values ((select auth.uid()), tg_table_name, coalesce(new.id, old.id), was, made);
  return null;
end $$;

/* Nhân viên chỉ tự chấm trong khoảng hợp lý. Mỗi buổi một dòng nên có giới hạn ngày là có giới hạn số dòng. */
create or replace function private.staff_duties() returns trigger
language plpgsql security definer set search_path = '' as $$
declare open date;
begin
  if private.role() is distinct from 'nhanvien' then return coalesce(new, old); end if;
  if not private.staff_may('cong') then
    raise exception 'Công do người quản lý dự án chấm.' using errcode = '42501';
  end if;
  if tg_op <> 'DELETE' and new.date not between (private.vn_today() - 3650)::text and (private.vn_today() + 400)::text then
    raise exception 'Chỉ chấm công trước được tối đa một năm. Xem lại ngày.' using errcode = '42501';
  end if;
  open := private.duty_open();
  if open is not null and ((tg_op <> 'INSERT' and old.date::date < open) or (tg_op <> 'DELETE' and new.date::date < open)) then
    raise exception 'Công ngày này đã khoá. Báo người quản lý dự án sửa.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

/* pg_cron ghi một dòng cho mỗi lần chạy và không bao giờ tự xoá, riêng thông báo đẩy đã 96 dòng mỗi ngày. Dọn hỏng thì thôi, đêm sau dọn tiếp. */
create function private.tidy() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.calls c where c.at < now() - interval '1 day';
  delete from private.pairings p where p.at < now() - interval '1 day';
  if to_regclass('cron.job_run_details') is not null then
    execute 'delete from cron.job_run_details d where coalesce(d.end_time, d.start_time) < now() - interval ''7 days''';
  end if;
exception when others then raise warning 'Không dọn được sổ chạy nền: %', sqlerrm;
end $$;
create or replace function private.nightly() returns void
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform private.snapshot('auto');
    perform private.beat('sao-luu');
  exception when others then
    perform private.beat('sao-luu', sqlerrm);
    raise warning 'Sao lưu đêm hỏng: %', sqlerrm;
  end;
  perform private.tidy();
end $$;

/* Giờ Việt Nam. */
create function private.vn_now() returns timestamp
language sql stable set search_path = '' as $$ select pg_catalog.timezone('UTC', now()) + interval '7 hours' $$;

/* Chỉ trả về những điện thoại có thể nhận tin ngay lượt này. Không có ai thì khỏi đọc dữ liệu, nên phần lớn 96 lượt mỗi ngày gần như không tải gì.
   Điều kiện phải rộng hơn hoặc bằng plan() trong src/push/plan.ts: ở đây chỉ loại lượt chắc chắn không gửi, gửi gì vẫn do plan() quyết định. */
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

/* Hỏi lại một danh sách. `known` là dấu của bản máy khách đang có: trùng thì chỉ trả dấu, không gửi lại cả danh sách.
   Chạy bằng quyền của người gọi, từng hàm bên trong tự kiểm quyền như khi gọi thẳng. */
create function public.fresh(what text, known text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare list jsonb; mark text;
begin
  case what when 'files' then list := public.files(); when 'notices' then list := public.notices(); when 'surveys' then list := public.surveys();
    else raise exception 'Yêu cầu không hợp lệ.' using errcode = '22023'; end case;
  mark := md5(list::text);
  return case when mark = known then jsonb_build_object('mark', mark) else jsonb_build_object('mark', mark, 'list', list) end;
end $$;

revoke all on function private.tidy(), private.vn_now() from public, anon, authenticated;
revoke all on function public.fresh(text, text) from public, anon;
grant execute on function public.fresh(text, text) to authenticated;
