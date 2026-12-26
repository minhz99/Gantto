-- Loại chấm công, loại mốc và việc theo ngày do từng công ty tự đặt.
-- Chỉ thêm cột và nới điều kiện. Công ty đang dùng chưa có gì ở cột mới, nên ứng dụng giữ đúng tên và mức công cũ.

create function private.marks_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 30
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 40 and length(btrim(coalesce(x ->> 'short', ''))) between 1 and 4 and coalesce(x ->> 'base' in ('lam', 'di', 'nghi'), false)
      and case when jsonb_typeof(x -> 'day') = 'number' and jsonb_typeof(x -> 'sat') = 'number' then (x ->> 'day')::numeric between 0 and 10 and (x ->> 'sat')::numeric between 0 and 10 else false end), true)
      from jsonb_array_elements(v) x) end
$$;
create function private.jobs_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object'
      and coalesce(x ->> 'key' in ('khaosat', 'hientruong', 'nghi', 'trong', 'dichuyen', 'baocao', 'dihoc'), false)
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 60), true) from jsonb_array_elements(v) x) end
$$;
revoke all on function private.marks_ok(jsonb), private.jobs_ok(jsonb) from public, anon;
grant execute on function private.marks_ok(jsonb), private.jobs_ok(jsonb) to authenticated, service_role;

alter table public.settings
  add column marks jsonb not null default '[]' check (private.marks_ok(marks)), -- loại chấm công, rỗng là bộ cũ: văn phòng, công tác, nghỉ phép
  add column jobs jsonb not null default '[]' check (private.jobs_ok(jobs)); -- tên và loại chấm công của việc xếp theo ngày
alter table public.trips add column step text not null default '' check (length(step) <= 200); -- mốc của dự án mà chuyến này gắn vào, ngoài mốc khảo sát

-- Bảng chấm công ghi mã của loại chấm công, không còn cố định năm mã.
alter table public.duties drop constraint duties_place_check;
alter table public.duties add constraint duties_place_check check (length(place) between 1 and 60);

/* Máy chưa cập nhật gửi lên dòng thiếu cột mới thì điền giá trị trống. */
create or replace function private.fill_new_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}');
  elsif tg_table_name = 'trips' then new.step := coalesce(new.step, '');
  else new.fields := coalesce(new.fields, '[]'); new.works := coalesce(new.works, '[]'); new.marks := coalesce(new.marks, '[]'); new.jobs := coalesce(new.jobs, '[]'); end if;
  return new;
end $$;
create trigger fill_new_columns before insert on public.trips for each row execute function private.fill_new_columns();

-- Công ty đang dùng mà chưa lưu cài đặt lần nào thì ghi lại đúng bộ mặc định trước bản này. Công ty cài mới chưa có tài khoản nên bỏ qua.
alter table public.settings disable trigger track;
insert into public.settings (id, tech, sales, max, steps, office, trip, "satOffice", "satTrip", copies, audit)
  select 'company', 'Kỹ thuật', 'Kinh doanh', 0,
    '[{"key":"khaosat","name":"Khảo sát","range":true},{"key":"mem","name":"Gửi BC","range":false},{"key":"cung","name":"In BC","range":false}]',
    1, 1, 0.5, 0.5, false, ''
  where exists (select 1 from public.accounts) and not exists (select 1 from public.settings);
alter table public.settings enable trigger track;

/* Ngày của những mốc phải lên lịch, để ai mở trang Điều phối cũng thấy. Trước đây chỉ có mốc khảo sát, nay theo Cài đặt.
   Vẫn chỉ có tên dự án, người đi và ngày. Phải khớp với placedSteps trong src/logic.ts. */
create or replace function public.surveys() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return (with types as (select x ->> 'key' as key, x ->> 'mark' as mark from public.settings s, jsonb_array_elements(s.steps) x)
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'tech', p.tech, 'helpers', p.helpers, 'milestones', l.list) order by p.id), '[]')
    from public.projects p
    cross join lateral (
      select jsonb_agg(jsonb_build_object('key', case when k.kind = 'khaosat' then k.kind else m ->> 'key' end, 'from', coalesce(m ->> 'from', ''), 'plan', m ->> 'plan', 'done', m ->> 'done') order by m ->> 'plan', m ->> 'done', m ->> 'key') as list
      from jsonb_array_elements(p.milestones) m
      cross join lateral (select split_part(m ->> 'key', '@', 1) as kind) k
      where coalesce((select t.mark from types t where t.key = k.kind), case when k.kind = 'khaosat' then 'CT' else '' end) <> ''
        and (m ->> 'done' <> '' or (m ->> 'plan' <> '' and p.status <> 'tamdung'))
    ) l
    where l.list is not null);
end $$;
