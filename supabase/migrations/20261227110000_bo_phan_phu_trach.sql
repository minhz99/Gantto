-- Nền của mọi database: bảng, phân quyền theo dòng và các hàm mà ứng dụng gọi. Công ty mới chạy file này đầu tiên.
-- Gộp từ 36 file của các bản tới 1.8.5 và giữ tên của file cuối: database đang chạy đã có tên này trong sổ nên bỏ qua,
-- còn chữ ký của file kế tiếp gắn với tên này. Đã phát hành, không sửa nữa. Muốn đổi gì thì thêm file mới.
-- Tên cột trùng tên trường trong src/types.ts, nên bản ghi đi thẳng giữa Postgres và giao diện.
-- Ngày là chuỗi YYYY-MM-DD, chuỗi rỗng nghĩa là chưa có, giống trong ứng dụng.

create schema private; -- không mở ra API
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------- Kiểm tra dữ liệu, dùng trong ràng buộc của bảng ----------

create function private.milestones_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(m) = 'object'
        and jsonb_typeof(m -> 'key') is not distinct from 'string' and jsonb_typeof(m -> 'name') is not distinct from 'string'
        and coalesce(m ->> 'plan' ~ '^(\d{4}-\d{2}-\d{2})?$', false) and coalesce(m ->> 'done' ~ '^(\d{4}-\d{2}-\d{2})?$', false)
        and (not m ? 'from' or coalesce(m ->> 'from' ~ '^\d{4}-\d{2}-\d{2}$' and m ->> 'from' <= m ->> 'plan', false)))
        and count(distinct m ->> 'key') = count(*)
      from jsonb_array_elements(v) m), true) end
$$;
create function private.viewers_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(x) = 'string') from jsonb_array_elements(v) x), true) end
$$;
create function private.products_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(p) = 'object'
        and jsonb_typeof(p -> 'id') is not distinct from 'string' and p ->> 'id' <> '' and jsonb_typeof(p -> 'name') is not distinct from 'string'
        and coalesce(p ->> 'deadline' ~ '^(\d{4}-\d{2}-\d{2})?$', false)
        and jsonb_typeof(p -> 'copies') is not distinct from 'number' and coalesce(p ->> 'copies' ~ '^\d{1,6}$', false))
        and count(distinct p ->> 'id') = count(*)
      from jsonb_array_elements(v) p), true) end
$$;
create function private.data_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'name') is not distinct from 'string'
        and coalesce(x ->> 'state' in ('thieu', 'co', 'khong'), false))
      from jsonb_array_elements(v) x), true) end
$$;
create function private.extra_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'object' then false else
    (select count(*) <= 200 and coalesce(bool_and(jsonb_typeof(x.value) = 'string' and length(x.key) between 1 and 60 and length(x.value #>> '{}') <= 2000), true) from jsonb_each(v) x) end
$$;
create function private.units_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 50
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and jsonb_typeof(x -> 'n') is not distinct from 'number' and (x ->> 'n')::numeric between 1 and 20 and (x ->> 'n')::numeric = trunc((x ->> 'n')::numeric)
      and jsonb_typeof(x -> 'people') is not distinct from 'array' and private.viewers_ok(x -> 'people')), true)
      from jsonb_array_elements(v) x) end
$$;
create function private.rights_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'object' then false else (select count(*) <= 60 and coalesce(bool_and(length(k) between 1 and 60
    and case when jsonb_typeof(x) = 'array' then jsonb_array_length(x) <= 20 and private.viewers_ok(x) else false end), true) from jsonb_each(v) e (k, x)) end
$$;
create function private.crew_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 200
    and (select coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'person', '')) between 1 and 200
      and coalesce(jsonb_typeof(x -> 'role') = 'string', false) and length(x ->> 'role') <= 60), true) from jsonb_array_elements(v) x) end
$$;
create function private.gear_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 100
    and (select coalesce(bool_and(jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'name') = 'string' and length(btrim(x ->> 'name')) between 1 and 100
      and jsonb_typeof(x -> 'count') = 'number' and (x ->> 'count')::numeric between 1 and 999 and (x ->> 'count')::numeric = trunc((x ->> 'count')::numeric)), true)
      from jsonb_array_elements(v) x) end
$$;
create function private.steps_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 30
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and coalesce(x ->> 'key', '') ~ '^[^@]{1,60}$'
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 100 and coalesce(jsonb_typeof(x -> 'range') = 'boolean', false)), true)
      from jsonb_array_elements(v) x) end
$$;
create function private.fields_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 50
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 100 and coalesce(x ->> 'kind' in ('chu', 'so', 'ngay', 'co'), false)), true)
      from jsonb_array_elements(v) x) end
$$;
create function private.works_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 20
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 60 and coalesce(x ->> 'color' ~ '^[1-6]$', false)), true) from jsonb_array_elements(v) x) end
$$;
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
/* Một dự án có nhiều loại hình thì `type` ghi các tên nối bằng " + ", nên tên không được có dấu "+". */
create function private.types_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 50
    and (select count(*) = count(distinct x ->> 'key') and count(*) = count(distinct lower(btrim(x ->> 'name')))
      and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
        and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 60 and x ->> 'name' not like '%+%'), true) from jsonb_array_elements(v) x) end
$$;
/* Ứng dụng kiểm tra từng mục (rulesError trong src/settings.ts), ở đây chỉ chặn dữ liệu sai kiểu hoặc quá lớn. */
create function private.rules_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$ select jsonb_typeof(v) = 'object' and length(v::text) <= 200000 $$;

-- ---------- Bảng dữ liệu ----------

create table public.people (
  id text primary key check (id <> ''),
  name text not null, short text not null,
  dept text not null check (dept in ('KT', 'KD')),
  active boolean not null,
  team text not null default '' check (length(team) <= 60) -- bộ phận trong rules.teams, rỗng là chỉ thuộc khối
);
create table public.projects (
  id text primary key check (id <> ''),
  code text not null, company text not null, type text not null, -- company là tên gọi hoặc tên công ty của khách hàng
  status text not null check (status in ('auto', 'sap', 'lam', 'viet', 'duyet', 'tamdung', 'xong')),
  tech text not null, sales text not null, -- người đầu tiên của kỹ thuật và kinh doanh
  signed text not null check (signed ~ '^(\d{4}-\d{2}-\d{2})?$'),
  deadline text not null check (deadline ~ '^(\d{4}-\d{2}-\d{2})?$'),
  milestones jsonb not null check (private.milestones_ok(milestones)),
  industry text not null, toe numeric not null, address text not null, contact text not null,
  proposed text not null, applied text not null, note text not null,
  shared boolean not null default false, -- mọi nhân viên xem được
  viewers jsonb not null default '[]' check (private.viewers_ok(viewers)),
  helpers jsonb not null default '[]' check (private.viewers_ok(helpers)),
  phone text not null default '',
  "auditYear" text not null default '' check ("auditYear" ~ '^(\d{4})?$'),
  "auditBy" text not null default '',
  "firstAudit" boolean not null default false,
  copies integer not null default 0 check (copies >= 0),
  products jsonb not null default '[]' check (private.products_ok(products)),
  waiting text not null default '' check (length(waiting) <= 60), -- 'khach' và 'coquan' là hai lý do có sẵn, còn lại do công ty đặt
  "waitingSince" text not null default '' check ("waitingSince" ~ '^(\d{4}-\d{2}-\d{2})?$'),
  data jsonb not null default '[]' check (private.data_ok(data)),
  extra jsonb not null default '{}' check (private.extra_ok(extra)), -- thông tin thêm, theo key của mục trong settings.fields
  units jsonb not null default '[]' check (private.units_ok(units)), -- các vai trò và những người phụ trách ngoài tech, sales
  phase text not null default '' check (length(phase) <= 60), -- giai đoạn công ty tự thêm, chỉ có nghĩa khi status là 'lam'
  rights jsonb not null default '{}' check (private.rights_ok(rights)) -- quyền riêng của dự án, {} là theo rules.roles
);
create table public.assignments (
  id text primary key check (id <> ''),
  person text not null references public.people (id),
  date text not null check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  kind text not null check (kind in ('khaosat', 'hientruong', 'nghi', 'trong', 'dichuyen', 'baocao', 'dihoc')),
  project text not null,
  work text not null default '' check (length(work) <= 60) -- việc tự đặt trong settings.works, `kind` ghi việc có sẵn gần nhất
);
create table public.duties (
  id text primary key check (id <> ''),
  person text not null references public.people (id),
  date text not null check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  place text not null check (length(place) between 1 and 60), -- mã của loại chấm công
  shift text not null check (shift in ('S', 'C'))
);
-- Lịch công tác: mỗi dòng là một chuyến đi của cả nhóm.
create table public.trips (
  id text primary key check (id <> ''),
  project text not null, -- rỗng là sự kiện. Không ràng buộc với projects, để xoá dự án mà vẫn giữ chuyến
  survey boolean not null, -- là mốc khảo sát của dự án
  title text not null check (length(btrim(title)) between 1 and 300),
  place text not null check (length(place) <= 300),
  "from" text not null, "to" text not null,
  month text not null, -- tháng dự kiến khi chưa có ngày
  firm boolean not null, -- kế hoạch chính thức
  people jsonb not null check (private.crew_ok(people)),
  works jsonb not null check (private.viewers_ok(works)),
  step text not null default '' check (length(step) <= 200), -- mốc của dự án mà chuyến này gắn vào, ngoài mốc khảo sát
  gear jsonb not null default '[]' check (private.gear_ok(gear)), -- thiết bị mang theo
  check (("from" ~ '^\d{4}-\d{2}-\d{2}$' and "to" ~ '^\d{4}-\d{2}-\d{2}$' and "from" <= "to" and month = '') or ("from" = '' and "to" = '' and month ~ '^\d{4}-\d{2}$'))
);
-- Nhóm người xem, chỉ quản lý dùng.
create table public.groups (
  id text primary key check (id <> ''),
  name text not null check (name <> ''),
  members jsonb not null check (private.viewers_ok(members))
);
-- Dự án thuộc về khách hàng có tên gọi (hoặc tên công ty) trùng với projects.company. Khách hàng chưa đặt tên gọi thì chưa cần có dòng ở đây.
create table public.customers (
  id text primary key check (length(id) between 1 and 60),
  name text not null check (length(btrim(name)) between 1 and 300), -- tên công ty đầy đủ
  short text not null default '' check (length(short) <= 300) -- tên gọi, rỗng là dùng tên công ty
);
-- Cài đặt riêng của công ty. Bảng chỉ có một dòng, chưa có dòng nào thì ứng dụng dùng giá trị mặc định.
create table public.settings (
  id text primary key check (id = 'company'),
  tech text not null check (length(btrim(tech)) between 1 and 40), -- tên khối làm dự án
  sales text not null check (length(btrim(sales)) between 1 and 40), -- tên khối bán hàng
  max int not null check (max between 0 and 999), -- số dự án tối đa mỗi người, 0 là không giới hạn
  steps jsonb not null check (private.steps_ok(steps)), -- mốc có sẵn của dự án mới
  office numeric not null check (office between 0 and 10), -- công của một ngày văn phòng
  trip numeric not null check (trip between 0 and 10), -- công của một ngày công tác
  "satOffice" numeric not null check ("satOffice" between 0 and 10), -- công của một ca thứ 7
  "satTrip" numeric not null check ("satTrip" between 0 and 10),
  copies boolean not null, -- có hỏi số quyển báo cáo không
  audit text not null check (length(audit) <= 60), -- tên mục "lần làm trước" của khách hàng, rỗng là không dùng
  fields jsonb not null default '[]' check (private.fields_ok(fields)), -- tên và kiểu của từng mục thông tin thêm
  works jsonb not null default '[]' check (private.works_ok(works)), -- loại việc của chuyến đi, rỗng là dùng bộ có sẵn
  marks jsonb not null default '[]' check (private.marks_ok(marks)), -- loại chấm công, rỗng là bộ có sẵn: văn phòng, công tác, nghỉ phép
  jobs jsonb not null default '[]' check (private.jobs_ok(jobs)), -- tên và loại chấm công của việc xếp theo ngày
  types jsonb not null default '[]' check (private.types_ok(types)), -- loại hình dự án
  rules jsonb not null default '{}' check (private.rules_ok(rules)) -- mọi cài đặt khác. Thêm mục mới ở đây thì không phải nâng cấp database
);
-- Mỗi người đăng nhập một dòng. Có tài khoản trong auth.users mà không có dòng ở đây thì không thấy gì.
create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  name text not null check (name <> ''),
  role text not null check (role in ('admin', 'dieuphoi', 'nhanvien')),
  person text not null default '',
  active boolean not null default true,
  must_change boolean not null default true,
  temp_until timestamptz, -- hạn của mật khẩu tạm, rỗng khi đã đổi
  heir boolean not null default false -- đang chờ nhận quyền quản trị
);

