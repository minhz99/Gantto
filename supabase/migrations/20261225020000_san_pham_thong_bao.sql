-- Nhiều sản phẩm bàn giao trong một dự án, giai đoạn "Thẩm định, nghiệm thu", và thông báo trong ứng dụng.
-- Chỉ thêm, không xoá cột hay dữ liệu nào. Chạy sau file 20261225010000 và trước khi cài bản ứng dụng 0.4.0.

-- ---------- Sản phẩm bàn giao ----------

create or replace function private.products_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(p) = 'object'
        and jsonb_typeof(p -> 'id') is not distinct from 'string' and p ->> 'id' <> '' and jsonb_typeof(p -> 'name') is not distinct from 'string'
        and coalesce(p ->> 'deadline' ~ '^(\d{4}-\d{2}-\d{2})?$', false)
        and jsonb_typeof(p -> 'copies') is not distinct from 'number' and coalesce(p ->> 'copies' ~ '^\d{1,6}$', false))
        and count(distinct p ->> 'id') = count(*)
      from jsonb_array_elements(v) p), true) end
$$;
-- Các hàm kiểm tra khác trong private cũng để người đăng nhập gọi được, vì ràng buộc của bảng chạy bằng quyền người ghi.
revoke all on function private.products_ok(jsonb) from public, anon;
grant execute on function private.products_ok(jsonb) to authenticated, service_role;

alter table public.projects add column products jsonb not null default '[]' check (private.products_ok(products));
alter table public.projects drop constraint projects_status_check;
alter table public.projects add constraint projects_status_check check (status in ('auto', 'sap', 'lam', 'viet', 'duyet', 'tamdung', 'xong'));

/* Dữ liệu cho trang chỉ xem: đủ để vẽ tiến độ và lịch, không có khách hàng liên hệ, địa chỉ, ghi chú, số hợp đồng. */
create or replace function public.board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare everything boolean := private.manages();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object('seq', private.latest(),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'type', p.type, 'status', p.status, 'tech', p.tech,
        'sales', p.sales, 'signed', p.signed, 'deadline', p.deadline, 'milestones', p.milestones, 'products', p.products) order by p.id), '[]')
      from public.projects p where everything or p.id in (select private.my_projects())),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from public.assignments a
      where everything or a.person = private.person() or a.project in (select private.my_projects())));
end $$;

-- ---------- Thông báo ----------

create index log_projects on private.log (at) where tbl = 'projects';

create table private.seen (
  id uuid primary key references auth.users (id) on delete cascade,
  seq bigint not null
);
alter table private.seen enable row level security;
revoke all on private.seen from public, anon, authenticated;

/* Những gì người khác đổi trong 30 ngày qua ở dự án mà người gọi ĐANG phụ trách hoặc hỗ trợ.
   Rút khỏi dự án thì không còn thấy thông báo cũ. Chỉ trả ngày và mốc, không trả thông tin khách hàng. */
create function public.notices() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'seen', coalesce((select s.seq from private.seen s where s.id = (select auth.uid())), 0),
    'list', (select coalesce(jsonb_agg(to_jsonb(n) order by n.seq desc), '[]') from (
      select x.seq, x.at, coalesce(a.name, '') as who, x.id as project, x.added,
        case when not x.added then private.dates_of(x.before) end as before, case when not x.added then private.dates_of(x.after) end as after
      from (
        select l.*, not coalesce(me in (l.before ->> 'tech', l.before ->> 'sales') or l.before -> 'helpers' ? me, false) as added
        from private.log l join public.projects p on p.id = l.id
        where l.tbl = 'projects' and l.at > now() - interval '30 days' and l.who is distinct from (select auth.uid()) and l.after is not null
          and (me in (p.tech, p.sales) or p.helpers ? me)
          and (me in (l.after ->> 'tech', l.after ->> 'sales') or coalesce(l.after -> 'helpers' ? me, false))
      ) x left join public.accounts a on a.id = x.who
      where x.added or private.dates_of(x.before) is distinct from private.dates_of(x.after)
      order by x.seq desc limit 300) n));
end $$;
create function private.dates_of(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('deadline', coalesce(p ->> 'deadline', ''), 'milestones', coalesce(p -> 'milestones', '[]'), 'products', coalesce(p -> 'products', '[]'))
$$;

create function public.seen(upto bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  insert into private.seen (id, seq) values ((select auth.uid()), least(upto, private.latest()))
    on conflict (id) do update set seq = greatest(seen.seq, excluded.seq);
end $$;

revoke all on function private.dates_of(jsonb) from public, anon, authenticated;
revoke all on function public.notices(), public.seen(bigint) from public, anon;
grant execute on function public.notices(), public.seen(bigint) to authenticated;
