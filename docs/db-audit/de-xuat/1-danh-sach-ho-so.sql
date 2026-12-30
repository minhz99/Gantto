-- ĐỀ XUẤT 1, chờ duyệt. Không nằm trong supabase/migrations nên không máy nào tự chạy.
-- Danh sách hồ sơ: tính quyền một lần cho cả lượt gọi, thay vì tính lại cho từng file. Kết quả trả về giữ nguyên.
-- Dòng dữ liệu bị đụng tới: 0. Khoá: không khoá bảng nào, chỉ thay thân hàm. Sao lưu: public.upgrade() tự chụp một bản trước khi chạy.
-- Quay lại: thêm một file SQL mới chứa thân hàm cũ, xem public.files() trong 20261227110000_bo_phan_phu_trach.sql.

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