create index on public.projects (tech);
create index on public.projects (sales);
create index on public.assignments (person);
create index on public.assignments (project);
create index on public.duties (person);
create index duties_slot on public.duties (person, date, shift);
create index trips_project on public.trips (project);
create unique index accounts_one_heir on public.accounts (heir) where heir;

-- ---------- Bảng riêng của database, ứng dụng chỉ chạm tới qua hàm ----------

-- Lịch sử sửa đổi. Số thứ tự cũng là phiên bản dữ liệu, để máy khách chỉ tải phần mới.
create table private.log (
  seq bigint generated always as identity primary key,
  at timestamptz not null default now(),
  who uuid, tbl text not null, id text not null, before jsonb, after jsonb
);
create index log_projects on private.log (at) where tbl = 'projects';
/* Sổ các gói lịch sử đã chuyển sang máy lưu hồ sơ. Mỗi gói là một đoạn liền nhau theo số thứ tự. */
create table private.packs (
  first bigint primary key, last bigint not null check (last >= first),
  since timestamptz not null, until timestamptz not null,
  rows int not null, sha text not null, size bigint not null, device text not null, path text not null,
  at timestamptz not null default now()
);
/* Số thứ tự lớn nhất đã bị xoá khỏi lịch sử. Máy nào còn dữ liệu cũ hơn mốc này thì phải tải lại toàn bộ. */
create table private.trimmed (one boolean primary key default true check (one), seq bigint not null);
/* Mỗi người đã đọc thông báo tới đâu. */
create table private.seen (
  id uuid primary key references auth.users (id) on delete cascade,
  seq bigint not null
);
/* Tài khoản được gắn với người khác hoặc đổi vai ở phiên bản nào. Máy còn dữ liệu từ phiên bản đó trở về trước phải tải lại toàn bộ. */
create table private.viewer_changed (id uuid primary key references public.accounts on delete cascade, seq bigint not null);
/* Sổ ghi các file nâng cấp đã chạy. */
create table private.migrations (name text primary key, at timestamptz not null default now());
create table private.snapshots (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('auto', 'manual', 'before')), -- before: ngay trước một lần khôi phục hoặc nâng cấp
  seq bigint not null, -- phiên bản dữ liệu lúc sao lưu
  data jsonb not null
);
create table private.quota (
  one boolean primary key default true check (one),
  bytes bigint not null check (bytes between 100000000 and 100000000000000)
);
/* Khoá khôi phục riêng của công ty. Database chỉ giữ nửa công khai (để mã hoá file sao lưu) và nửa bí mật đã bị khoá lại bằng khoá khôi phục.
   Bản thân khoá khôi phục chỉ hiện một lần trên máy quản trị, không gửi lên đây. */
create table private.backup_key (
  one boolean primary key default true check (one),
  pub text not null check (length(pub) between 80 and 100),
  wrapped text not null check (length(wrapped) between 100 and 400),
  at timestamptz not null default now()
);
create table private.backup_key_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), who uuid, pub text not null
);
/* Dấu của mật khẩu tạm. Mật khẩu tạm được gửi qua tin nhắn nên có thể lọt ra ngoài: chưa đổi thì chưa đọc, chưa ghi được gì, và chỉ dùng được 7 ngày. */
create table private.temporary (id uuid primary key references public.accounts on delete cascade, hash text not null);

/* Hồ sơ của dự án: file đi thẳng giữa máy nhân viên và máy lưu hồ sơ, không nằm trên Supabase.
   Database chỉ giữ danh sách, quyết định ai được gửi và tải, và chuyển lời chào để hai máy tìm thấy nhau. */
create table private.files (
  id uuid primary key default gen_random_uuid(),
  project text not null, -- không ràng buộc với projects, để khôi phục bản sao lưu không làm mất danh sách
  kind text not null check (kind in ('nop', 'cu')), -- nop: nhân viên nộp; cu: có sẵn trên máy lưu hồ sơ
  name text not null check (length(name) between 1 and 200),
  size bigint not null check (size between 0 and 1099511627776),
  path text not null default '', -- chỗ nằm trên máy lưu hồ sơ, chỉ máy đó được biết
  device text not null default '',
  ready boolean not null default false, -- đã nằm đủ trên máy lưu hồ sơ
  sender uuid, who text not null, at timestamptz not null default now()
);
create index files_project on private.files (project);
/* Máy lưu hồ sơ, mỗi công ty một máy. */
create table private.hub (
  one boolean primary key default true check (one),
  device text not null check (length(device) between 16 and 64),
  name text not null check (length(name) between 1 and 100),
  seen timestamptz not null default now()
);
/* Một lần hai máy gọi nhau, chỉ dùng cho đúng một file. */
create table private.calls (
  id uuid primary key default gen_random_uuid(),
  who uuid not null, file uuid not null references private.files (id) on delete cascade,
  op text not null check (op in ('gui', 'tai')),
  offer text not null check (length(offer) between 1 and 20000),
  answer text check (length(answer) between 1 and 20000),
  at timestamptz not null default now()
);
create index calls_who on private.calls (who);

/* Địa chỉ bản web của công ty, Gantto Admin ghi sau khi đưa lên. */
create table private.site (
  one boolean primary key default true check (one),
  url text not null check (url ~ '^https://[a-z0-9][a-z0-9.-]{1,250}/$')
);
/* Mỗi lần mở mã QR là một dòng, sống ba phút. Mã và khoá riêng của điện thoại chỉ được giữ dạng băm. */
create table private.pairings (
  id uuid primary key default gen_random_uuid(),
  account uuid not null unique references public.accounts on delete cascade,
  code text not null unique,
  phone text, device text not null default '', number text not null default '',
  allowed boolean not null default false,
  at timestamptz not null default now()
);
/* Điện thoại đã nối. `session` còn trống là đã được cho vào nhưng chưa kịp mở phiên. */
create table private.phones (
  id uuid primary key default gen_random_uuid(),
  account uuid not null references public.accounts on delete cascade,
  device text not null, phone text not null,
  session uuid unique,
  at timestamptz not null default now()
);
create index phones_account on private.phones (account);
/* Phiên nào là của kết nối MCP, để mỗi người tự ngắt được mọi kết nối của mình. Mỗi lần kết nối là một phiên đăng nhập mới, hàm mcp ghi vào đây ngay lúc đó. */
create table private.claude_sessions (
  session uuid primary key,
  account uuid not null references public.accounts on delete cascade,
  at timestamptz not null default now()
);
create index claude_sessions_account on private.claude_sessions (account);
/* Khoá công khai VAPID của công ty, trình duyệt cần để đăng ký. Khoá riêng là biến bí mật GANTTO_PUSH_KEY của hàm push, không nằm trong database. */
create table private.push_key (
  one boolean primary key default true check (one),
  public text not null check (public ~ '^[A-Za-z0-9_-]{87}$'),
  at timestamptz not null default now()
);
/* Mỗi điện thoại một đăng ký. Gỡ điện thoại, hoặc phiên của điện thoại bị đóng, là mất đăng ký. Các cột cuối ghi đã báo tới đâu để không báo lại. */
create table private.push_subs (
  id uuid primary key default gen_random_uuid(),
  phone uuid not null unique references private.phones on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://[a-z0-9.-]+/' and length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  morning smallint not null default 7 check (morning between 5 and 10),
  remind boolean not null default false,
  seq bigint not null default 0,
  day date, count smallint not null default 0 check (count between 0 and 50),
  morning_on date, evening_on date, remind_on date, last_at timestamptz, tried_at timestamptz,
  at timestamptz not null default now()
);

do $$ declare t text; begin
  for t in select format('%I.%I', schemaname, tablename) from pg_catalog.pg_tables where schemaname = 'private' or schemaname = 'public'
    and tablename in ('people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'customers', 'settings', 'accounts') loop
    execute format('alter table %s enable row level security; revoke all on %s from public, anon, authenticated', t, t);
  end loop;
end $$;
grant select, insert, update, delete on public.people, public.projects, public.assignments, public.duties, public.trips, public.groups, public.customers, public.settings to authenticated;
grant select, update (name, role, person, active) on public.accounts to authenticated;
grant select, insert, update, delete on public.accounts to service_role; -- hàm accounts dùng để tạo tài khoản

-- ---------- Người đang gọi là ai ----------

create function private.hash(secret text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(secret, 'UTF8')), 'hex') $$;
/* Hôm nay theo giờ Việt Nam. */
create function private.vn_today() returns date
language sql stable set search_path = '' as $$ select (pg_catalog.timezone('UTC', now()) + interval '7 hours')::date $$;
create function private.signed_in() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from auth.sessions s where s.id::text = (select auth.jwt()) ->> 'session_id'
    and s.user_id = (select auth.uid()) and (s.not_after is null or s.not_after > now()))
$$;
/* Vừa nhập mật khẩu trong 5 phút, để máy bỏ quên đang mở không làm được những việc quan trọng. */
create function private.just_signed_in() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]')) m
    where m ->> 'method' = 'password' and (m ->> 'timestamp')::numeric > extract(epoch from now()) - 300)
