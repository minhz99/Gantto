-- Hồ sơ của dự án: file đi thẳng giữa máy nhân viên và máy lưu hồ sơ, không nằm trên Supabase.
-- Database chỉ giữ danh sách, quyết định ai được gửi và tải, và chuyển lời chào để hai máy tìm thấy nhau.
-- Chỉ thêm bảng và hàm mới, không đụng tới dữ liệu đang có.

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

alter table private.files enable row level security;
alter table private.hub enable row level security;
alter table private.calls enable row level security;
revoke all on private.files, private.hub, private.calls from public, anon, authenticated;

create function private.need_account() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
end $$;
/* Chỉ quản trị, trên đúng máy đang được chọn làm máy lưu hồ sơ. */
create function private.need_hub(device text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới làm được việc này.' using errcode = '42501'; end if;
  if not exists (select from private.hub h where h.device = need_hub.device) then
    raise exception 'Máy này không còn là máy lưu hồ sơ.' using errcode = '42501';
  end if;
end $$;
create function private.sees_project(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(exists (select from public.projects x where x.id = p) and (private.manages() or p in (select private.my_projects())), false)
$$;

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

/* Báo trước file sắp gửi. Người phụ trách dự án và người quản lý dự án gửi được. */
create function public.offer_file(project text, name text, size bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  if not exists (select from public.projects p where p.id = offer_file.project
    and (private.manages() or (private.role() = 'nhanvien' and private.person() in (p.tech, p.sales)))) then
    raise exception 'Chỉ người phụ trách dự án mới nộp được hồ sơ.' using errcode = '42501';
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
  update private.files f set ready = true, path = file_done.path, device = file_done.device, at = now() where f.id = file_done.file and not f.ready;
  if not found then raise exception 'File không còn trong danh sách.' using errcode = '22023'; end if;
  perform private.announce('ho-so');
end $$;

revoke all on function private.need_account(), private.need_hub(text), private.sees_project(text) from public, anon, authenticated;
revoke all on function public.files(), public.offer_file(text, text, bigint), public.link_file(text, text, text, bigint, text), public.drop_file(uuid), public.set_hub(text, text),
  public.call_hub(uuid, text, text), public.call_answer(uuid), public.hub_calls(text), public.answer_call(text, uuid, text), public.file_done(text, uuid, text) from public, anon;
grant execute on function public.files(), public.offer_file(text, text, bigint), public.link_file(text, text, text, bigint, text), public.drop_file(uuid), public.set_hub(text, text),
  public.call_hub(uuid, text, text), public.call_answer(uuid), public.hub_calls(text), public.answer_call(text, uuid, text), public.file_done(text, uuid, text) to authenticated;
