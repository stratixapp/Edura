-- 0015: Sparks - 24-hour photo / text-card posts shown in a row on Home. Visible to the author and to followers (not blocked), gone after 24h.
create table public.sparks (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('photo','text')),
  body text check (body is null or char_length(body) <= 200),
  image_path text check (image_path is null or (char_length(image_path) <= 200 and image_path like author_id::text || '/%')),
  bg smallint not null default 0 check (bg between 0 and 7),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  check ((kind = 'photo' and image_path is not null) or (kind = 'text' and body is not null and char_length(btrim(body)) > 0))
);
create index sparks_author_idx on public.sparks(author_id, created_at desc);
create index sparks_expiry_idx on public.sparks(expires_at);
alter table public.sparks enable row level security;
create policy "sparks visible to author and followers" on public.sparks for select to authenticated using (expires_at > now() and (author_id = auth.uid() or (
  not public.is_blocked_between(auth.uid(), author_id) and exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = sparks.author_id))));
create policy "create own sparks" on public.sparks for insert to authenticated with check (author_id = auth.uid());
create policy "not suspended: sparks" on public.sparks as restrictive for insert to authenticated with check (not public.is_suspended() and public.mfa_ok());
create policy "delete own sparks" on public.sparks for delete to authenticated using (author_id = auth.uid());
grant select, delete on public.sparks to authenticated;
grant insert (author_id, kind, body, image_path, bg) on public.sparks to authenticated;

create table public.spark_views (
  spark_id uuid not null references public.sparks(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (spark_id, viewer_id)
);
alter table public.spark_views enable row level security;
create policy "views readable by viewer and spark owner" on public.spark_views for select to authenticated using (viewer_id = auth.uid()
  or exists (select 1 from public.sparks s where s.id = spark_id and s.author_id = auth.uid()));
grant select on public.spark_views to authenticated;

create function public.can_view_spark(sid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sparks s where s.id = sid and s.expires_at > now() and (s.author_id = auth.uid() or (
    not public.is_blocked_between(auth.uid(), s.author_id) and exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = s.author_id))))
$$;
create function public.view_spark(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.can_view_spark(p_id) then return; end if;
  insert into public.spark_views(spark_id, viewer_id) select p_id, auth.uid() from public.sparks s where s.id = p_id and s.author_id <> auth.uid() on conflict do nothing;
end $$;
create function public.sparks_bar() returns table (author_id uuid, name text, username text, avatar_url text, spark_count int, latest_at timestamptz, unseen boolean)
language sql stable set search_path = '' as $$
  select s.author_id, p.name, p.username, p.avatar_url, count(*)::int, max(s.created_at),
    coalesce(bool_or(s.author_id <> auth.uid() and not exists (select 1 from public.spark_views v where v.spark_id = s.id and v.viewer_id = auth.uid())), false)
  from public.sparks s join public.profiles p on p.id = s.author_id
  where not exists (select 1 from public.user_mutes m where m.muter_id = auth.uid() and m.muted_id = s.author_id)
  group by s.author_id, p.name, p.username, p.avatar_url
$$;
revoke all on function public.can_view_spark(uuid), public.view_spark(uuid), public.sparks_bar() from public;
grant execute on function public.can_view_spark(uuid), public.view_spark(uuid), public.sparks_bar() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('spark-files', 'spark-files', false, 3145728, array['image/webp','image/jpeg','image/png']) on conflict (id) do nothing;
create function public.can_view_spark_file(fname text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sparks s where s.image_path = fname and public.can_view_spark(s.id))
$$;
revoke all on function public.can_view_spark_file(text) from public;
grant execute on function public.can_view_spark_file(text) to authenticated;
create policy "spark files own insert" on storage.objects for insert to authenticated with check (bucket_id = 'spark-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "spark files own or visible read" on storage.objects for select to authenticated using (bucket_id = 'spark-files' and ((storage.foldername(name))[1] = auth.uid()::text or public.can_view_spark_file(name)));
create policy "spark files own delete" on storage.objects for delete to authenticated using (bucket_id = 'spark-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- Sparks expire after 24 h, so run the media cleanup every day (it was weekly) to delete expired Spark photos from storage.
do $$ begin
  perform cron.schedule('edura-media-cleanup', '0 4 * * *', $c$select public.trigger_edge('cleanup')$c$);
exception when others then raise notice 'pg_cron is not available (%). In Database > Cron, make edura-media-cleanup run daily.', sqlerrm;
end $$;