$$;
/* Phiên mở bằng mật khẩu luôn mang dấu "password". Phiên không có dấu đó là của điện thoại, kể cả khi điện thoại không chịu khai. */
create function private.on_phone() returns boolean
language sql stable set search_path = '' as $$
  select jsonb_typeof(m.amr) = 'array' and jsonb_array_length(m.amr) > 0
    and not exists (select from jsonb_array_elements(m.amr) x where coalesce(x ->> 'method', x #>> '{}') = 'password')
  from (select coalesce((select auth.jwt()) -> 'amr', '[]') as amr) m
$$;
/* Điện thoại bị gỡ, hoặc mọi phiên bị đóng vì đổi mật khẩu, thì mất quyền ngay chứ không chờ token hết hạn. Quản trị không dùng điện thoại. */
create function private.let_in(role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when private.on_phone() then role <> 'admin' and private.signed_in()
      and exists (select from private.phones p where p.account = (select auth.uid()) and p.session::text = (select auth.jwt()) ->> 'session_id')
    else role <> 'admin' or private.signed_in() end
$$;
create function private.role() returns text
language sql stable security definer set search_path = '' as $$
  select a.role from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change and private.let_in(a.role)
$$;
create function private.person() returns text
language sql stable security definer set search_path = '' as $$
  select nullif(a.person, '') from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change and private.let_in(a.role)
$$;
create function private.manages() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.role() in ('admin', 'dieuphoi'), false)
$$;
create function private.only_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới sao lưu và khôi phục được.' using errcode = '42501'; end if;
end $$;
create function private.need_account() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
end $$;

-- ---------- Phụ trách và quyền của từng dự án ----------

/* Người này có phụ trách dự án không, ở bất kỳ vai trò nào. Phải khớp với leadsOf trong src/units.ts. */
create function private.leads(tech text, sales text, units jsonb, me text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(me, '') <> '' and (coalesce(me in (tech, sales), false)
    or coalesce(units @> jsonb_build_array(jsonb_build_object('people', jsonb_build_array(me))), false))
$$;
/* Vai trò này thuộc nhóm nào theo bộ phận của nó: 'KT', 'KD', hoặc rỗng khi dành cho mọi bộ phận. `rules` là cài đặt của công ty. Phải khớp với baseOf trong src/units.ts. */
create function private.base_of(rules jsonb, role text) returns text
language sql immutable set search_path = '' as $$
  with u as (select coalesce((select x ->> 'unit' from jsonb_array_elements(coalesce(rules -> 'roles', '[]')) x where x ->> 'key' = role limit 1), role) as unit)
  select case when u.unit in ('', 'KD') then u.unit else coalesce((select t ->> 'base' from jsonb_array_elements(coalesce(rules -> 'teams', '[]')) t where t ->> 'key' = u.unit limit 1), 'KT') end from u
$$;
/* Người này được làm gì với dự án: gộp quyền của mọi vai trò đang giữ, đã phụ trách thì không tính quyền của người hỗ trợ. Quyền của một vai trò lấy theo dự án,
   rồi tới rules.roles của công ty, chưa đặt thì người phụ trách làm được mọi việc trừ ngày ký và thời hạn, người hỗ trợ chỉ xem. Phải khớp với rightsOf trong src/units.ts. */
create function private.rights(tech text, sales text, units jsonb, helpers jsonb, own jsonb, me text) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb := (select s.rules from public.settings s limit 1); keys text[];
begin
  if private.leads(tech, sales, units, me) then
    keys := array(select u ->> 'key' from jsonb_array_elements(units) u where u -> 'people' ? me);
    if me = tech then keys := keys || coalesce((select u.x ->> 'key' from jsonb_array_elements(units) with ordinality u (x, i) where private.base_of(r, u.x ->> 'key') = 'KT' order by u.i limit 1), 'KT'); end if;
    if me = sales then keys := keys || coalesce((select u.x ->> 'key' from jsonb_array_elements(units) with ordinality u (x, i) where private.base_of(r, u.x ->> 'key') = 'KD' order by u.i limit 1), 'KD'); end if;
  elsif coalesce(helpers ? me, false) then keys := '{helpers}';
  else return '{}'; end if;
  return array(select distinct c.job from unnest(keys) k (key)
    cross join lateral (select coalesce(own -> k.key, (select x -> 'can' from jsonb_array_elements(coalesce(r -> 'roles', '[]')) x where x ->> 'key' = k.key limit 1),
      case when k.key = 'helpers' then '[]'::jsonb else '["thongtin", "moc", "xong", "khach", "hotro", "hoso"]'::jsonb end) as list) l
    cross join lateral jsonb_array_elements_text(l.list) c (job));
end $$;
/* Có sửa được gì trong dự án không, nộp hồ sơ thì không tính. */
create function private.edits(tech text, sales text, units jsonb, helpers jsonb, own jsonb, me text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.rights(tech, sales, units, helpers, own, me) && '{thongtin,moc,xong,han,khach,hotro}'
$$;
/* Mỗi lần nhân viên tải hay lưu một dòng đều gọi hàm này, nên viết bằng plpgsql để giữ lại kế hoạch chạy, và viết thẳng điều kiện của private.leads vì gọi hàm cho từng dự án chậm gấp năm. */
create function private.my_projects() returns setof text
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person(); trip jsonb := jsonb_build_array(jsonb_build_object('person', me)); lead jsonb := jsonb_build_array(jsonb_build_object('people', jsonb_build_array(me)));
begin
  if private.role() = 'nhanvien' then
    return query select p.id from public.projects p where p.shared or p.tech = me or p.sales = me or p.viewers ? me or p.helpers ? me or p.units @> lead;
  end if;
  if me is not null then
    return query select distinct a.project from public.assignments a where a.person = me and a.project <> '';
    return query select t.project from public.trips t where t.project <> '' and t.people @> trip;
  end if;
end $$;
create function private.sees_project(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(exists (select from public.projects x where x.id = p) and (private.manages() or p in (select private.my_projects())), false)
$$;
/* Các vai trò phụ trách trên trang Lịch của dự án không được xem: không kể kinh doanh, vì người xem không được biết ai lo phần đó. */
create function private.site_units(units jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by i), '[]') from jsonb_array_elements(units) with ordinality u (x, i)
  where private.base_of((select s.rules from public.settings s limit 1), x ->> 'key') <> 'KD'
$$;

-- ---------- Nhân viên được làm gì ----------

/* Nhân viên có được tự làm việc này không, quản trị đặt ở rules.deny. Phải khớp với staffMay trong src/settings.ts. */
create function private.staff_may(job text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select from public.settings s where s.rules -> 'deny' @> to_jsonb(job))
$$;
/* Nhân viên sửa được công từ ngày này trở đi, null là không khoá, quản trị đặt ở rules.lock. Phải khớp với dutyOpen trong src/settings.ts. */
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
/* Nhân viên đang gọi có đọc được chấm công của mọi người không, quản trị đặt ở rules.openDuties. Điện thoại chỉ hiện công của mình nên không tải của người khác. */
create function private.sees_duties() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.role() = 'nhanvien', false) and not coalesce(private.on_phone(), false)
    and exists (select from public.settings s where s.rules -> 'openDuties' = 'true')
$$;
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
create function private.phone_days() returns trigger
language plpgsql security definer set search_path = '' as $$
declare first date := private.vn_today() - 1; last date := private.vn_today();
begin
  if not private.on_phone() then return coalesce(new, old); end if;
  if (tg_op <> 'INSERT' and old.date::date not between first and last) or (tg_op <> 'DELETE' and new.date::date not between first and last) then
    raise exception 'Trên điện thoại chỉ chấm được hôm nay và hôm qua.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
/* Hai máy cùng chấm một buổi (máy tính chấm, điện thoại chấm lúc mất mạng rồi gửi sau) thì máy gửi sau bị từ chối như khi người khác vừa sửa.
   Kiểm ở cuối lần lưu, vì đổi loại công là xoá dòng cũ và thêm dòng mới trong cùng một lần. Việc ghi luôn đi lần lượt (private.lock_writes) nên không lọt được. */
create function private.one_per_shift() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.duties d where d.id = new.id and d.person = new.person and d.date = new.date and d.shift = new.shift)
    and exists (select from public.duties d where d.person = new.person and d.date = new.date and d.shift = new.shift and d.id <> new.id) then
    raise sqlstate 'PT409' using message = 'conflict';
  end if;
  return null;
end $$;
create function private.due_dates(products jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(x ->> 'id', x ->> 'deadline'), '{}') from jsonb_array_elements(products) x
$$;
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
/* Các mốc không kể ngày xong: không được sửa mốc thì vẫn đánh dấu đã xong được. Phải khớp với undone trong src/access.ts. */
create function private.undone(milestones jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case when coalesce(m ->> 'from', '') in ('', m ->> 'plan') then m - 'done' - 'from' else m - 'done' end order by i), '[]')
  from jsonb_array_elements(milestones) with ordinality x (m, i)
$$;
/* Các sản phẩm không kể thời hạn. */
create function private.undated(products jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(x - 'deadline' order by i), '[]') from jsonb_array_elements(products) with ordinality p (x, i)
$$;
/* Không mốc nào đổi ngày xong, mốc mới thì chưa xong. Phải khớp với sameDone trong src/access.ts. */
create function private.same_done(old jsonb, new jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select not exists (select from jsonb_array_elements(new) n left join jsonb_array_elements(old) o on o ->> 'key' = n ->> 'key' where coalesce(n ->> 'done', '') <> coalesce(o ->> 'done', ''))
$$;
/* Nhân viên chỉ đổi được những phần mà vai trò của mình trong dự án cho phép, xét theo bản đang lưu. Phải khớp với mayChange trong src/access.ts. */
create function private.keep_leads() returns trigger
language plpgsql security definer set search_path = '' as $$
declare can text[]; other text[] := '{id,company,tech,sales,units,shared,viewers,rights,signed,deadline,milestones,products,industry,address,contact,phone,helpers}';
begin
  if private.role() is distinct from 'nhanvien' then return new; end if;
  can := private.rights(old.tech, old.sales, old.units, old.helpers, old.rights, private.person());
  if (new.id, new.company, new.tech, new.sales, new.units, new.shared, new.viewers, new.rights)
    is distinct from (old.id, old.company, old.tech, old.sales, old.units, old.shared, old.viewers, old.rights) then
    raise exception 'Chỉ người quản lý dự án mới đổi được tên, người phụ trách và quyền của dự án.' using errcode = '42501';
  end if;
  if not 'han' = any (can) and (new.signed is distinct from old.signed or not private.same_due(old.deadline, old.products, new.deadline, new.products)) then
    raise exception 'Bạn không được đổi ngày ký và thời hạn của dự án này.' using errcode = '42501';
  end if;
  if not 'moc' = any (can) and (private.undone(new.milestones) is distinct from private.undone(old.milestones)
    or case when 'han' = any (can) then private.undated(new.products) is distinct from private.undated(old.products) else new.products is distinct from old.products end) then
    raise exception 'Bạn không được đổi mốc và sản phẩm của dự án này.' using errcode = '42501';
  end if;
  if not 'xong' = any (can) and not private.same_done(old.milestones, new.milestones) then
    raise exception 'Bạn không được đánh dấu xong mốc của dự án này.' using errcode = '42501';
  end if;
  if not 'khach' = any (can) and (new.industry, new.address, new.contact, new.phone) is distinct from (old.industry, old.address, old.contact, old.phone) then
    raise exception 'Bạn không được đổi thông tin liên hệ khách hàng của dự án này.' using errcode = '42501';
  end if;
  if not 'hotro' = any (can) and new.helpers is distinct from old.helpers then
    raise exception 'Bạn không được đổi người hỗ trợ của dự án này.' using errcode = '42501';
  end if;
  if not 'thongtin' = any (can) and (to_jsonb(new) - other) is distinct from (to_jsonb(old) - other) then
    raise exception 'Bạn không được đổi thông tin chung của dự án này.' using errcode = '42501';
  end if;
  return new;
end $$;
create function private.check_refs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  if tg_op = 'DELETE' then
    ok := case tg_table_name
      when 'people' then not exists (select from public.projects p where private.leads(p.tech, p.sales, p.units, old.id))
      else not exists (select from public.assignments where project = old.id) end;
  elsif tg_table_name = 'projects' then
    ok := (new.tech = '' or exists (select from public.people where id = new.tech))
      and (new.sales = '' or exists (select from public.people where id = new.sales))
      and not exists (select from jsonb_array_elements(coalesce(new.units, '[]')) u, jsonb_array_elements_text(u -> 'people') x where not exists (select from public.people p where p.id = x));
  else
    ok := new.project = '' or exists (select from public.projects where id = new.project);
  end if;
  if not ok then raise exception 'Bản ghi trỏ tới mục không tồn tại.' using errcode = '23503'; end if;
  return coalesce(new, old);
end $$;

-- ---------- Lịch sử và báo có thay đổi ----------

-- Mỗi lúc chỉ một người ghi, để số thứ tự trong log đúng thứ tự hoàn tất.
create function private.lock_writes() returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7131);
  return coalesce((select max(seq) from private.log), 0);
end $$;
-- Chỉ báo là có thay đổi, không gửi nội dung. Máy nhận tự tải lại qua hàm có phân quyền.
-- Báo hỏng thì vẫn phải lưu được, máy khách còn tự hỏi lại định kỳ.
create function private.announce(event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, event, 'qlda', true);
exception when others then raise warning 'Không báo được thay đổi: %', sqlerrm;
end $$;
create function private.track() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_writes();
  insert into private.log (who, tbl, id, before, after) values ((select auth.uid()), tg_table_name, coalesce(new.id, old.id),
    case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
create function private.accounts_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.announce('accounts');
  return null;
end $$;
/* Máy chưa cập nhật gửi lên thiếu cột thì điền giá trị rỗng. */
create function private.fill_new_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}'); new.units := coalesce(new.units, '[]'); new.phase := coalesce(new.phase, ''); new.rights := coalesce(new.rights, '{}');
  elsif tg_table_name = 'trips' then new.step := coalesce(new.step, ''); new.gear := coalesce(new.gear, '[]');
  elsif tg_table_name = 'people' then new.team := coalesce(new.team, '');
  elsif tg_table_name = 'assignments' then new.work := coalesce(new.work, '');
  else new.fields := coalesce(new.fields, '[]'); new.works := coalesce(new.works, '[]'); new.marks := coalesce(new.marks, '[]'); new.jobs := coalesce(new.jobs, '[]'); new.types := coalesce(new.types, '[]'); new.rules := coalesce(new.rules, '{}'); end if;
  return new;
end $$;
create function private.viewer_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.viewer_changed (id, seq) values (new.id, private.lock_writes()) on conflict (id) do update set seq = excluded.seq;
  return null;
end $$;

-- ---------- Tài khoản ----------

/* Mỗi công ty đúng một quản trị. */
create function private.keep_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int := (select count(*) from public.accounts where role = 'admin' and active); more boolean;
begin
  if tg_op = 'UPDATE' then
    if n = 0 then raise exception 'Phải còn một tài khoản quản trị đang hoạt động.' using errcode = '23514'; end if;
    more := exists (select from after_rows a join before_rows b on b.id = a.id where a.role = 'admin' and a.active and not (b.role = 'admin' and b.active));
  else
    more := exists (select from after_rows a where a.role = 'admin' and a.active);
  end if;
  if n > 1 and more then raise exception 'Mỗi công ty chỉ có một quản trị. Dùng nút Chuyển quyền quản trị.' using errcode = '23514'; end if;
  return null;
end $$;
/* Mỗi lần cấp mật khẩu tạm: đặt hạn mới, nhớ dấu của mật khẩu đó, và đóng các phiên đang mở của người này. */
create function private.temporary_issued() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.accounts set temp_until = now() + interval '7 days' where id = new.id;
  insert into private.temporary select new.id, coalesce((select u.encrypted_password from auth.users u where u.id = new.id), '')
    on conflict (id) do update set hash = excluded.hash;
  if tg_op = 'UPDATE' then delete from auth.sessions s where s.user_id = new.id; end if;
  return null;
end $$;
/* Khoá tài khoản thì đóng luôn các phiên đang mở. */
create function private.account_locked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions s where s.user_id = new.id;
  return null;
end $$;
/* Chạy một lần trong SQL Editor để có quản trị đầu tiên. Không ai gọi được qua API. */
create function private.make_admin(email text) returns text
language plpgsql set search_path = '' as $$
declare u uuid := (select id from auth.users where auth.users.email = lower(make_admin.email));
begin
  if u is null then raise exception 'Chưa có người dùng % trong Authentication, Users.', email; end if;
  insert into public.accounts (id, username, name, role, must_change) values (u, lower(email), 'Quản trị', 'admin', false)
    on conflict (id) do update set role = 'admin', active = true;
  return 'Đã đặt làm quản trị.';
end $$;
/* Hàm accounts dùng để biết người gọi có phải quản trị không. */
create function public.my_role() returns text
language sql stable security invoker set search_path = '' as $$ select private.role() $$;
/* Đổi mật khẩu tạm xong. Người chờ nhận quyền đặt xong mật khẩu thì thành quản trị, quản trị trước bị khoá. */
create function public.password_changed() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); a public.accounts;
begin
  select * into a from public.accounts where id = me for update;
  if a.id is null or not a.must_change then return; end if;
  if a.temp_until is null or a.temp_until < now() then
    raise exception 'Mật khẩu tạm đã hết hạn. Nhờ người quản trị cấp lại.' using errcode = '42501';
  end if;
  if exists (select from private.temporary t join auth.users u on u.id = t.id where t.id = me and u.encrypted_password is not distinct from t.hash) then
    raise exception 'Bạn chưa đổi mật khẩu tạm.' using errcode = '42501';
  end if;
  update public.accounts set must_change = false, temp_until = null where id = me;
  delete from private.temporary where id = me;
  if a.heir and a.active then
    update public.accounts set heir = false, active = (id = me), role = 'admin' where id = me or (role = 'admin' and active);
  end if;
