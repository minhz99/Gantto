-- `vacuum full private.log` chạy mỗi tuần dù chưa bật chuyển lịch sử, tức không có chỗ nào để trả lại. Lệnh này chép cả bảng sang bản mới nên cần thêm
-- chỗ trống bằng đúng bảng đó, trong lúc ấy không ai lưu được. Việc dọn hằng đêm, chạy trước nó 90 phút, nay chỉ đặt lịch khi vừa có lịch sử chuyển đi.
create or replace function private.tidy() returns void language plpgsql security definer set search_path = '' as $$
declare wrong text := ''; had boolean; moved boolean;
begin
  begin
    delete from private.calls c where c.at < now() - interval '1 day';
  exception when others then wrong := wrong || 'cuộc gọi: ' || sqlerrm || '. '; end;
  begin
    delete from private.pairings p where p.at < now() - interval '1 day';
  exception when others then wrong := wrong || 'mã nối điện thoại: ' || sqlerrm || '. '; end;
  begin
    if to_regclass('cron.job_run_details') is not null then
      execute 'delete from cron.job_run_details d where coalesce(d.end_time, d.start_time) < now() - interval ''7 days''';
    end if;
  exception when others then wrong := wrong || 'sổ chạy nền: ' || sqlerrm || '. '; end;
  -- Ghi lại cả bảng lịch sử chỉ để trả chỗ của những dòng đã chuyển đi, nên không chuyển gì thì không đặt lịch. Hai tuần: lỡ một lần vẫn còn lần sau.
  begin
    if to_regclass('cron.job') is not null then
      execute 'select exists (select from cron.job j where j.jobname = ''qlda-don-lich-su'')' into had;
      moved := exists (select from private.packs p where p.at > now() - interval '15 days');
      if moved and not had then execute 'select cron.schedule(''qlda-don-lich-su'', ''30 19 * * 6'', ''vacuum full private.log'')';
      elsif had and not moved then execute 'select cron.unschedule(''qlda-don-lich-su'')'; end if;
    end if;
  exception when others then wrong := wrong || 'lịch dọn lịch sử: ' || sqlerrm || '. '; end;
  perform private.beat('don-dep', wrong);
  if wrong <> '' then raise warning 'Dọn hằng đêm hỏng: %', wrong; end if;
end $$;
