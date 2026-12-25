-- Kho chứa bản cài mới của ứng dụng .exe, cho nút "Cập nhật".
-- Ai có tài khoản đang hoạt động thì tải được, chỉ quản trị đăng được. Không đụng tới dữ liệu dự án.

insert into storage.buckets (id, name, public, file_size_limit) values ('ban-cai', 'ban-cai', false, 52428800) on conflict (id) do nothing;

create policy "tải bản cài" on storage.objects for select to authenticated
  using (bucket_id = 'ban-cai' and (select private.role()) is not null);
create policy "đăng bản cài" on storage.objects for insert to authenticated
  with check (bucket_id = 'ban-cai' and (select private.role()) = 'admin');
create policy "thay bản cài" on storage.objects for update to authenticated
  using (bucket_id = 'ban-cai' and (select private.role()) = 'admin') with check (bucket_id = 'ban-cai' and (select private.role()) = 'admin');
create policy "xoá bản cài" on storage.objects for delete to authenticated
  using (bucket_id = 'ban-cai' and (select private.role()) = 'admin');