end $$;
/* Đánh dấu tài khoản vừa tạo là người sẽ nhận quyền, hàm accounts gọi. Phải vừa nhập mật khẩu trong 5 phút, để máy bỏ quên đang mở không chuyển được. */
create function public.hand_over(heir uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.accounts;
begin
  perform private.only_admin();
  if not exists (select from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]')) m
    where m ->> 'method' = 'password' and (m ->> 'timestamp')::numeric > extract(epoch from now()) - 300) then
    raise exception 'Nhập lại mật khẩu rồi chuyển quyền.' using errcode = '42501';
  end if;
  if exists (select from public.accounts x where x.heir) then raise exception 'Đang chờ một người khác nhận quyền. Hãy huỷ lời mời đó trước.' using errcode = '23514'; end if;
  select * into a from public.accounts x where x.id = hand_over.heir;
  if a.id is null or a.role = 'admin' or a.person <> '' or not a.active or not a.must_change then
    raise exception 'Quyền quản trị chỉ chuyển được sang tài khoản mới. Hãy cập nhật Gantto Admin.' using errcode = '23514';
  end if;
  update public.accounts x set heir = true where x.id = a.id;
end $$;
/* Lời mời hết tác dụng ngay. Tài khoản bị khoá chứ không xoá, lần sau mời lại đúng email đó được. */
create function public.cancel_hand_over() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.only_admin();
  update public.accounts set heir = false, active = false, role = 'admin' where heir;
end $$;

-- ---------- Tải và lưu dữ liệu ----------

create function private.trimmed_to() returns bigint
language sql stable security definer set search_path = '' as $$ select coalesce(max(t.seq), 0) from private.trimmed t $$;
create function private.latest() returns bigint
language sql stable security definer set search_path = '' as $$ select coalesce(max(seq), 0) from private.log $$;
/* Những tên mà dự án dùng để chỉ khách hàng này. */
create function private.called(c jsonb) returns text[]
language sql immutable set search_path = '' as $$ select array_remove(array[c ->> 'name', nullif(c ->> 'short', '')], null) $$;
/* Người không được xem dự án thì cũng không thấy thiết bị của chuyến đó. */
create function private.hidden_trips() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('title', p.company, 'place', '', 'works', '[]'::jsonb, 'gear', '[]'::jsonb,
      'people', (select coalesce(jsonb_agg(jsonb_build_object('person', x.v ->> 'person', 'role', '') order by x.n), '[]') from jsonb_array_elements(t.people) with ordinality x(v, n))) order by t.id), '[]')
  from public.trips t join public.projects p on p.id = t.project
  where private.role() = 'nhanvien' and t.project not in (select private.my_projects())
$$;
create function private.changed(since bigint) returns table (tbl text, id text)
language sql stable security definer set search_path = '' as $$ select distinct l.tbl, l.id from private.log l where l.seq > since $$;
create function private.shows(p jsonb, me text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((p ->> 'shared')::boolean, false) or private.leads(p ->> 'tech', p ->> 'sales', p -> 'units', me)
    or coalesce(p -> 'viewers' ? me, false) or coalesce(p -> 'helpers' ? me, false)
$$;
create function private.on_trip(t jsonb, me text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(me is not null and t -> 'people' @> jsonb_build_array(jsonb_build_object('person', me)), false)
$$;
/* Quyền xem của người gọi có thể đã đổi sau phiên bản này thì máy đó tải lại toàn bộ, để mất ngay những gì không còn được xem. */
create function private.view_moved(since bigint) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person();
begin
  return exists (select from private.viewer_changed v where v.id = (select auth.uid()) and since <= v.seq)
    or exists (select from private.log l where l.seq > since and case l.tbl
      -- Dự án mới thêm hay vừa xoá thì chưa có, hoặc không còn, dòng nào khác đi kèm mà không nằm trong log.
      when 'projects' then l.before is not null and l.after is not null and (private.shows(l.before, me) <> private.shows(l.after, me)
        -- Chuyến đi của dự án không được xem vẫn hiện tên dự án, xem hidden_trips().
        or (l.before -> 'company' is distinct from l.after -> 'company' and l.id not in (select private.my_projects())))
      when 'assignments' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
        and (l.before ->> 'person', l.before ->> 'project') is distinct from (l.after ->> 'person', l.after ->> 'project')
      when 'trips' then (private.on_trip(l.before, me) or private.on_trip(l.after, me))
        and (private.on_trip(l.before, me), l.before ->> 'project') is distinct from (private.on_trip(l.after, me), l.after ->> 'project')
      -- Quản trị vừa bật hoặc tắt việc xem chấm công của nhau.
      when 'settings' then coalesce(l.before -> 'rules' -> 'openDuties', 'false') is distinct from coalesce(l.after -> 'rules' -> 'openDuties', 'false')
      else false end);
end $$;
/* Đang cho xem chấm công của nhau thì nhắc tới mọi buổi vừa đổi. */
create function private.changed_for_me(since bigint) returns table (tbl text, id text)
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person(); mine text[]; named text[]; renamed text[]; every_duty boolean := private.sees_duties();
begin
  mine := array(select private.my_projects() union
    select l.id from private.log l where l.seq > since and l.tbl = 'projects' and (private.shows(l.before, me) or private.shows(l.after, me)));
  -- Tên khách hàng của những dự án đó, và riêng những tên vừa đổi: khách hàng ấy có thể vừa hiện ra hoặc không còn được xem.
  renamed := array(select n.name from private.log l cross join lateral (values (l.before ->> 'company'), (l.after ->> 'company')) n (name)
    where l.seq > since and l.tbl = 'projects' and l.id = any (mine) and n.name is not null and l.before -> 'company' is distinct from l.after -> 'company');
  named := renamed || array(select p.company from public.projects p where p.id = any (mine));
  return query select 'customers', c.id from public.customers c where private.called(to_jsonb(c)) && renamed
    union select distinct l.tbl, l.id from private.log l where l.seq > since and case l.tbl
    when 'people' then true when 'settings' then true when 'trips' then true
    when 'projects' then l.id = any (mine)
    when 'assignments' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
      or coalesce(l.before ->> 'project' = any (mine), false) or coalesce(l.after ->> 'project' = any (mine), false)
    when 'duties' then every_duty or coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
    when 'customers' then private.called(l.before) && named or private.called(l.after) && named
    else false end;
end $$;
/* Máy khách hỏi định kỳ, thấy số mới hơn thì mới tải. */
create function public.version() returns bigint
language plpgsql stable security invoker set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return private.latest();
end $$;
create function public.pull(since bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v bigint := private.latest(); boss boolean := private.manages();
  t text; list jsonb; ids text[]; touched jsonb := '[]'; out jsonb := '{}';
  whole boolean := since is null or since > v or v - since > 2000 or since < private.trimmed_to();
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  if not whole and not boss then whole := private.view_moved(since); end if;
  if not whole then
    if boss then select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed(since) c;
    else select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed_for_me(since) c; end if;
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] loop
    if whole then
      execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t) into list;
      if t = 'trips' then list := list || private.hidden_trips(); end if;
    else
      ids := array(select e ->> 1 from jsonb_array_elements(touched) e where e ->> 0 = t);
      list := '[]';
      if cardinality(ids) > 0 then
        execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x where x.id = any ($1)', t) into list using ids;
        if t = 'trips' then list := list || (select coalesce(jsonb_agg(h order by h ->> 'id'), '[]') from jsonb_array_elements(private.hidden_trips()) h where h ->> 'id' = any (ids)); end if;
      end if;
    end if;
    out := out || jsonb_build_object(t, list);
  end loop;
  return jsonb_build_object('seq', v, 'whole', whole, 'rows', out, 'touched', touched);
end $$;
create function public.save(changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  first bigint; c record; cur jsonb; nxt jsonb; k text; cols text; n int;
  saved jsonb[] := '{}'; -- mảng Postgres, vì nối dài một jsonb lớn rất chậm khi nhập cả file Excel
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  first := private.lock_writes();
  -- Thêm và sửa theo thứ tự people, projects, assignments, duties, trips, groups, settings, customers; xoá theo thứ tự ngược lại.
  for c in
    select r.tbl, r.id, nullif(r.b, 'null') as b, nullif(r.a, 'null') as a, r.pos from (
      select value ->> 'table' as tbl, value ->> 'id' as id, value -> 'before' as b, value -> 'after' as a,
        array_position(array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'], value ->> 'table') as pos
      from jsonb_array_elements(changes)) r
    order by nullif(r.a, 'null') is null, case when nullif(r.a, 'null') is null then -r.pos else r.pos end
  loop
    if c.pos is null or c.id is null or (c.a is null and c.b is null) or (c.a is not null and c.a ->> 'id' is distinct from c.id) then
      raise exception 'Thay đổi không hợp lệ.' using errcode = '22023';
    end if;
    execute format('select to_jsonb(x) from public.%I x where x.id = $1', c.tbl) into cur using c.id;
    continue when cur is not distinct from c.a;
    if (c.b is null) <> (cur is null) then raise sqlstate 'PT409' using message = 'conflict'; end if;
    if c.a is null then
      if cur || c.b <> cur then raise sqlstate 'PT409' using message = 'conflict'; end if;
      execute format('delete from public.%I x where x.id = $1', c.tbl) using c.id;
      nxt := null;
    elsif c.b is null then
      execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', c.tbl, c.tbl) using c.a;
      nxt := c.a;
    else
      nxt := cur;
      for k in select jsonb_object_keys(c.b || c.a) loop
        continue when c.b -> k is not distinct from c.a -> k or cur -> k is not distinct from c.a -> k;
        if cur -> k is distinct from c.b -> k then raise sqlstate 'PT409' using message = 'conflict'; end if;
        nxt := nxt || jsonb_build_object(k, c.a -> k);
      end loop;
      continue when nxt = cur;
      select string_agg(format('%I', attname), ', ' order by attnum) into cols from pg_catalog.pg_attribute
        where attrelid = format('public.%I', c.tbl)::regclass and attnum > 0 and not attisdropped;
      execute format('update public.%I x set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where x.id = $2', c.tbl, cols, cols, c.tbl)
        using nxt, c.id;
    end if;
    -- RLS không báo lỗi khi sửa hoặc xoá dòng không được phép, chỉ không đụng tới dòng nào.
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Bạn không có quyền sửa mục này.' using errcode = '42501'; end if;
    saved := array_append(saved, jsonb_build_object('table', c.tbl, 'id', c.id, 'before', cur, 'after', nxt));
  end loop;
  set constraints public.one_per_shift immediate; -- buổi bị chấm hai lần thì báo ngay ở đây, như khi người khác vừa sửa
  if cardinality(saved) > 0 then perform private.announce('db'); end if;
  return jsonb_build_object('from', first, 'seq', private.lock_writes(), 'saved', to_jsonb(saved));
end $$;
create function public.board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare everything boolean := private.manages();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object('seq', private.latest(),
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'type', p.type, 'status', p.status, 'tech', p.tech,
        'sales', p.sales, 'signed', p.signed, 'deadline', p.deadline, 'milestones', p.milestones, 'products', p.products) order by p.id), '[]')
      from public.projects p where everything or p.id in (select private.my_projects())),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from public.assignments a
      where everything or a.person = private.person() or a.project in (select private.my_projects())),
    'trips', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.trips t
      where everything or t.project = '' or t.project in (select private.my_projects())) || private.hidden_trips());
end $$;
create function public.surveys() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return (with types as (select x ->> 'key' as key, x ->> 'mark' as mark from public.settings s, jsonb_array_elements(s.steps) x)
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'tech', p.tech, 'helpers', p.helpers, 'units', private.site_units(p.units), 'milestones', l.list) order by p.id), '[]')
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

-- ---------- Thông báo trong ứng dụng ----------

