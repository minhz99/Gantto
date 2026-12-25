-- Nhân viên tự chấm công của chính mình. Công của người khác vẫn do người quản lý dự án chấm.
create policy "thêm của mình" on public.duties for insert to authenticated
  with check ((select private.role()) = 'nhanvien' and person = (select private.person()));
create policy "sửa của mình" on public.duties for update to authenticated
  using ((select private.role()) = 'nhanvien' and person = (select private.person()))
  with check ((select private.role()) = 'nhanvien' and person = (select private.person()));
create policy "xoá của mình" on public.duties for delete to authenticated
  using ((select private.role()) = 'nhanvien' and person = (select private.person()));

-- Ngày ký và thời hạn do người quản lý dự án đặt. Nhân viên vẫn thêm bớt được sản phẩm bàn giao.
create function private.due_dates(products jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(x ->> 'id', x ->> 'deadline'), '{}') from jsonb_array_elements(products) x
$$;
revoke all on function private.due_dates(jsonb) from public, anon, authenticated;

create or replace function private.keep_leads() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a jsonb; b jsonb;
begin
  if private.role() is distinct from 'nhanvien' then return new; end if;
  if (new.id, new.company, new.tech, new.sales, new.shared, new.viewers)
    is distinct from (old.id, old.company, old.tech, old.sales, old.shared, old.viewers) then
    raise exception 'Chỉ người quản lý dự án mới đổi được tên, người phụ trách và quyền xem.' using errcode = '42501';
  end if;
  a := private.due_dates(old.products); b := private.due_dates(new.products);
  -- Có sản phẩm thì hạn nằm ở từng sản phẩm, thêm sản phẩm đầu tiên sẽ chuyển hạn chung vào đó.
  if new.signed is distinct from old.signed or (a = '{}' and b = '{}' and new.deadline is distinct from old.deadline)
    or exists (select 1 from jsonb_each_text(a) x where b ? x.key and b ->> x.key is distinct from x.value) then
    raise exception 'Chỉ người quản lý dự án mới đổi được ngày ký và thời hạn.' using errcode = '42501';
  end if;
  return new;
end $$;
