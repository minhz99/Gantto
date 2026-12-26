// Phần auth, realtime và storage của Supabase, giả lập tối thiểu để chạy file SQL thật trên Postgres nhúng.
export const STUBS = `
  create role anon; create role authenticated; create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  -- Dự án Supabase cũ tự cấp quyền cho mọi thứ mới tạo, nên thử trong điều kiện dễ hở nhất.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text, encrypted_password text, email_change text, phone text, phone_change text);
  create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, not_after timestamptz);
  create table auth.mfa_amr_claims (session_id uuid references auth.sessions on delete cascade, authentication_method text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
  create schema realtime; grant usage on schema realtime to authenticated;
  create table realtime.messages (id serial, extension text, event text, topic text, private boolean);
  alter table realtime.messages enable row level security; grant select on realtime.messages to authenticated;
  create schema storage; grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
  create table storage.objects (bucket_id text, name text, primary key (bucket_id, name));
  alter table storage.objects enable row level security; grant all on storage.objects to anon, authenticated;
  create function realtime.topic() returns text language sql stable as $$ select current_setting('test.topic', true) $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
    $$ insert into realtime.messages (extension, event, topic, private) values ('broadcast', event, topic, private) $$;`;