create function private.dates_of(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('deadline', coalesce(p ->> 'deadline', ''), 'milestones', coalesce(p -> 'milestones', '[]'), 'products', coalesce(p -> 'products', '[]'))
$$;
create function public.notices() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me text := private.person();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'seen', coalesce((select s.seq from private.seen s where s.id = (select auth.uid())), 0),
    'list', (select coalesce(jsonb_agg(to_jsonb(n) order by n.seq desc), '[]') from (
      select x.seq, x.at, coalesce(a.name, '') as who, x.id as project, x.added,
        case when not x.added then private.dates_of(x.before) end as before, case when not x.added then private.dates_of(x.after) end as after
      from (
        select l.*, not (private.leads(l.before ->> 'tech', l.before ->> 'sales', l.before -> 'units', me) or coalesce(l.before -> 'helpers' ? me, false)) as added
        from private.log l join public.projects p on p.id = l.id
        where l.tbl = 'projects' and l.at > now() - interval '30 days' and l.who is distinct from (select auth.uid()) and l.after is not null
          and (private.leads(p.tech, p.sales, p.units, me) or p.helpers ? me)
          and (private.leads(l.after ->> 'tech', l.after ->> 'sales', l.after -> 'units', me) or coalesce(l.after -> 'helpers' ? me, false))
      ) x left join public.accounts a on a.id = x.who
      where x.added or private.dates_of(x.before) is distinct from private.dates_of(x.after)
      order by x.seq desc limit 300) n));
end $$;
create function public.seen(upto bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  insert into private.seen (id, seq) values ((select auth.uid()), least(upto, private.latest()))
    on conflict (id) do update set seq = greatest(seen.seq, excluded.seq);
end $$;

-- ---------- Sao lưu và dung lượng ----------

create function private.snapshot(wanted text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint := private.lock_writes(); made bigint;
begin
  if wanted = 'auto' and v = (select s.seq from private.snapshots s order by s.id desc limit 1) then return null; end if;
  insert into private.snapshots (kind, seq, data) values (wanted, v, jsonb_build_object('version', 2,
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.projects x),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.assignments x),
    'duties', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.duties x),
    'trips', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.trips x),
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'groups', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.groups x),
    'customers', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.customers x))) returning id into made;
  delete from private.snapshots s where (wanted = 'auto') = (s.kind = 'auto') and s.id not in (
    select k.id from private.snapshots k where (wanted = 'auto') = (k.kind = 'auto') order by k.id desc limit case when wanted = 'auto' then 30 else 20 end);
  return made;
end $$;
create function public.snapshots() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'at', s.at, 'kind', s.kind,
    'projects', jsonb_array_length(s.data -> 'projects'), 'people', jsonb_array_length(s.data -> 'people')) order by s.id desc), '[]') from private.snapshots s);
end $$;
create function public.take_snapshot(before boolean default false) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  perform private.only_admin();
  return private.snapshot(case when before then 'before' else 'manual' end);
end $$;
create function public.read_snapshot(wanted bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_admin();
  return (select s.data from private.snapshots s where s.id = wanted);
end $$;
/* Người quản lý dự án cũng cần, vì máy của họ có thể là máy tự lưu file sao lưu mỗi ngày. */
create function public.backup_key() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.manages() then raise exception 'Bạn không có quyền sao lưu.' using errcode = '42501'; end if;
  return (select jsonb_build_object('pub', k.pub, 'wrapped', k.wrapped) from private.backup_key k);
end $$;
/* Đặt khoá lần đầu thì không hỏi lại, đổi khoá đang có thì phải vừa nhập mật khẩu. */
create function public.set_backup_key(pub text, wrapped text) returns void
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
/* Danh sách tài khoản đi kèm file sao lưu, để tạo lại công ty thì mời lại được đúng người. Không có mật khẩu. */
create function public.backup_accounts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.manages() then raise exception 'Bạn không có quyền sao lưu.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('username', a.username, 'name', a.name, 'role', a.role, 'person', coalesce(a.person, '')) order by a.name), '[]')
    from public.accounts a where a.active);
end $$;
create function public.storage_use() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare total bigint := pg_catalog.pg_database_size(pg_catalog.current_database()); parts jsonb; used bigint;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới xem được dung lượng.' using errcode = '42501'; end if;
  select jsonb_object_agg(g.part, g.size), sum(g.size) into parts, used from (
    select t.part, sum(pg_catalog.pg_total_relation_size(t.tbl::regclass))::bigint as size
    from (values ('projects', 'public.projects'), ('projects', 'public.assignments'), ('projects', 'public.trips'), ('projects', 'public.customers'),
      ('duties', 'public.duties'), ('history', 'private.log'), ('snapshots', 'private.snapshots')) t (part, tbl)
    group by t.part) g;
  return jsonb_build_object('total', total, 'quota', (select q.bytes from private.quota q), 'parts', parts || jsonb_build_object('other', greatest(total - used, 0)));
end $$;
create function public.set_quota(bytes bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới đổi được mức dung lượng.' using errcode = '42501'; end if;
  insert into private.quota (bytes) values (set_quota.bytes) on conflict (one) do update set bytes = excluded.bytes;
end $$;

-- ---------- Hồ sơ dự án ----------

/* Chỉ quản trị, trên đúng máy đang được chọn làm máy lưu hồ sơ. */
create function private.need_hub(device text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới làm được việc này.' using errcode = '42501'; end if;
  if not exists (select from private.hub h where h.device = need_hub.device) then
    raise exception 'Máy này không còn là máy lưu hồ sơ.' using errcode = '42501';
  end if;
end $$;
/* Danh sách hồ sơ của những dự án người gọi được xem. File chưa gửi xong thì chỉ người gửi và quản lý thấy. */
create function public.files() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_account();
  return jsonb_build_object(
    'hub', (select jsonb_build_object('name', h.name, 'on', h.seen > now() - interval '3 minutes', 'device', case when private.role() = 'admin' then h.device else '' end) from private.hub h),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'project', f.project, 'kind', f.kind, 'name', f.name, 'size', f.size, 'ready', f.ready,
        'who', f.who, 'mine', f.sender is not distinct from (select auth.uid()), 'at', f.at, 'path', case when private.role() = 'admin' then f.path else '' end) order by f.at desc), '[]')
      from private.files f
      where (private.manages() or f.project in (select private.my_projects())) and (f.ready or private.manages() or f.sender = (select auth.uid()))));
