-- Ai sửa một dự án thì mọi máy đang mở đều hỏi lại thông báo. Trước đây mỗi lượt hỏi mở mọi dòng lịch sử trong 30 ngày của cả công ty rồi mới lọc.
-- Nay tìm dự án của người hỏi trước, chỉ mở lịch sử của những dự án đó. Câu trả lời giữ nguyên.
create or replace function public.notices() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person(); mine text[] := '{}';
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  -- Tài khoản không gắn với ai thì không có dự án nào của mình.
  if me is not null then mine := array(select p.id from public.projects p
    where p.tech = me or p.sales = me or p.helpers ? me or p.units @> jsonb_build_array(jsonb_build_object('people', jsonb_build_array(me)))); end if;
  return jsonb_build_object(
    'seen', coalesce((select s.seq from private.seen s where s.id = (select auth.uid())), 0),
    'list', case when mine = '{}' then '[]' else (select coalesce(jsonb_agg(to_jsonb(n) order by n.seq desc), '[]') from (
      select x.seq, x.at, coalesce(a.name, '') as who, x.id as project, x.added,
        case when not x.added then private.dates_of(x.before) end as before, case when not x.added then private.dates_of(x.after) end as after
      from (
        select l.*, not (private.leads(l.before ->> 'tech', l.before ->> 'sales', l.before -> 'units', me) or coalesce(l.before -> 'helpers' ? me, false)) as added
        -- offset 0: lọc theo dự án xong mới mở nội dung từng dòng.
        from (select * from private.log k where k.tbl = 'projects' and k.at > now() - interval '30 days' and k.id = any (mine) offset 0) l
        where l.who is distinct from (select auth.uid()) and l.after is not null
          and (private.leads(l.after ->> 'tech', l.after ->> 'sales', l.after -> 'units', me) or coalesce(l.after -> 'helpers' ? me, false))
      ) x left join public.accounts a on a.id = x.who
      where x.added or private.dates_of(x.before) is distinct from private.dates_of(x.after)
      order by x.seq desc limit 300) n) end);
end $$;
