-- Ngày khảo sát của mọi dự án, để ai mở trang Điều phối cũng thấy. Chỉ có tên dự án, người đi và ngày,
-- không có khách hàng, ghi chú hay mốc khác. Bảng projects vẫn theo đúng quyền xem của từng dự án.
create function public.surveys() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'tech', p.tech, 'helpers', p.helpers, 'milestones', s.list) order by p.id), '[]')
    from public.projects p
    cross join lateral (
      select jsonb_agg(jsonb_build_object('key', 'khaosat', 'from', coalesce(m ->> 'from', ''), 'plan', m ->> 'plan', 'done', m ->> 'done') order by m ->> 'plan', m ->> 'done') as list
      from jsonb_array_elements(p.milestones) m
      where split_part(m ->> 'key', '@', 1) = 'khaosat' and (m ->> 'done' <> '' or (m ->> 'plan' <> '' and p.status <> 'tamdung'))
    ) s
    where s.list is not null);
end $$;
revoke all on function public.surveys() from public, anon;
grant execute on function public.surveys() to authenticated;
