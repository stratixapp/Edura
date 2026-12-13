-- Minimal stand-in for the Supabase platform pieces our migrations depend on. Test harness only; never run on a real project.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth; create schema if not exists extensions; create schema if not exists storage; create schema if not exists realtime;
grant usage on schema public, auth, extensions, storage, realtime to anon, authenticated, service_role;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb not null default '{}', created_at timestamptz not null default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, factor_type text not null default 'totp', status text not null default 'unverified');
grant select on auth.mfa_factors to authenticated;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid);
alter table storage.objects enable row level security;
grant all on storage.objects, storage.buckets to authenticated, anon, service_role;
create function storage.foldername(name text) returns text[] language plpgsql as $$ declare p text[]; begin select string_to_array(name, '/') into p; return p[1:array_length(p, 1) - 1]; end $$;
create table realtime.messages (id uuid primary key default gen_random_uuid(), topic text, payload jsonb);
alter table realtime.messages enable row level security;
grant all on realtime.messages to authenticated;
create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
create extension if not exists pg_trgm with schema extensions;
create publication supabase_realtime;
-- pg_net and Vault stand-ins so trigger_edge() can be exercised: calls are logged instead of sent
create schema if not exists vault; create schema if not exists net;
create table vault.decrypted_secrets (name text primary key, decrypted_secret text);
create table public.__net_log (url text, headers jsonb, body jsonb);
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int default 1000) returns bigint language plpgsql as $$ begin insert into public.__net_log values (url, headers, body); return 1; end $$;
