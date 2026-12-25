-- Thông tin thêm của dự án do từng công ty tự đặt, thay cho hai mục có sẵn (số quyển báo cáo, lần làm trước).
-- Chỉ thêm cột. Các cột cũ vẫn còn, giá trị đã nhập được chép sang mục mới.

create function private.fields_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 50
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 100 and coalesce(x ->> 'kind' in ('chu', 'so', 'ngay', 'co'), false)), true)
      from jsonb_array_elements(v) x) end
$$;
create function private.extra_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'object' then false else
    (select count(*) <= 200 and coalesce(bool_and(jsonb_typeof(x.value) = 'string' and length(x.key) between 1 and 60 and length(x.value #>> '{}') <= 2000), true) from jsonb_each(v) x) end
$$;
revoke all on function private.fields_ok(jsonb), private.extra_ok(jsonb) from public, anon;
grant execute on function private.fields_ok(jsonb), private.extra_ok(jsonb) to authenticated, service_role;

alter table public.settings add column fields jsonb not null default '[]' check (private.fields_ok(fields)); -- tên và kiểu của từng mục
alter table public.projects add column extra jsonb not null default '{}' check (private.extra_ok(extra)); -- giá trị, theo key của mục

-- Chép dữ liệu cũ. Phải khớp với oldFields và oldExtra trong src/settings.ts. Không ghi vào lịch sử vì không ai sửa gì.
alter table public.settings disable trigger track;
alter table public.projects disable trigger track;
update public.settings set fields =
  case when copies then '[{"key":"copies","name":"Số quyển báo cáo cần in","kind":"chu"}]'::jsonb else '[]' end
  || case when btrim(audit) <> '' then jsonb_build_array(jsonb_build_object('key', 'lantruoc', 'name', audit, 'kind', 'chu')) else '[]' end;
update public.projects p set extra = jsonb_strip_nulls(jsonb_build_object(
  'copies', nullif(left(case when p.products = '[]' then case when p.copies > 0 then p.copies::text end else
    (select string_agg(concat(x.v ->> 'name', ': ', x.v ->> 'copies'), ', ' order by x.n) from jsonb_array_elements(p.products) with ordinality x(v, n) where (x.v ->> 'copies')::int > 0) end, 2000), ''),
  'lantruoc', nullif(left(case when p."firstAudit" then 'Lần đầu' else concat_ws(', ', nullif(p."auditYear", ''), nullif(p."auditBy", '')) end, 2000), '')));
alter table public.settings enable trigger track;
alter table public.projects enable trigger track;
