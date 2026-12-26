-- Chuyển lịch sử thay đổi (private.log) sang máy lưu hồ sơ theo từng gói, rồi dọn phần đã chuyển.
-- File này chỉ thêm bảng, hàm, không xoá dòng nào. Lịch sử chỉ bị xoá khi máy lưu hồ sơ gọi history_trim(),
-- sau khi database tự đối chiếu gói đã ghi trên máy đó với dữ liệu đang có. Không bật thì lịch sử ở lại như cũ.

/* Sổ các gói đã chuyển. Mỗi gói là một đoạn liền nhau theo số thứ tự. */
create table private.packs (
  first bigint primary key, last bigint not null check (last >= first),
  since timestamptz not null, until timestamptz not null,
  rows int not null, sha text not null, size bigint not null, device text not null, path text not null,
  at timestamptz not null default now()
);
/* Số thứ tự lớn nhất đã bị xoá khỏi lịch sử. Máy nào còn dữ liệu cũ hơn mốc này thì phải tải lại toàn bộ. */
create table private.trimmed (one boolean primary key default true check (one), seq bigint not null);
alter table private.packs enable row level security;
alter table private.trimmed enable row level security;
revoke all on private.packs, private.trimmed from public, anon, authenticated;

/* Chỉ chuyển những dòng trước mốc này. Thông báo đọc 30 ngày gần nhất nên giữ lại 35 ngày.
   Dòng mới nhất của cả sổ là phiên bản dữ liệu hiện tại, luôn phải còn. */
create function private.history_cut() returns bigint
language sql stable security definer set search_path = '' as $$
  select least(private.latest(), (select min(l.seq) from private.log l where l.at > now() - interval '35 days'))
$$;
/* Chữ y hệt nhau mỗi lần gọi nếu dữ liệu không đổi, để so bằng mã băm. Ứng dụng giữ nguyên chữ này, không đọc ra ghi lại. */
create function private.history_text(upto bigint) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('seq', l.seq, 'at', extract(epoch from l.at), 'who', l.who, 'tbl', l.tbl, 'id', l.id, 'before', l.before, 'after', l.after) order by l.seq), '[]')::text
  from private.log l where l.seq <= upto
$$;
create function private.sha(v text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(v, 'UTF8')), 'hex') $$;

/* Lịch sử còn ở đây bao nhiêu, bao nhiêu đủ cũ để chuyển, đã chuyển được những gì. */
create function public.history_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare cut bigint := private.history_cut();
begin
  perform private.only_admin();
  return (select jsonb_build_object('live', coalesce(sum(pg_catalog.pg_column_size(l.*)), 0)::bigint,
      'ready', coalesce(sum(pg_catalog.pg_column_size(l.*)) filter (where l.seq < cut), 0)::bigint, 'waiting', count(*) filter (where l.seq < cut)) from private.log l)
    || (select jsonb_build_object('moved', coalesce(sum(p.rows), 0)::bigint, 'size', coalesce(sum(p.size), 0)::bigint, 'since', min(p.since), 'until', max(p.until), 'at', max(p.at)) from private.packs p);
end $$;

/* Đoạn lịch sử cũ nhất chưa chuyển, hoặc null. Khoảng 2 MB một lần để không lần gọi nào lâu. */
create function public.history_next(device text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cut bigint := private.history_cut(); top bigint; body text;
begin
  perform private.need_hub(history_next.device);
  select max(x.seq) into top from (
    select l.seq, row_number() over (order by l.seq) as n, sum(pg_catalog.pg_column_size(l.*)) over (order by l.seq) as size
    from (select * from private.log k where k.seq < cut order by k.seq limit 5000) l) x where x.n = 1 or x.size <= 2000000;
  if top is null then return null; end if;
  body := private.history_text(top);
  return (select jsonb_build_object('first', min(l.seq), 'last', top, 'since', min(l.at), 'until', max(l.at), 'rows', count(*)) from private.log l where l.seq <= top)
    || jsonb_build_object('text', body, 'sha', private.sha(body));
end $$;

/* Gói đã nằm trên máy lưu hồ sơ, đọc lại đúng, và có thêm một bản sao. Database tự tính lại mã băm từ dữ liệu của mình, khớp mới xoá.
   Gọi lại vì mất mạng giữa chừng thì không xoá thêm gì. */
create function public.history_trim(device text, last bigint, sha text, size bigint, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_hub(history_trim.device);
  perform private.lock_writes();
  if exists (select from private.packs p where p.last = history_trim.last and p.sha = history_trim.sha) then return; end if;
  if history_trim.last is null or history_trim.last >= private.history_cut() then raise exception 'Đoạn lịch sử này còn mới, chưa chuyển được.' using errcode = '22023'; end if;
  if length(history_trim.path) not between 1 and 4000 or history_trim.size <= 0 then raise exception 'Đường dẫn không hợp lệ.' using errcode = '22023'; end if;
  if not exists (select from private.log l where l.seq = history_trim.last) or private.sha(private.history_text(history_trim.last)) is distinct from history_trim.sha then
    raise exception 'Gói lịch sử không khớp với dữ liệu. Hãy thử lại.' using errcode = '22023';
  end if;
  insert into private.packs (first, last, since, until, rows, sha, size, device, path)
    select min(l.seq), max(l.seq), min(l.at), max(l.at), count(*), history_trim.sha, history_trim.size, history_trim.device, history_trim.path from private.log l where l.seq <= history_trim.last;
  delete from private.log l where l.seq <= history_trim.last;
  insert into private.trimmed (seq) values (history_trim.last) on conflict (one) do update set seq = greatest(trimmed.seq, excluded.seq);
end $$;

-- ---------- Đồng bộ ----------

create or replace function public.pull(since bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v bigint := private.latest(); boss boolean := private.manages();
  t text; list jsonb; ids text[]; touched jsonb := '[]'; out jsonb := '{}';
  whole boolean := since is null or since > v or v - since > 2000 or since < private.trimmed_to();
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  if not whole and not boss then whole := private.view_moved(since); end if;
  if not whole then
    if boss then select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed(since) c;
    else select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed_for_me(since) c; end if;
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings'] loop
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
end $$;
create function private.trimmed_to() returns bigint
language sql stable security definer set search_path = '' as $$ select coalesce(max(t.seq), 0) from private.trimmed t $$;

revoke all on function private.history_cut(), private.history_text(bigint), private.sha(text), private.trimmed_to() from public, anon, authenticated;
grant execute on function private.trimmed_to() to authenticated;
revoke all on function public.history_state(), public.history_next(text), public.history_trim(text, bigint, text, bigint, text) from public, anon;
grant execute on function public.history_state(), public.history_next(text), public.history_trim(text, bigint, text, bigint, text) to authenticated;

-- Xoá dòng thì Postgres chỉ để trống chỗ, dung lượng không giảm. Mỗi tuần dọn một lần lúc 2 giờ 30 sáng Chủ nhật giờ Việt Nam, mất vài giây.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('qlda-don-lich-su', '30 19 * * 6', 'vacuum full private.log');
  end if;
end $$;
