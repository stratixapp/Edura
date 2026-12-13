-- Old Supabase behaviour (before April 2026 projects): every new public table was granted to the API roles automatically.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
