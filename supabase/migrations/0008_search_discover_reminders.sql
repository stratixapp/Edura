-- Phase 8: search indexes, discover helpers, class reminders
create extension if not exists pg_trgm with schema extensions;
create index profiles_name_trgm on public.profiles using gin (name extensions.gin_trgm_ops);
create index profiles_username_trgm on public.profiles using gin (username extensions.gin_trgm_ops);
create index groups_name_trgm on public.groups using gin (name extensions.gin_trgm_ops);
create index notes_title_trgm on public.notes using gin (title extensions.gin_trgm_ops);
create index classes_title_trgm on public.classes using gin (title extensions.gin_trgm_ops);
create index posts_content_trgm on public.posts using gin (content extensions.gin_trgm_ops);

-- invoker functions: row level security still decides what the caller may see
create function public.search_people(p_q text, p_limit int default 8) returns table (id uuid, username text, name text, avatar_url text, bio text)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.username, p.name, p.avatar_url, p.bio from public.profiles p
  where p.onboarded and p.id <> auth.uid() and not public.is_blocked_between(auth.uid(), p.id)
    and (p.name ilike '%' || p_q || '%' or p.username ilike '%' || p_q || '%')
  order by (p.username ilike p_q || '%') desc, (p.name ilike p_q || '%') desc, p.name limit least(p_limit, 30)
$$;
create function public.suggested_people(p_limit int default 6) returns table (id uuid, username text, name text, avatar_url text, bio text, shared int, followers int)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.username, p.name, p.avatar_url, p.bio,
    (select count(*)::int from unnest(p.interests) i where i = any (coalesce((select me.interests from public.profiles me where me.id = auth.uid()), '{}'::text[]))) as shared,
    (select count(*)::int from public.follows f where f.followee_id = p.id) as followers
  from public.profiles p
  where p.onboarded and p.id <> auth.uid() and not public.is_blocked_between(auth.uid(), p.id)
    and not exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.id)
  order by shared desc, followers desc, p.created_at desc limit least(p_limit, 20)
$$;
create function public.trending_topics() returns table (topic text, n int) language sql stable security invoker set search_path = '' as $$
  select category, count(*)::int from public.notes where group_id is null and status = 'active' and created_at > now() - interval '60 days'
  group by category order by 2 desc limit 8
$$;
revoke all on function public.search_people(text, int), public.suggested_people(int), public.trending_topics() from public;
grant execute on function public.search_people(text, int), public.suggested_people(int), public.trending_topics() to authenticated;

-- class reminders ("starts in about 30 minutes") for enrolled students
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('helpful','comment','reply','mention','follow','group_join','class_enroll','class_reminder','milestone'));
create or replace function public.notify(p_user uuid, p_kind text, p_actor uuid, p_post uuid, p_group uuid, p_class uuid, p_note uuid, p_meta jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  if p_user is null or p_user is not distinct from p_actor then return; end if;
  if p_actor is not null and public.is_blocked_between(p_user, p_actor) then return; end if;
  select coalesce(case when p_kind = 'mention' then s.notify_mentions when p_kind = 'group_join' then s.notify_groups when p_kind in ('class_enroll', 'class_reminder') then s.notify_classes else s.notify_activity end, true) into ok
  from (select 1) d left join public.user_settings s on s.user_id = p_user;
  if not ok then return; end if;
  insert into public.notifications (user_id, kind, actor_id, post_id, group_id, class_id, note_id, meta)
  values (p_user, p_kind, p_actor, p_post, p_group, p_class, p_note, coalesce(p_meta, '{}'::jsonb)) on conflict do nothing;
end $$;
create function public.send_class_reminders() returns int language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select e.user_id, c.id as class_id, c.title from public.classes c join public.class_enrollments e on e.class_id = c.id
    where c.scheduled_at between now() + interval '25 minutes' and now() + interval '35 minutes'
      and not exists (select 1 from public.notifications x where x.user_id = e.user_id and x.kind = 'class_reminder' and x.class_id = c.id)
  loop
    perform public.notify(r.user_id, 'class_reminder', null, null, null, r.class_id, null, jsonb_build_object('name', r.title)); n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.send_class_reminders() from public, anon, authenticated;
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('edura-class-reminders', '*/5 * * * *', 'select public.send_class_reminders()');
exception when others then
  raise notice 'pg_cron is not enabled (%). Enable it under Database > Extensions, then run: select cron.schedule(''edura-class-reminders'', ''*/5 * * * *'', ''select public.send_class_reminders()'');', sqlerrm;
end $$;
