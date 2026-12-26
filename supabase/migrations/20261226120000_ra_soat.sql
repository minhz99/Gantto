-- Rà soát quyền: thời hạn dự án, khoá khôi phục, phiên đăng nhập, danh sách hồ sơ.
-- Chỉ thay hàm và thêm một bảng ghi nhận, không đổi dòng nào đang có.

/* Ngày ký và thời hạn do người quản lý dự án đặt. Phải khớp với sameDue trong src/access.ts.
   Nhân viên thêm được sản phẩm và bỏ được sản phẩm chưa có hạn. Hạn đã đặt thì luôn còn nguyên, ở dự án hoặc ở sản phẩm. */
create function private.same_due(old_due text, old_products jsonb, new_due text, new_products jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare a jsonb := private.due_dates(old_products); b jsonb := private.due_dates(new_products);
  had boolean := old_due <> '' or exists (select from jsonb_each_text(a) x where x.value <> '');
begin
  -- Chưa từng có hạn nào thì không tự đặt hạn.
  if not had then return new_due = '' and not exists (select from jsonb_each_text(b) x where x.value <> ''); end if;
  if a = '{}' and b = '{}' then return new_due = old_due; end if;
  -- Thêm sản phẩm đầu tiên: hạn chung ở lại, hoặc chuyển vào một sản phẩm.
  if a = '{}' then return new_due = old_due or (new_due = '' and exists (select from jsonb_each_text(b) x where x.value = old_due)); end if;
  -- Bỏ tới sản phẩm cuối: hạn của sản phẩm trở lại thành hạn chung.
  if b = '{}' then
    return case when exists (select from jsonb_each_text(a) x where x.value <> '')
      then not exists (select from jsonb_each_text(a) x where x.value <> '' and x.value <> new_due) else new_due = old_due end;
  end if;
  return new_due = old_due and not exists (select from jsonb_each_text(a) x where case when b ? x.key then b ->> x.key is distinct from x.value else x.value <> '' end);
end $$;
revoke all on function private.same_due(text, jsonb, text, jsonb) from public, anon, authenticated;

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
  return new;
end $$;

-- ---------- Khoá khôi phục ----------

create table private.backup_key_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), who uuid, pub text not null
);
alter table private.backup_key_log enable row level security;
revoke all on private.backup_key_log from public, anon, authenticated;

/* Vừa nhập mật khẩu trong 5 phút, để máy bỏ quên đang mở không làm được những việc quan trọng. */
create function private.just_signed_in() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]')) m
    where m ->> 'method' = 'password' and (m ->> 'timestamp')::numeric > extract(epoch from now()) - 300)
$$;
revoke all on function private.just_signed_in() from public, anon, authenticated;

/* Đặt khoá lần đầu thì không hỏi lại, đổi khoá đang có thì phải vừa nhập mật khẩu. */
create or replace function public.set_backup_key(pub text, wrapped text) returns void
language plpgsql security definer set search_path = '' as $$
declare old private.backup_key;
begin
  perform private.only_admin();
  select * into old from private.backup_key;
  if old.pub = set_backup_key.pub and old.wrapped = set_backup_key.wrapped then return; end if;
  if old.pub is not null and not private.just_signed_in() then
    raise exception 'Nhập lại mật khẩu rồi đổi khoá khôi phục.' using errcode = '42501';
  end if;
  insert into private.backup_key (pub, wrapped) values (set_backup_key.pub, set_backup_key.wrapped)
    on conflict (one) do update set pub = excluded.pub, wrapped = excluded.wrapped, at = now();
  insert into private.backup_key_log (who, pub) values ((select auth.uid()), set_backup_key.pub);
end $$;

-- ---------- Phiên đăng nhập ----------

create or replace function private.signed_in() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from auth.sessions s where s.id::text = (select auth.jwt()) ->> 'session_id'
    and s.user_id = (select auth.uid()) and (s.not_after is null or s.not_after > now()))
$$;

/* Khoá tài khoản thì đóng luôn các phiên đang mở. */
create function private.account_locked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions s where s.user_id = new.id;
  return null;
end $$;
revoke all on function private.account_locked() from public, anon, authenticated;
create trigger account_locked after update of active on public.accounts
  for each row when (old.active and not new.active) execute function private.account_locked();

-- ---------- Hồ sơ ----------

create or replace function public.offer_file(project text, name text, size bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  if not exists (select from public.projects p where p.id = offer_file.project
    and (private.manages() or (private.role() = 'nhanvien' and private.person() in (p.tech, p.sales)))) then
    raise exception 'Chỉ người phụ trách dự án mới nộp được hồ sơ.' using errcode = '42501';
  end if;
  -- Ứng dụng đã làm sạch tên bằng safeName trong src/disk.ts, ở đây chỉ chặn lời gọi không qua ứng dụng.
  if offer_file.name ~ '[\\/:*?"<>|[:cntrl:]]' or btrim(offer_file.name, '. ') = '' then
    raise exception 'Tên file không hợp lệ.' using errcode = '22023';
  end if;
  if (select count(*) from private.files f where f.sender = (select auth.uid()) and not f.ready) >= 200 then
    raise exception 'Đang có 200 file chờ gửi. Đợi gửi bớt rồi nộp tiếp.' using errcode = '22023';
  end if;
  insert into private.files (project, kind, name, size, sender, who) values (offer_file.project, 'nop', offer_file.name, offer_file.size, (select auth.uid()),
    (select a.name from public.accounts a where a.id = (select auth.uid()))) returning id into made;
  perform private.announce('ho-so');
  return made;
end $$;

create or replace function public.file_done(device text, file uuid, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_hub(file_done.device);
  if length(file_done.path) not between 1 and 4000 then raise exception 'Đường dẫn không hợp lệ.' using errcode = '22023'; end if;
  update private.files f set ready = true, path = file_done.path, device = file_done.device, at = now() where f.id = file_done.file and not f.ready;
  if not found then raise exception 'File không còn trong danh sách.' using errcode = '22023'; end if;
  perform private.announce('ho-so');
end $$;
