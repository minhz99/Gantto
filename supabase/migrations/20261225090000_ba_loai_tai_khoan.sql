-- Nhân viên tự chọn người hỗ trợ cho dự án mình phụ trách, nhưng không đổi được tên dự án.
-- Xoá dự án vẫn chỉ dành cho quản trị và người quản lý dự án (policy có từ file đầu tiên).

create or replace function private.keep_leads() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() = 'nhanvien' and (new.id, new.company, new.tech, new.sales, new.shared, new.viewers)
    is distinct from (old.id, old.company, old.tech, old.sales, old.shared, old.viewers) then
    raise exception 'Chỉ người quản lý dự án mới đổi được tên, người phụ trách và quyền xem.' using errcode = '42501';
  end if;
  return new;
end $$;
