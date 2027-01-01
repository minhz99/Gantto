/* Xoá một người thì tài khoản đang gắn với người đó được gỡ ra, như tài khoản chưa gắn với ai. Trước đây tài khoản giữ mã của người không còn.
   Gỡ chứ không chặn xoá, vì khôi phục bản sao lưu cũ cũng xoá những người được thêm về sau. Tài khoản vẫn đăng nhập được.
   Nhớ lại liên kết vừa gỡ: khôi phục nhầm bản rồi khôi phục lại đúng bản thì người đó trở lại, tài khoản nối lại như cũ. */
create table private.parted (account uuid primary key references public.accounts on delete cascade, person text not null);
alter table private.parted enable row level security;
revoke all on private.parted from public, anon, authenticated;

create or replace function private.part_person() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Xét trước, vì lệnh update không trúng dòng nào vẫn báo cho mọi máy là tài khoản vừa đổi.
  if tg_op = 'DELETE' then
    if exists (select from public.accounts a where a.person = old.id) then
      insert into private.parted (account, person) select a.id, a.person from public.accounts a where a.person = old.id on conflict (account) do update set person = excluded.person;
      update public.accounts set person = '' where person = old.id;
    end if;
  elsif exists (select from private.parted x where x.person = new.id) then
    -- Quản trị đã gắn tài khoản với người khác trong lúc đó thì giữ theo quản trị.
    update public.accounts a set person = new.id from private.parted x where x.account = a.id and x.person = new.id and a.person = '';
    delete from private.parted where person = new.id;
  end if;
  return null;
end $$;
revoke all on function private.part_person() from public, anon, authenticated;
create trigger part_person after insert or delete on public.people for each row execute function private.part_person();
