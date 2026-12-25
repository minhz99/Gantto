-- Máy chưa cập nhật không biết các cột thêm sau này nên gửi lên dòng thiếu cột. Điền giá trị trống thay vì báo lỗi.
create function private.fill_new_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}'); else new.fields := coalesce(new.fields, '[]'); end if;
  return new;
end $$;
revoke all on function private.fill_new_columns() from public, anon, authenticated;
create trigger fill_new_columns before insert on public.projects for each row execute function private.fill_new_columns();
create trigger fill_new_columns before insert on public.settings for each row execute function private.fill_new_columns();