end $$;
create function public.offer_file(project text, name text, size bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  if not exists (select from public.projects p where p.id = offer_file.project
    and (private.manages() or (private.role() = 'nhanvien' and 'hoso' = any (private.rights(p.tech, p.sales, p.units, p.helpers, p.rights, private.person()))))) then
    raise exception 'Bạn không được nộp hồ sơ cho dự án này.' using errcode = '42501';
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
/* Gắn một file có sẵn trên máy lưu hồ sơ vào dự án. */
create function public.link_file(device text, project text, name text, size bigint, path text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  perform private.need_hub(link_file.device);
  if not exists (select from public.projects p where p.id = link_file.project) or link_file.path = '' then
    raise exception 'Dự án không còn.' using errcode = '22023';
  end if;
  insert into private.files (project, kind, name, size, path, device, ready, sender, who) values (link_file.project, 'cu', link_file.name, link_file.size, link_file.path, link_file.device, true, (select auth.uid()),
    (select a.name from public.accounts a where a.id = (select auth.uid()))) returning id into made;
  perform private.announce('ho-so');
  return made;
end $$;
/* Chỉ gỡ khỏi danh sách, file trên máy lưu hồ sơ vẫn còn. Người gửi chỉ gỡ được file chưa gửi xong của mình. */
create function public.drop_file(file uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_account();
  delete from private.files f where f.id = drop_file.file and (private.manages() or (f.sender = (select auth.uid()) and not f.ready));
  if not found then raise exception 'Bạn không gỡ được file này.' using errcode = '42501'; end if;
  perform private.announce('ho-so');
end $$;
create function public.set_hub(device text, name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới chọn được máy lưu hồ sơ.' using errcode = '42501'; end if;
  insert into private.hub (device, name) values (set_hub.device, set_hub.name)
    on conflict (one) do update set device = excluded.device, name = excluded.name, seen = now();
  perform private.announce('ho-so');
end $$;
/* Máy khách gọi. Quyền được xét ngay lúc này, nên máy lưu hồ sơ chỉ việc làm theo. */
create function public.call_hub(file uuid, op text, offer text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f private.files; made uuid;
begin
  perform private.need_account();
  select * into f from private.files x where x.id = call_hub.file;
  if f.id is null then raise exception 'File không còn trong danh sách.' using errcode = '22023'; end if;
  if not private.sees_project(f.project) or (not f.ready and f.sender is distinct from (select auth.uid())) then
    raise exception 'Bạn không được xem hồ sơ của dự án này.' using errcode = '42501';
  end if;
  if call_hub.op is distinct from (case when f.ready then 'tai' else 'gui' end) then raise exception 'File này đã gửi xong hoặc chưa gửi xong.' using errcode = '22023'; end if;
  delete from private.calls c where c.at < now() - interval '10 minutes' or (c.who = (select auth.uid()) and c.file = f.id);
  insert into private.calls (who, file, op, offer) values ((select auth.uid()), f.id, call_hub.op, call_hub.offer) returning id into made;
  perform private.announce('goi');
  return made;
end $$;
create function public.call_answer(call uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_account();
  return (select c.answer from private.calls c where c.id = call_answer.call and c.who = (select auth.uid()));
end $$;
/* Máy lưu hồ sơ báo còn bật và lấy các cuộc gọi đang chờ. Trả null khi máy khác đã được chọn thay. */
create function public.hub_calls(device text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới làm được việc này.' using errcode = '42501'; end if;
  if not exists (select from private.hub h where h.device = hub_calls.device) then return null; end if;
  -- Vừa bật lại thì báo để các máy đang chờ gửi ngay.
  if exists (select from private.hub h where h.seen < now() - interval '3 minutes') then perform private.announce('ho-so'); end if;
  update private.hub h set seen = now() where h.seen < now() - interval '30 seconds';
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'op', c.op, 'offer', c.offer, 'file', f.id, 'name', f.name, 'size', f.size, 'path', f.path, 'here', f.device = hub_calls.device,
      'project', f.project, 'company', coalesce((select p.company from public.projects p where p.id = f.project), '')) order by c.at), '[]')
    from private.calls c join private.files f on f.id = c.file
    where c.answer is null and c.at > now() - interval '2 minutes' and f.ready = (c.op = 'tai'));
end $$;
create function public.answer_call(device text, call uuid, answer text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_hub(answer_call.device);
  update private.calls c set answer = answer_call.answer where c.id = answer_call.call and c.answer is null;
  perform private.announce('goi');
end $$;
create function public.file_done(device text, file uuid, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_hub(file_done.device);
  if length(file_done.path) not between 1 and 4000 then raise exception 'Đường dẫn không hợp lệ.' using errcode = '22023'; end if;
  update private.files f set ready = true, path = file_done.path, device = file_done.device, at = now() where f.id = file_done.file and not f.ready;
  if not found then raise exception 'File không còn trong danh sách.' using errcode = '22023'; end if;
  perform private.announce('ho-so');
end $$;

-- ---------- Chuyển lịch sử sang máy lưu hồ sơ ----------
-- Lịch sử chỉ bị xoá khi máy lưu hồ sơ gọi history_trim(), sau khi database tự đối chiếu gói đã ghi trên máy đó với dữ liệu đang có.

/* Chỉ chuyển những dòng trước mốc này. Thông báo đọc 30 ngày gần nhất nên giữ lại 35 ngày.
   Dòng mới nhất của cả sổ là phiên bản dữ liệu hiện tại, luôn phải còn. */
create function private.history_cut() returns bigint
language sql stable security definer set search_path = '' as $$
  select least(private.latest(), (select min(l.seq) from private.log l where l.at > now() - interval '35 days'))
$$;
/* Chữ y hệt nhau mỗi lần gọi nếu dữ liệu không đổi, để so bằng mã băm. Ứng dụng giữ nguyên chữ này, không đọc ra ghi lại. */
create function private.history_text(upto bigint) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('seq', l.seq, 'at', extract(epoch from l.at), 'who', l.who, 'tbl', l.tbl, 'id', l.id, 'before', l.before, 'after', l.after) order by l.seq), '[]')::text
  from private.log l where l.seq <= upto
$$;
create function private.sha(v text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(v, 'UTF8')), 'hex') $$;
/* Lịch sử còn ở đây bao nhiêu, bao nhiêu đủ cũ để chuyển, đã chuyển được những gì. */
create function public.history_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare cut bigint := private.history_cut();
begin
  perform private.only_admin();
  return (select jsonb_build_object('live', coalesce(sum(pg_catalog.pg_column_size(l.*)), 0)::bigint,
      'ready', coalesce(sum(pg_catalog.pg_column_size(l.*)) filter (where l.seq < cut), 0)::bigint, 'waiting', count(*) filter (where l.seq < cut)) from private.log l)
    || (select jsonb_build_object('moved', coalesce(sum(p.rows), 0)::bigint, 'size', coalesce(sum(p.size), 0)::bigint, 'since', min(p.since), 'until', max(p.until), 'at', max(p.at)) from private.packs p);
end $$;
/* Đoạn lịch sử cũ nhất chưa chuyển, hoặc null. Khoảng 2 MB một lần để không lần gọi nào lâu. */
create function public.history_next(device text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cut bigint := private.history_cut(); top bigint; body text;
begin
  perform private.need_hub(history_next.device);
  select max(x.seq) into top from (
    select l.seq, row_number() over (order by l.seq) as n, sum(pg_catalog.pg_column_size(l.*)) over (order by l.seq) as size
    from (select * from private.log k where k.seq < cut order by k.seq limit 5000) l) x where x.n = 1 or x.size <= 2000000;
  if top is null then return null; end if;
  body := private.history_text(top);
  return (select jsonb_build_object('first', min(l.seq), 'last', top, 'since', min(l.at), 'until', max(l.at), 'rows', count(*)) from private.log l where l.seq <= top)
    || jsonb_build_object('text', body, 'sha', private.sha(body));
end $$;
/* Gói đã nằm trên máy lưu hồ sơ, đọc lại đúng, và có thêm một bản sao. Database tự tính lại mã băm từ dữ liệu của mình, khớp mới xoá.
   Gọi lại vì mất mạng giữa chừng thì không xoá thêm gì. */
create function public.history_trim(device text, last bigint, sha text, size bigint, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_hub(history_trim.device);
  perform private.lock_writes();
  if exists (select from private.packs p where p.last = history_trim.last and p.sha = history_trim.sha) then return; end if;
  if history_trim.last is null or history_trim.last >= private.history_cut() then raise exception 'Đoạn lịch sử này còn mới, chưa chuyển được.' using errcode = '22023'; end if;
  if length(history_trim.path) not between 1 and 4000 or history_trim.size <= 0 then raise exception 'Đường dẫn không hợp lệ.' using errcode = '22023'; end if;
  if not exists (select from private.log l where l.seq = history_trim.last) or private.sha(private.history_text(history_trim.last)) is distinct from history_trim.sha then
    raise exception 'Gói lịch sử không khớp với dữ liệu. Hãy thử lại.' using errcode = '22023';
  end if;
  insert into private.packs (first, last, since, until, rows, sha, size, device, path)
    select min(l.seq), max(l.seq), min(l.at), max(l.at), count(*), history_trim.sha, history_trim.size, history_trim.device, history_trim.path from private.log l where l.seq <= history_trim.last;
  delete from private.log l where l.seq <= history_trim.last;
  insert into private.trimmed (seq) values (history_trim.last) on conflict (one) do update set seq = greatest(trimmed.seq, excluded.seq);
end $$;

-- ---------- Bản web trên điện thoại ----------
-- Vào bằng mã QR hiện trong Gantto, không dùng mật khẩu.

/* Điện thoại chỉ để xem, chặn ở database chứ không chỉ ở giao diện. */
create function private.no_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.on_phone() then raise exception 'Bản web trên điện thoại chỉ để xem.' using errcode = '42501'; end if;
  return null;
end $$;
/* Phiên điện thoại vẫn gọi thẳng được máy chủ đăng nhập để đặt mật khẩu mới, rồi vào lại với đủ quyền. Còn điện thoại đang nối thì mật khẩu và email không đổi được:
   Gantto ở máy tính gỡ hết điện thoại trước rồi mới đổi. Quản trị cấp lại mật khẩu thì phiên cũ đã bị đóng từ bước khoá. */
create function private.keep_login() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (to_jsonb(new) -> 'encrypted_password', to_jsonb(new) -> 'email', to_jsonb(new) -> 'email_change', to_jsonb(new) -> 'phone', to_jsonb(new) -> 'phone_change')
      is distinct from (to_jsonb(old) -> 'encrypted_password', to_jsonb(old) -> 'email', to_jsonb(old) -> 'email_change', to_jsonb(old) -> 'phone', to_jsonb(old) -> 'phone_change')
    and exists (select from private.phone_sessions(new.id)) then raise exception 'Gỡ các điện thoại đã nối rồi mới đổi được mật khẩu.' using errcode = '42501'; end if;
  return new;
end $$;
create function private.phone_sessions(account uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from auth.sessions s join auth.mfa_amr_claims c on c.session_id = s.id where s.user_id = account
  group by s.id having not bool_or(c.authentication_method = 'password')
$$;
create function public.drop_phones() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.on_phone() then raise exception 'Chỉ gỡ được từ Gantto trên máy tính.' using errcode = '42501'; end if;
  delete from private.pairings p where p.account = (select auth.uid());
  delete from private.phones p where p.account = (select auth.uid());
  delete from auth.sessions s where s.id in (select private.phone_sessions((select auth.uid())));
end $$;
create function public.site_address() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return coalesce((select s.url from private.site s), '');
end $$;
create function public.set_site_address(url text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới đổi được địa chỉ bản web.' using errcode = '42501'; end if;
  if set_site_address.url = '' then delete from private.site where one;
  else insert into private.site (url) values (set_site_address.url) on conflict (one) do update set url = excluded.url; end if;
end $$;
-- Trên Gantto ở máy tính.
create function private.may_pair() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(private.role(), 'admin') = 'admin' or private.on_phone() then raise exception 'Tài khoản này không nối được điện thoại.' using errcode = '42501'; end if;
end $$;
create function public.pair_start(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  perform private.may_pair();
  if length(pair_start.code) < 40 or length(pair_start.code) > 100 then raise exception 'Mã không hợp lệ.' using errcode = '22023'; end if;
  delete from private.pairings p where p.account = (select auth.uid()) or p.at < now() - interval '3 minutes';
  insert into private.pairings (account, code) values ((select auth.uid()), private.hash(pair_start.code)) returning id into made;
  return made;
end $$;
/* null là mã đã hết hạn, đã dùng hoặc bị huỷ. */
create function public.pair_state(pair uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.may_pair();
  return (select jsonb_build_object('device', p.device, 'number', p.number, 'allowed', p.allowed) from private.pairings p
    where p.id = pair and p.account = (select auth.uid()) and p.at > now() - interval '3 minutes');
end $$;
/* `number` là số người dùng đang thấy, để không xác nhận nhầm máy khác. */
create function public.pair_answer(pair uuid, number text, allow boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.may_pair();
  if not allow then delete from private.pairings p where p.id = pair and p.account = (select auth.uid()); return; end if;
  update private.pairings p set allowed = true where p.id = pair and p.account = (select auth.uid()) and p.phone is not null and p.number = pair_answer.number and p.at > now() - interval '3 minutes';
  if not found then raise exception 'Mã đã hết hạn. Tạo mã mới rồi quét lại.' using errcode = '23514'; end if;
end $$;
create function public.my_phones() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.may_pair();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'device', p.device, 'at', p.at) order by p.at desc), '[]')
    from private.phones p join auth.sessions s on s.id = p.session where p.account = (select auth.uid()));
end $$;
create function public.drop_phone(phone uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare gone uuid;
begin
  perform private.may_pair();
  delete from private.phones p where p.id = drop_phone.phone and p.account = (select auth.uid()) returning p.session into gone;
  delete from auth.sessions s where s.id = gone and s.user_id = (select auth.uid());
end $$;
-- Từ điện thoại, qua hàm accounts vì lúc này chưa đăng nhập.

/* Máy quét đầu tiên giữ mã, máy sau không chen vào được. Trả về số để người dùng so với màn hình máy tính. */
create function public.pair_scan(code text, phone text, device text) returns text
language plpgsql security definer set search_path = '' as $$
declare shown text;
begin
  update private.pairings p set phone = private.hash(pair_scan.phone), device = left(pair_scan.device, 60),
      number = case when p.number = '' then (100 + floor(random() * 900))::int::text else p.number end
    where p.code = private.hash(pair_scan.code) and p.at > now() - interval '3 minutes' and (p.phone is null or p.phone = private.hash(pair_scan.phone))
    returning p.number into shown;
  return shown;
end $$;
/* Đã xác nhận thì trả về tài khoản, đúng một lần. */
create function public.pair_claim(code text, phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p private.pairings; email text;
begin
  select * into p from private.pairings x where x.code = private.hash(pair_claim.code) and x.phone = private.hash(pair_claim.phone) and x.at > now() - interval '3 minutes' for update;
  if p.id is null then return jsonb_build_object('state', 'gone'); end if;
  if not p.allowed then return jsonb_build_object('state', 'wait'); end if;
  delete from private.pairings x where x.id = p.id;
  select a.username into email from public.accounts a where a.id = p.account and a.active and not a.must_change and a.role <> 'admin';
  if email is null then return jsonb_build_object('state', 'gone'); end if;
  -- Dòng cũ của điện thoại đã thoát hoặc chưa từng vào thì dọn luôn.
  delete from private.phones x where x.account = p.account and x.at < now() - interval '5 minutes' and not exists (select from auth.sessions s where s.id = x.session);
  insert into private.phones (account, device, phone) values (p.account, p.device, p.phone);
  return jsonb_build_object('state', 'in', 'email', email);
end $$;
/* Điện thoại vừa mở phiên thì nhận chỗ của mình. Trước đó phiên này chưa đọc được gì. */
create function public.phone_ready(phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare mine text := (select auth.jwt()) ->> 'session_id';
begin
  update private.phones p set session = mine::uuid where p.account = (select auth.uid()) and p.phone = private.hash(phone_ready.phone)
    and (p.session is null or p.session::text = mine) and p.at > now() - interval '5 minutes';
  if not found then raise exception 'Điện thoại này chưa được xác nhận.' using errcode = '42501'; end if;
end $$;

-- ---------- Thông báo đẩy ----------
-- Hàm push trên Supabase chạy mỗi 15 phút (pg_cron, cài lúc Gantto Admin bật thông báo, xem src/install.ts).

/* Điện thoại đang gọi, chỉ khi phiên này đúng là phiên đã nối bằng mã QR và tài khoản gắn với một người trong Nhân sự. */
create function private.my_phone() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from private.phones p
  where private.on_phone() and private.person() is not null and p.account = (select auth.uid()) and p.session::text = (select auth.jwt()) ->> 'session_id'
$$;
create function private.need_phone() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare mine uuid := private.my_phone();
begin
  if mine is null then raise exception 'Chỉ điện thoại đã nối bằng mã QR, của tài khoản gắn với một người trong Nhân sự, mới nhận được thông báo.' using errcode = '42501'; end if;
  return mine;
end $$;
/* Rỗng là quản trị chưa bật thông báo đẩy. */
create function public.push_key() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return coalesce((select k.public from private.push_key k), '');
end $$;
/* Bật, hoặc đổi giờ báo. Thay đổi cũ không được báo lại. */
create function public.push_join(endpoint text, p256dh text, auth text, morning int, remind boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare mine uuid := private.need_phone();
begin
  if not exists (select from private.push_key) then raise exception 'Người quản trị chưa bật thông báo đẩy.' using errcode = '55000'; end if;
  delete from private.push_subs s where s.endpoint = push_join.endpoint and s.phone <> mine;
  insert into private.push_subs (phone, endpoint, p256dh, auth, morning, remind, seq)
    values (mine, push_join.endpoint, push_join.p256dh, push_join.auth, push_join.morning, push_join.remind, private.latest())
    on conflict (phone) do update set endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, morning = excluded.morning, remind = excluded.remind;
end $$;
create function public.push_leave() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_subs s where s.phone = private.need_phone();
end $$;
/* Đăng ký của điện thoại này, null là chưa bật. */
create function public.push_mine() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select jsonb_build_object('endpoint', s.endpoint, 'morning', s.morning, 'remind', s.remind) from private.push_subs s where s.phone = private.need_phone());
end $$;
/* Gửi thử về chính điện thoại này: hàm push gọi bằng phiên của điện thoại, nên chỉ lấy được đăng ký của chính nó. 20 giây một lần. */
create function public.push_test() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare mine uuid := private.need_phone(); t jsonb;
begin
  update private.push_subs s set tried_at = now() where s.phone = mine and (s.tried_at is null or s.tried_at < now() - interval '20 seconds')
    returning jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth) into t;
  if t is null then raise exception 'Chưa bật thông báo, hoặc vừa gửi thử. Đợi một lát rồi thử lại.' using errcode = '55000'; end if;
  return t;
end $$;
create function private.push_notices(account uuid, me text, since bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(n) order by n.seq), '[]') from (
    select x.seq, x.at, coalesce(a.name, '') as who, x.id as project, x.added,
      case when not x.added then private.dates_of(x.before) end as before, case when not x.added then private.dates_of(x.after) end as after
    from (
      select l.*, not (private.leads(l.before ->> 'tech', l.before ->> 'sales', l.before -> 'units', me) or coalesce(l.before -> 'helpers' ? me, false)) as added
      from private.log l join public.projects p on p.id = l.id
      where l.tbl = 'projects' and l.seq > since and l.at > now() - interval '3 days' and l.who is distinct from account and l.after is not null
        and (private.leads(p.tech, p.sales, p.units, me) or p.helpers ? me)
        and (private.leads(l.after ->> 'tech', l.after ->> 'sales', l.after -> 'units', me) or coalesce(l.after -> 'helpers' ? me, false))
    ) x left join public.accounts a on a.id = x.who
    where x.added or private.dates_of(x.before) is distinct from private.dates_of(x.after)
    order by x.seq desc limit 50) n
$$;
/* Chuyến công tác người này vừa được thêm vào, sau `since`. */
create function private.push_trips(account uuid, me text, since bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('seq', l.seq, 'id', l.id) order by l.seq), '[]') from private.log l
  where l.tbl = 'trips' and l.seq > since and l.at > now() - interval '3 days' and l.who is distinct from account
    and l.after -> 'people' @> jsonb_build_array(jsonb_build_object('person', me))
    and not coalesce(l.before -> 'people' @> jsonb_build_array(jsonb_build_object('person', me)), false)
$$;
/* Mọi thứ hàm push cần cho một lượt: đăng ký còn dùng được, thay đổi của từng người, và dữ liệu để tính mốc sắp đến hạn. */
create function public.push_work() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_subs s where not exists (select from private.phones p join auth.sessions x on x.id = p.session where p.id = s.phone);
  return jsonb_build_object('key', coalesce((select k.public from private.push_key k), ''), 'site', coalesce((select x.url from private.site x), ''), 'seq', private.latest(),
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'morning', s.morning, 'remind', s.remind,
        'seq', s.seq, 'day', s.day, 'count', s.count, 'morning_on', s.morning_on, 'evening_on', s.evening_on, 'remind_on', s.remind_on, 'last_at', s.last_at, 'person', a.person,
        'notices', private.push_notices(a.id, a.person, s.seq), 'trips', private.push_trips(a.id, a.person, s.seq))), '[]')
      from private.push_subs s join private.phones p on p.id = s.phone join public.accounts a on a.id = p.account
      where a.active and not a.must_change and a.role in ('nhanvien', 'dieuphoi') and a.person <> ''),
    'db', jsonb_build_object('version', 2,
      'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
      'projects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.projects x),
      'assignments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.assignments x where x.date >= (private.vn_today() - 60)::text),
      'duties', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.duties x where x.date = private.vn_today()::text),
      'trips', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.trips x),
      'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
      'groups', '[]'::jsonb, 'customers', '[]'::jsonb));
