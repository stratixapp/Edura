-- New Supabase behaviour (new projects since April 2026, enforced on every project from 2026-10-30):
-- nothing in schema public is reachable through the API roles unless the migrations GRANT it explicitly.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, service_role;
alter default privileges for role postgres revoke execute on functions from public;
