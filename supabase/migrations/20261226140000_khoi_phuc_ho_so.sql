-- Đưa hồ sơ từ bản sao lưu trở lại máy lưu hồ sơ. Chỉ thêm một hàm.

/* File đã nằm trên máy này rồi mới gọi. Còn trong danh sách thì chỉ đổi chỗ nằm, mất khỏi danh sách (dựng lại công ty) thì thêm lại đúng dòng cũ. */
create function public.restore_file(device text, file uuid, project text, kind text, name text, size bigint, who text, at timestamptz, path text) returns void
language plpgsql security definer set search_path = '' as $$
declare old private.files;
begin
  perform private.need_hub(restore_file.device);
  if length(restore_file.path) not between 1 and 4000 or length(restore_file.project) not between 1 and 200 or length(restore_file.who) > 200 then
    raise exception 'Hồ sơ không hợp lệ.' using errcode = '22023';
  end if;
  select * into old from private.files f where f.id = restore_file.file for update;
  if old.id is null then
    insert into private.files (id, project, kind, name, size, path, device, ready, who, at)
      values (restore_file.file, restore_file.project, restore_file.kind, restore_file.name, restore_file.size, restore_file.path, restore_file.device, true, restore_file.who, restore_file.at);
  elsif not old.ready then raise exception 'File này đang chờ gửi, không khôi phục đè lên được.' using errcode = '22023';
  else update private.files f set path = restore_file.path, device = restore_file.device, size = restore_file.size where f.id = old.id; end if;
  perform private.announce('ho-so');
end $$;
revoke all on function public.restore_file(text, uuid, text, text, text, bigint, text, timestamptz, text) from public, anon;
grant execute on function public.restore_file(text, uuid, text, text, text, bigint, text, timestamptz, text) to authenticated;