end $$;
/* Ghi lại đã báo tới đâu. `gone` là trình duyệt đã huỷ đăng ký. */
create function public.push_done(results jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  for r in select value from jsonb_array_elements(results) loop
    if (r ->> 'gone')::boolean then delete from private.push_subs s where s.id = (r ->> 'id')::uuid; continue; end if;
    update private.push_subs s set seq = greatest(s.seq, (r ->> 'seq')::bigint), day = (r ->> 'day')::date, count = (r ->> 'count')::smallint,
      morning_on = (r ->> 'morning_on')::date, evening_on = (r ->> 'evening_on')::date, remind_on = (r ->> 'remind_on')::date, last_at = (r ->> 'last_at')::timestamptz
      where s.id = (r ->> 'id')::uuid;
  end loop;
end $$;

-- ---------- Kết nối MCP ----------

/* Địa chỉ bản web để hàm mcp mở trang đăng nhập. Chỉ hàm mcp gọi, bằng khoá bí mật của dự án. Rỗng là chưa đưa bản web lên. */
create function public.claude_web() returns text
language sql stable security definer set search_path = '' as $$ select coalesce((select s.url from private.site s), '') $$;
create function private.my_claude_sessions() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.session from private.claude_sessions c join auth.sessions s on s.id = c.session where c.account = (select auth.uid())
$$;
/* Hàm mcp gọi bằng token của phiên vừa mở. Phiên của điện thoại hay phiên đã bị ngắt thì không nhận. */
create function public.claude_begin() returns void
language plpgsql security definer set search_path = '' as $$
declare mine text := (select auth.jwt()) ->> 'session_id';
begin
  if private.role() is null or private.on_phone() or not private.signed_in() then raise exception 'Tài khoản này không kết nối được Claude.' using errcode = '42501'; end if;
  delete from private.claude_sessions c where c.account = (select auth.uid()) and not exists (select from auth.sessions s where s.id = c.session);
  insert into private.claude_sessions (session, account) values (mine::uuid, (select auth.uid())) on conflict (session) do nothing;
end $$;
/* Người đang gọi qua Claude: rỗng là phiên này không phải của Claude, đã bị ngắt, hoặc tài khoản không dùng được nữa. */
create function public.claude_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', private.role(), 'name', a.name, 'person', a.person) from public.accounts a
  where a.id = (select auth.uid()) and private.role() in ('dieuphoi', 'nhanvien')
    and ((select auth.jwt()) ->> 'session_id')::uuid in (select private.my_claude_sessions())
$$;
/* Trong Gantto: số kết nối Claude đang mở, và ngắt tất cả. */
create function public.my_claude() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return (select count(*)::int from private.my_claude_sessions());
end $$;
create function public.drop_claude() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.on_phone() then raise exception 'Chỉ ngắt được từ Gantto trên máy tính.' using errcode = '42501'; end if;
  delete from auth.sessions s where s.id in (select c.session from private.claude_sessions c where c.account = (select auth.uid()));
  delete from private.claude_sessions c where c.account = (select auth.uid());
end $$;

-- ---------- Tự nâng cấp ----------

create function public.schema_version() returns text
language sql stable security definer set search_path = '' as $$ select max(name) from private.migrations $$;
-- Quản trị không được chạy SQL tuỳ ý: database chỉ chạy file do nhà phát hành ký, bằng đúng khoá đang ký bộ cài (plugins.updater.pubkey
-- trong src-tauri/tauri.conf.json), và chỉ đúng file kế tiếp. Ký ở scripts/sign-db.mjs. Postgres không có sẵn phép kiểm chữ ký Ed25519 nên viết ở đây, theo RFC 8032.
create function private.release_key() returns bytea
language sql immutable set search_path = '' as $$ select '\x58d96c841dec261082c2d18b316459c67dac07d8614f775a8b82b192cd038840'::bytea $$;
/* Số nguyên từ dãy byte, byte thấp đứng trước. */
create function private.le(b bytea) returns numeric
language plpgsql immutable strict set search_path = '' as $$
declare v numeric := 0;
begin
  for i in reverse length(b) - 1 .. 0 loop v := v * 256 + get_byte(b, i); end loop;
  return v;
end $$;
create function private.pow_mod(base numeric, exp numeric, m numeric) returns numeric
language plpgsql immutable strict set search_path = '' as $$
declare r numeric := 1; b numeric := base % m; e numeric := exp;
begin
  while e > 0 loop
    if e % 2 = 1 then r := r * b % m; end if;
    b := b * b % m; e := div(e, 2);
  end loop;
  return r;
end $$;
/* Cộng hai điểm trên đường cong, toạ độ (X, Y, Z, T). Công thức đúng cho mọi cặp điểm, kể cả hai điểm trùng nhau. */
create function private.ed_add(a numeric[], b numeric[], p numeric, d2 numeric) returns numeric[]
language plpgsql immutable strict set search_path = '' as $$
declare
  k numeric := (a[2] - a[1] + p) * (b[2] - b[1] + p) % p; l numeric := (a[2] + a[1]) * (b[2] + b[1]) % p;
  c numeric := a[4] * d2 % p * b[4] % p; d numeric := 2 * a[3] * b[3] % p;
  e numeric := l - k + p; f numeric := d - c + p; g numeric := d + c; h numeric := l + k;
begin
  return array[e * f % p, g * h % p, f * g % p, e * h % p];
end $$;
create function private.ed25519_ok(message bytea, signature bytea, key bytea) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  p constant numeric := 57896044618658097711785492504343953926634992332820282019728792003956564819949; -- 2^255 - 19
  n constant numeric := 7237005577332262213973186563042994240857116359379907606001950938285454250989; -- số điểm của nhóm
  d constant numeric := 37095705934669439343138083508754565189542113879843219016388785533085940283555;
  root constant numeric := 19681161376707505956807079304988542015446066515923890162744021073123829784752; -- căn bậc hai của -1
  gx constant numeric := 15112221349535400772501151409588531511454012693041857206046113283949847762202;
  gy constant numeric := 46316835694926478169428394003475163141307993866256225615783033603165251855960;
  half constant numeric := 57896044618658097711785492504343953926634992332820282019728792003956564819968; -- 2^255
  s numeric; k numeric; x numeric; y numeric; u numeric; v numeric; z numeric; i int;
  base numeric[]; minus numeric[]; pair numeric[]; q numeric[] := array[0, 1, 1, 0]; a int[]; b int[];
begin
  if message is null or coalesce(length(signature), 0) <> 64 or coalesce(length(key), 0) <> 32 then return false; end if;
  s := private.le(substr(signature, 33));
  if s >= n then return false; end if;
  -- Điểm của khoá công khai, từ y và dấu của x.
  y := private.le(key) % half;
  u := (y * y - 1 + p) % p; v := (d * (y * y % p) + 1) % p;
  x := u * private.pow_mod(v, 3, p) % p * private.pow_mod(u * private.pow_mod(v, 7, p), div(p - 5, 8), p) % p;
  if v * (x * x % p) % p <> u then x := x * root % p; end if;
  if y >= p or v * (x * x % p) % p <> u or x = 0 then return false; end if;
  if x % 2 <> get_bit(key, 255) then x := p - x; end if;
  -- s·B - k·A phải ra đúng nửa đầu của chữ ký.
  k := private.le(sha512(substr(signature, 1, 32) || key || message)) % n;
  base := array[gx, gy, 1, gx * gy % p]; minus := array[p - x, y, 1, (p - x) * y % p]; pair := private.ed_add(base, minus, p, 2 * d % p);
  for i in 0 .. 252 loop a[i] := s % 2; s := div(s, 2); b[i] := k % 2; k := div(k, 2); end loop;
  for i in reverse 252 .. 0 loop
    q := private.ed_add(q, q, p, 2 * d % p);
    if a[i] + b[i] > 0 then q := private.ed_add(q, case when a[i] = 0 then minus when b[i] = 0 then base else pair end, p, 2 * d % p); end if;
  end loop;
  z := private.pow_mod(q[3], p - 2, p);
  return q[2] * z % p + half * (q[1] * z % p % 2) = private.le(substr(signature, 1, 32));
end $$;
/* Chạy các file nâng cấp đã ký: [{name, sql, sig}], theo thứ tự. Được cả, hoặc database trở lại nguyên như trước.
   Tự sao lưu trước, và mất một dòng hay đổi một giá trị cũ là huỷ, như migrate() trong src/install.ts. */
create function public.upgrade(steps jsonb) returns int
language plpgsql security definer set search_path = '' set statement_timeout = '120s' set lock_timeout = '20s' as $$
declare step record; last text; done int := 0; t text; n int; bad int := 0;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới nâng cấp được cơ sở dữ liệu.' using errcode = '42501'; end if;
  perform private.lock_writes();
  for step in select x ->> 'name' as name, x ->> 'sql' as sql, x ->> 'sig' as sig from jsonb_array_elements(steps) with ordinality e (x, i) order by i loop
    continue when exists (select from private.migrations m where m.name = step.name); -- máy khác vừa nâng cấp xong
    select max(m.name) into last from private.migrations m;
    if step.name is null or step.name <= last or step.sig !~ '^[0-9a-f]{128}$' or not private.ed25519_ok(
        convert_to(concat_ws(E'\n', 'gantto-nang-cap', last, step.name, encode(sha256(convert_to(step.sql, 'UTF8')), 'hex')), 'UTF8'), decode(step.sig, 'hex'), private.release_key()) is true then
      raise exception 'File nâng cấp không đúng chữ ký hoặc không đúng thứ tự.' using errcode = '22023';
    end if;
    if done = 0 then
      perform private.snapshot('before');
      create temp table qlda_truoc (tbl text, id text, row jsonb) on commit drop;
      for t in select c.table_name from information_schema.columns c join pg_catalog.pg_tables b on b.schemaname = c.table_schema and b.tablename = c.table_name
        where c.table_schema = 'public' and c.column_name = 'id' loop
        execute format('insert into pg_temp.qlda_truoc select %L, x.id::text, to_jsonb(x) from public.%I x', t, t);
      end loop;
    end if;
    perform set_config('search_path', 'public, extensions, pg_temp', true); -- như lúc chạy bằng mã truy cập
    execute step.sql;
    perform set_config('search_path', '', true);
    insert into private.migrations (name) values (step.name);
    done := done + 1;
  end loop;
  if done > 0 then
    for t in select distinct o.tbl from pg_temp.qlda_truoc o loop
      if to_regclass(format('public.%I', t)) is null then bad := bad + 1; continue; end if;
      execute format('select count(*) from pg_temp.qlda_truoc o left join public.%I x on x.id::text = o.id
        where o.tbl = %L and (x.id is null or exists (select from jsonb_each(o.row) e where to_jsonb(x) -> e.key is distinct from e.value))', t, t) into n;
      bad := bad + n;
    end loop;
    if bad > 0 then raise exception 'Đã dừng nâng cấp vì sẽ làm đổi % dòng dữ liệu đang có. Dữ liệu vẫn nguyên như trước.', bad using errcode = '23514'; end if;
    notify pgrst, 'reload schema';
  end if;
  return done;
end $$;

-- ---------- Phân quyền theo dòng ----------

create policy "đọc" on public.people for select to authenticated using ((select private.role()) in ('admin', 'dieuphoi', 'nhanvien'));
create policy "đọc" on public.projects for select to authenticated
  using ((select private.manages()) or ((select private.role()) = 'nhanvien' and id in (select private.my_projects())));
create policy "đọc" on public.assignments for select to authenticated
  using ((select private.manages()) or ((select private.role()) = 'nhanvien'
    and (person = (select private.person()) or project in (select private.my_projects()))));
create policy "đọc" on public.duties for select to authenticated
  using ((select private.manages()) or ((select private.role()) = 'nhanvien' and person = (select private.person())));
create policy "đọc của nhau" on public.duties for select to authenticated using ((select private.sees_duties()));
-- Nhân viên đọc trọn chuyến không thuộc dự án nào và chuyến của dự án mình xem được.
create policy "đọc" on public.trips for select to authenticated using ((select private.manages())
  or ((select private.role()) = 'nhanvien' and (project = '' or project in (select private.my_projects()))));
create policy "đọc" on public.groups for select to authenticated using ((select private.manages()));
-- Nhân viên chỉ thấy khách hàng của những dự án mình được xem.
create policy "đọc" on public.customers for select to authenticated using ((select private.manages())
  or name in (select p.company from public.projects p where p.id in (select private.my_projects()))
  or short <> '' and short in (select p.company from public.projects p where p.id in (select private.my_projects())));
create policy "đọc" on public.settings for select to authenticated using ((select private.role()) is not null);
create policy "đọc" on public.accounts for select to authenticated using (id = (select auth.uid()) or (select private.role()) = 'admin');

do $$ declare t text; begin
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'customers'] loop
    execute format('create policy "thêm" on public.%I for insert to authenticated with check ((select private.manages()))', t);
    execute format('create policy "xoá" on public.%I for delete to authenticated using ((select private.manages()))', t);
    if t <> 'projects' then execute format('create policy "sửa" on public.%I for update to authenticated using ((select private.manages())) with check ((select private.manages()))', t); end if;
  end loop;
end $$;
-- Nhân viên sửa dự án mà vai trò của mình cho phép. Trigger keep_leads chặn từng phần không được đổi.
create policy "sửa" on public.projects for update to authenticated
  using ((select private.manages()) or ((select private.role()) = 'nhanvien' and private.edits(tech, sales, units, helpers, rights, (select private.person()))))
  with check ((select private.manages()) or ((select private.role()) = 'nhanvien' and private.edits(tech, sales, units, helpers, rights, (select private.person()))));
-- Nhân viên tự chấm công của chính mình. Công của người khác do người quản lý dự án chấm.
create policy "thêm của mình" on public.duties for insert to authenticated
  with check ((select private.role()) = 'nhanvien' and person = (select private.person()));
create policy "sửa của mình" on public.duties for update to authenticated
  using ((select private.role()) = 'nhanvien' and person = (select private.person()))
  with check ((select private.role()) = 'nhanvien' and person = (select private.person()));
create policy "xoá của mình" on public.duties for delete to authenticated
  using ((select private.role()) = 'nhanvien' and person = (select private.person()));
create policy "thêm" on public.settings for insert to authenticated with check ((select private.role()) = 'admin');
create policy "sửa" on public.settings for update to authenticated using ((select private.role()) = 'admin') with check ((select private.role()) = 'admin');
create policy "xoá" on public.settings for delete to authenticated using ((select private.role()) = 'admin');
create policy "sửa" on public.accounts for update to authenticated using ((select private.role()) = 'admin') with check ((select private.role()) = 'admin');
do $$ begin
  if to_regclass('realtime.messages') is not null then
    create policy "nghe báo thay đổi" on realtime.messages for select to authenticated
      using ((select private.role()) is not null and (select realtime.topic()) = 'qlda' and extension = 'broadcast');
  end if;
end $$;

-- ---------- Trigger ----------

create trigger keep_leads before update on public.projects for each row execute function private.keep_leads();
create trigger check_refs before insert or update of tech, sales on public.projects for each row execute function private.check_refs();
create trigger check_units before insert or update of units on public.projects for each row execute function private.check_refs();
create trigger check_refs before insert or update of project on public.assignments for each row execute function private.check_refs();
create trigger check_unused before delete on public.projects for each row execute function private.check_refs();
create trigger check_unused before delete on public.people for each row execute function private.check_refs();
create trigger keep_admin after update on public.accounts referencing old table as before_rows new table as after_rows
  for each statement execute function private.keep_admin();
create trigger keep_admin_new after insert on public.accounts referencing new table as after_rows
  for each statement execute function private.keep_admin();
create trigger announce after update on public.accounts for each statement execute function private.accounts_changed();
create trigger temporary_issued after insert or update of must_change on public.accounts
  for each row when (new.must_change) execute function private.temporary_issued();
create trigger account_locked after update of active on public.accounts
  for each row when (old.active and not new.active) execute function private.account_locked();
create trigger viewer_changed after update of role, person, active on public.accounts for each row
  when ((old.role, old.person, old.active) is distinct from (new.role, new.person, new.active)) execute function private.viewer_changed();
create trigger staff_duties before insert or update or delete on public.duties for each row execute function private.staff_duties();
create constraint trigger one_per_shift after insert or update of person, date, shift on public.duties
  deferrable initially deferred for each row execute function private.one_per_shift();
create trigger keep_login before update on auth.users for each row execute function private.keep_login();
-- Điện thoại chỉ ghi được bảng chấm công, và chỉ cho hôm nay, hôm qua. Ai được chấm cho ai vẫn do RLS theo vai quyết định.
create trigger phone_days before insert or update or delete on public.duties for each row execute function private.phone_days();
do $$ declare t text; begin
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] loop
    execute format('create trigger track after insert or update or delete on public.%I for each row execute function private.track()', t);
  end loop;
  foreach t in array array['people', 'projects', 'assignments', 'trips', 'settings'] loop
    execute format('create trigger fill_new_columns before insert on public.%I for each row execute function private.fill_new_columns()', t);
  end loop;
  foreach t in array array['public.people', 'public.projects', 'public.assignments', 'public.trips', 'public.groups', 'public.settings', 'public.customers', 'public.accounts',
    'private.files', 'private.calls', 'private.hub', 'private.backup_key', 'private.site', 'private.push_key'] loop
    execute format('create trigger no_phone before insert or update or delete on %s for each statement execute function private.no_phone()', t);
  end loop;
