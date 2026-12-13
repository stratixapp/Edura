-- 0013: richer post media. A post can carry up to 10 photos, OR one PDF / audio / video file.
-- Files live in a PRIVATE bucket (post-files) and are read through signed URLs, visible only to people who can see the post.
alter table public.posts add column if not exists media jsonb not null default '[]'::jsonb
  check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 10);
create index if not exists posts_media_gin on public.posts using gin (media jsonb_path_ops);

create function public.check_post_media() returns trigger language plpgsql security definer set search_path = '' as $$
declare it jsonb; imgs int := 0; other int := 0;
begin
  for it in select value from jsonb_array_elements(new.media) loop
    if jsonb_typeof(it) <> 'object' or (it->>'kind') is null or (it->>'kind') not in ('image','pdf','audio','video')
       or (it->>'path') is null or char_length(it->>'path') > 200 or (it->>'path') not like new.author_id::text || '/%'
       or char_length(coalesce(it->>'name', '')) > 200 then raise exception 'invalid media'; end if;
    if it->>'kind' = 'image' then imgs := imgs + 1; else other := other + 1; end if;
  end loop;
  if other > 1 or (other = 1 and imgs > 0) then raise exception 'invalid media'; end if;
  return new;
end $$;
create trigger posts_check_media before insert on public.posts for each row execute function public.check_post_media();
grant insert (media) on public.posts to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('post-files', 'post-files', false, 15728640, array[
  'image/webp','image/jpeg','image/png','application/pdf','audio/webm','audio/ogg','audio/mp4','audio/mpeg','video/mp4','video/webm']) on conflict (id) do nothing;
create function public.can_view_post_file(fname text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.media @> jsonb_build_array(jsonb_build_object('path', fname)) and public.can_view_post(p.id))
$$;
revoke all on function public.can_view_post_file(text) from public;
grant execute on function public.can_view_post_file(text) to authenticated;
create policy "post files own insert" on storage.objects for insert to authenticated with check (bucket_id = 'post-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "post files own or visible select" on storage.objects for select to authenticated using (bucket_id = 'post-files' and ((storage.foldername(name))[1] = auth.uid()::text or public.can_view_post_file(name)));
create policy "post files own delete" on storage.objects for delete to authenticated using (bucket_id = 'post-files' and (storage.foldername(name))[1] = auth.uid()::text);
