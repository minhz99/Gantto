-- Quản trị chọn nhân viên có được tự chấm công, sửa ngày và mốc, sửa thông tin liên hệ khách hàng không, và công cũ tới đâu thì khoá.
-- Nằm ở rules.deny và rules.lock trong Cài đặt công ty. Chưa đặt thì mọi quyền như trước. Chỉ thêm hàm, một trigger và thay một hàm, không đụng tới dòng nào.

/* Nhân viên có được tự làm việc này không. Phải khớp với staffMay trong src/settings.ts. */
create function private.staff_may(job text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select from public.settings s where s.rules -> 'deny' @> to_jsonb(job))
$$;

/* Nhân viên sửa được công từ ngày này trở đi, null là không khoá. Phải khớp với dutyOpen trong src/settings.ts. */
create function private.duty_open() returns date
language plpgsql stable security definer set search_path = '' as $$
declare k jsonb := (select s.rules -> 'lock' from public.settings s limit 1); d date := private.vn_today(); n int; first date;
begin
  if jsonb_typeof(k) is distinct from 'object' or k ->> 'n' is null or k ->> 'n' !~ '^\d{1,3}$' then return null; end if;
  n := (k ->> 'n')::int;
  if k ->> 'by' = 'ngay' then return d - n; end if;
  if k ->> 'by' is distinct from 'thang' then return null; end if;
  first := d - (extract(day from d)::int - 1);
  return case when extract(day from d)::int >= n then first else (first - interval '1 month')::date end;
end $$;

create function private.staff_duties() returns trigger
language plpgsql security definer set search_path = '' as $$
declare open date;
begin
  if private.role() is distinct from 'nhanvien' then return coalesce(new, old); end if;
  if not private.staff_may('cong') then
    raise exception 'Công do người quản lý dự án chấm.' using errcode = '42501';
  end if;
  open := private.duty_open();
  if open is not null and ((tg_op <> 'INSERT' and old.date::date < open) or (tg_op <> 'DELETE' and new.date::date < open)) then
    raise exception 'Công ngày này đã khoá. Báo người quản lý dự án sửa.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger staff_duties before insert or update or delete on public.duties for each row execute function private.staff_duties();

/* Các mốc không kể ngày xong: không được sửa mốc thì vẫn đánh dấu đã xong được. Phải khớp với undone trong src/access.ts. */
create function private.undone(milestones jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case when coalesce(m ->> 'from', '') in ('', m ->> 'plan') then m - 'done' - 'from' else m - 'done' end order by i), '[]')
  from jsonb_array_elements(milestones) with ordinality x (m, i)
$$;

/* Như trước, thêm hai việc quản trị có thể không cho nhân viên làm. */
create or replace function private.keep_leads() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'nhanvien' then return new; end if;
  if (new.id, new.company, new.tech, new.sales, new.shared, new.viewers)
    is distinct from (old.id, old.company, old.tech, old.sales, old.shared, old.viewers) then
    raise exception 'Chỉ người quản lý dự án mới đổi được tên, người phụ trách và quyền xem.' using errcode = '42501';
  end if;
  if new.signed is distinct from old.signed or not private.same_due(old.deadline, old.products, new.deadline, new.products) then
    raise exception 'Chỉ người quản lý dự án mới đổi được ngày ký và thời hạn.' using errcode = '42501';
  end if;
  if (private.undone(new.milestones), new.products) is distinct from (private.undone(old.milestones), old.products) and not private.staff_may('moc') then
    raise exception 'Chỉ người quản lý dự án mới đổi được ngày và mốc.' using errcode = '42501';
  end if;
  if (new.industry, new.address, new.contact, new.phone) is distinct from (old.industry, old.address, old.contact, old.phone) and not private.staff_may('khach') then
    raise exception 'Chỉ người quản lý dự án mới đổi được thông tin liên hệ khách hàng.' using errcode = '42501';
  end if;
  return new;
end $$;

revoke all on function private.staff_may(text), private.duty_open(), private.staff_duties(), private.undone(jsonb) from public, anon, authenticated;
