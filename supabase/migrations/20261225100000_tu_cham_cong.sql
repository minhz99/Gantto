-- Nhân viên tự chấm công của chính mình. Công của người khác vẫn do người quản lý dự án chấm.
create policy "thêm của mình" on public.duties for insert to authenticated
  with check ((select private.role()) = 'nhanvien' and person = (select private.person()));
create policy "sửa của mình" on public.duties for update to authenticated
  using ((select private.role()) = 'nhanvien' and person = (select private.person()))
  with check ((select private.role()) = 'nhanvien' and person = (select private.person()));
create policy "xoá của mình" on public.duties for delete to authenticated
  using ((select private.role()) = 'nhanvien' and person = (select private.person()));
