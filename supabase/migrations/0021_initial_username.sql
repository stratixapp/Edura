-- Google accounts start with a generated username. Let the owner replace it once, during onboarding only.
create or replace function public.set_initial_username(u text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.mfa_ok() then raise exception 'not allowed'; end if;
  if lower(u) !~ '^[a-z0-9_]{3,20}$' then raise exception 'invalid username'; end if;
  update public.profiles set username = lower(u) where id = auth.uid() and not onboarded and username ~ '^user[0-9a-f]{12}$';
end $$;
revoke all on function public.set_initial_username(text) from public;
grant execute on function public.set_initial_username(text) to authenticated;