end $$;

-- ---------- Quyền gọi hàm ----------
-- Supabase có thể tự cấp quyền cho anon với hàm mới, nên thu hồi đích danh rồi cấp lại.
-- Các hàm kiểm tra dữ liệu cũng để người đăng nhập gọi được, vì ràng buộc của bảng chạy bằng quyền người ghi.

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.announce(text), private.changed(bigint), private.changed_for_me(bigint), private.hidden_trips(), private.latest(),
  private.lock_writes(), private.manages(), private.milestones_ok(jsonb), private.my_projects(), private.person(), private.role(),
  private.sees_duties(), private.trimmed_to(), private.view_moved(bigint), private.viewers_ok(jsonb) to authenticated;
grant execute on function private.called(jsonb), private.crew_ok(jsonb), private.data_ok(jsonb),
  private.edits(text, text, jsonb, jsonb, jsonb, text), private.extra_ok(jsonb), private.fields_ok(jsonb), private.gear_ok(jsonb),
  private.jobs_ok(jsonb), private.leads(text, text, jsonb, text), private.marks_ok(jsonb), private.products_ok(jsonb), private.rights_ok(jsonb),
  private.rules_ok(jsonb), private.steps_ok(jsonb), private.types_ok(jsonb), private.units_ok(jsonb), private.works_ok(jsonb) to authenticated, service_role;
revoke all on function public.answer_call(text, uuid, text), public.backup_accounts(), public.backup_key(), public.board(), public.call_answer(uuid),
  public.call_hub(uuid, text, text), public.cancel_hand_over(), public.claude_begin(), public.claude_me(), public.drop_claude(),
  public.drop_file(uuid), public.drop_phone(uuid), public.drop_phones(), public.file_done(text, uuid, text), public.files(), public.hand_over(uuid),
  public.history_next(text), public.history_state(), public.history_trim(text, bigint, text, bigint, text), public.hub_calls(text),
  public.link_file(text, text, text, bigint, text), public.my_claude(), public.my_phones(), public.my_role(), public.notices(),
  public.offer_file(text, text, bigint), public.pair_answer(uuid, text, boolean), public.pair_start(text), public.pair_state(uuid),
  public.password_changed(), public.phone_ready(text), public.pull(bigint), public.push_join(text, text, text, integer, boolean), public.push_key(),
  public.push_leave(), public.push_mine(), public.push_test(), public.read_snapshot(bigint), public.save(jsonb), public.schema_version(),
  public.seen(bigint), public.set_backup_key(text, text), public.set_hub(text, text), public.set_quota(bigint), public.set_site_address(text),
  public.site_address(), public.snapshots(), public.storage_use(), public.surveys(), public.take_snapshot(boolean), public.upgrade(jsonb),
  public.version() from public, anon;
grant execute on function public.answer_call(text, uuid, text), public.backup_accounts(), public.backup_key(), public.board(),
  public.call_answer(uuid), public.call_hub(uuid, text, text), public.cancel_hand_over(), public.claude_begin(), public.claude_me(),
  public.drop_claude(), public.drop_file(uuid), public.drop_phone(uuid), public.drop_phones(), public.file_done(text, uuid, text), public.files(),
  public.hand_over(uuid), public.history_next(text), public.history_state(), public.history_trim(text, bigint, text, bigint, text),
  public.hub_calls(text), public.link_file(text, text, text, bigint, text), public.my_claude(), public.my_phones(), public.my_role(),
  public.notices(), public.offer_file(text, text, bigint), public.pair_answer(uuid, text, boolean), public.pair_start(text), public.pair_state(uuid),
  public.password_changed(), public.phone_ready(text), public.pull(bigint), public.push_join(text, text, text, integer, boolean), public.push_key(),
  public.push_leave(), public.push_mine(), public.push_test(), public.read_snapshot(bigint), public.save(jsonb), public.schema_version(),
  public.seen(bigint), public.set_backup_key(text, text), public.set_hub(text, text), public.set_quota(bigint), public.set_site_address(text),
  public.site_address(), public.snapshots(), public.storage_use(), public.surveys(), public.take_snapshot(boolean), public.upgrade(jsonb),
  public.version() to authenticated;
revoke all on function public.claude_web(), public.pair_claim(text, text), public.pair_scan(text, text, text), public.push_done(jsonb),
  public.push_work() from public, anon, authenticated;
grant execute on function public.claude_web(), public.pair_claim(text, text), public.pair_scan(text, text, text), public.push_done(jsonb),
  public.push_work() to service_role;

-- ---------- Kho file và việc chạy nền ----------

-- Kho chứa bản cài của ứng dụng. Ai có tài khoản đang hoạt động thì tải được, chỉ quản trị đăng được.
insert into storage.buckets (id, name, public, file_size_limit) values ('ban-cai', 'ban-cai', false, 52428800) on conflict (id) do nothing;
create policy "tải bản cài" on storage.objects for select to authenticated
  using (bucket_id = 'ban-cai' and (select private.role()) is not null);
create policy "đăng bản cài" on storage.objects for insert to authenticated
  with check (bucket_id = 'ban-cai' and (select private.role()) = 'admin');
create policy "thay bản cài" on storage.objects for update to authenticated
  using (bucket_id = 'ban-cai' and (select private.role()) = 'admin') with check (bucket_id = 'ban-cai' and (select private.role()) = 'admin');
create policy "xoá bản cài" on storage.objects for delete to authenticated
  using (bucket_id = 'ban-cai' and (select private.role()) = 'admin');

-- Sao lưu mỗi đêm lúc 1 giờ sáng giờ Việt Nam. Xoá lịch sử thì Postgres chỉ để trống chỗ, nên mỗi tuần dọn một lần lúc 2 giờ 30 sáng Chủ nhật, mất vài giây.
-- Nơi không có pg_cron thì vẫn sao lưu bằng tay được.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('qlda-sao-luu', '0 18 * * *', 'select private.snapshot(''auto'')');
    perform cron.schedule('qlda-don-lich-su', '30 19 * * 6', 'vacuum full private.log');
  end if;
end $$;
