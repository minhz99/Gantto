-- Danh sách hồ sơ: hỏi quyền một lần cho cả lượt gọi. Trước đây private.role() và private.manages() được tính lại cho từng hồ sơ,
-- 2.000 hồ sơ mất hơn một giây, trong khi mọi máy hỏi lại danh sách này đều đặn. Kết quả trả về không đổi.
create or replace function public.files() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare boss boolean; admin boolean; me uuid := (select auth.uid());
begin
  perform private.need_account();
  boss := private.manages(); admin := private.role() = 'admin';
  return jsonb_build_object(
    'hub', (select jsonb_build_object('name', h.name, 'on', h.seen > now() - interval '3 minutes', 'device', case when admin then h.device else '' end) from private.hub h),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'project', f.project, 'kind', f.kind, 'name', f.name, 'size', f.size, 'ready', f.ready,
        'who', f.who, 'mine', f.sender is not distinct from me, 'at', f.at, 'path', case when admin then f.path else '' end) order by f.at desc), '[]')
      from private.files f
      where (boss or f.project in (select private.my_projects())) and (f.ready or boss or f.sender = me)));
end $$;
