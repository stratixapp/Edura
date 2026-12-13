-- 0014: certificates follow profile privacy. Before, any signed-in user could read any certificate row and file.
-- Now: the owner always can; others only if neither side blocked the other, and (the account is public OR they follow it).
create function public.can_view_certificate(owner uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select owner = auth.uid() or (not public.is_blocked_between(auth.uid(), owner) and (not public.is_private(owner)
    or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = owner)))
$$;
revoke all on function public.can_view_certificate(uuid) from public;
grant execute on function public.can_view_certificate(uuid) to authenticated;

drop policy "certs readable by signed-in users" on public.certifications;
create policy "certs visible per profile privacy" on public.certifications for select to authenticated using (public.can_view_certificate(user_id));

drop policy "certificates signed-in read" on storage.objects;
create policy "certificates own or visible read" on storage.objects for select to authenticated using (bucket_id = 'certificates' and (
  (storage.foldername(name))[1] = auth.uid()::text
  or case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then public.can_view_certificate(((storage.foldername(name))[1])::uuid) else false end));
