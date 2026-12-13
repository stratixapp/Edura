-- Phase 7: blocks, mutes, hides, reports, moderation, settings, account deletion
alter table public.profiles add column is_moderator boolean not null default false;

create table public.user_blocks (blocker_id uuid not null references public.profiles(id) on delete cascade, blocked_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (blocker_id, blocked_id), check (blocker_id <> blocked_id));
create table public.user_mutes (muter_id uuid not null references public.profiles(id) on delete cascade, muted_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (muter_id, muted_id), check (muter_id <> muted_id));
create table public.post_hides (user_id uuid not null references public.profiles(id) on delete cascade, post_id uuid not null references public.posts(id) on delete cascade, created_at timestamptz not null default now(), primary key (user_id, post_id));
alter table public.user_blocks enable row level security; alter table public.user_mutes enable row level security; alter table public.post_hides enable row level security;
create policy "own blocks read" on public.user_blocks for select to authenticated using (blocker_id = auth.uid());
create policy "unblock" on public.user_blocks for delete to authenticated using (blocker_id = auth.uid());
revoke insert, update on public.user_blocks from anon, authenticated;
create policy "own mutes read" on public.user_mutes for select to authenticated using (muter_id = auth.uid());
create policy "mute as self" on public.user_mutes for insert to authenticated with check (muter_id = auth.uid());
create policy "unmute" on public.user_mutes for delete to authenticated using (muter_id = auth.uid());
create policy "own hides read" on public.post_hides for select to authenticated using (user_id = auth.uid());
create policy "hide as self" on public.post_hides for insert to authenticated with check (user_id = auth.uid());
create policy "unhide" on public.post_hides for delete to authenticated using (user_id = auth.uid());

create function public.is_blocked_between(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;
create function public.block_user(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_user is null or p_user = auth.uid() or not exists (select 1 from public.profiles where id = p_user) then raise exception 'invalid user'; end if;
  insert into public.user_blocks (blocker_id, blocked_id) values (auth.uid(), p_user) on conflict do nothing;
  delete from public.follows where (follower_id = auth.uid() and followee_id = p_user) or (follower_id = p_user and followee_id = auth.uid());
  delete from public.user_mutes where muter_id = auth.uid() and muted_id = p_user;
end $$;
create function public.block_state(p_other uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.user_blocks where blocker_id = auth.uid() and blocked_id = p_other) then 'blocked_by_me'
              when exists (select 1 from public.user_blocks where blocker_id = p_other and blocked_id = auth.uid()) then 'blocked_me' else 'none' end
$$;

create table public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  who_can_message text not null default 'everyone' check (who_can_message in ('everyone','followers','nobody')),
  who_can_comment text not null default 'everyone' check (who_can_comment in ('everyone','followers','nobody')),
  notify_activity boolean not null default true, notify_mentions boolean not null default true,
  notify_groups boolean not null default true, notify_classes boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
create policy "own settings read" on public.user_settings for select to authenticated using (user_id = auth.uid());
create policy "own settings insert" on public.user_settings for insert to authenticated with check (user_id = auth.uid());
create policy "own settings update" on public.user_settings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- settings and blocks are enforced here, on the server
create or replace function public.can_message(sender uuid, recipient uuid) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare s text;
begin
  if sender is null or recipient is null or sender = recipient then return false; end if;
  if public.is_blocked_between(sender, recipient) then return false; end if;
  select coalesce((select who_can_message from public.user_settings where user_id = recipient), 'everyone') into s;
  if s = 'everyone' then return true; elsif s = 'nobody' then return false; end if;
  return exists (select 1 from public.follows where follower_id = sender and followee_id = recipient);
end $$;
create function public.can_comment(pid uuid) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare a uuid; s text;
begin
  select author_id into a from public.posts where id = pid;
  if a is null then return false; end if;
  if a = auth.uid() then return true; end if;
  if public.is_blocked_between(auth.uid(), a) then return false; end if;
  select coalesce((select who_can_comment from public.user_settings where user_id = a), 'everyone') into s;
  if s = 'everyone' then return true; elsif s = 'nobody' then return false; end if;
  return exists (select 1 from public.follows where follower_id = auth.uid() and followee_id = a);
end $$;
create or replace function public.can_view_post(pid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.id = pid and (
    p.author_id = auth.uid() or (p.status = 'active' and not public.is_blocked_between(auth.uid(), p.author_id) and (
      p.visibility = 'everyone'
      or (p.visibility = 'followers' and exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id))
      or (p.visibility = 'group' and exists (select 1 from public.group_members m where m.group_id = p.group_id and m.user_id = auth.uid()))))))
$$;
create or replace function public.can_view_note(nid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.notes n where n.id = nid and (n.author_id = auth.uid() or (n.status = 'active' and not public.is_blocked_between(auth.uid(), n.author_id) and (
    n.visibility = 'everyone' or (n.visibility = 'group' and exists (select 1 from public.group_members m where m.group_id = n.group_id and m.user_id = auth.uid()))))))
$$;
revoke all on function public.is_blocked_between(uuid, uuid), public.block_user(uuid), public.block_state(uuid), public.can_comment(uuid) from public;
grant execute on function public.is_blocked_between(uuid, uuid), public.block_user(uuid), public.block_state(uuid), public.can_comment(uuid) to authenticated;

drop policy "view posts" on public.posts;
create policy "view posts" on public.posts for select to authenticated
  using ((author_id = auth.uid() or public.can_view_post(id)) and not exists (select 1 from public.post_hides h where h.user_id = auth.uid() and h.post_id = posts.id));
drop policy "view comments" on public.comments;
create policy "view comments" on public.comments for select to authenticated using (public.can_view_post(post_id) and not public.is_blocked_between(auth.uid(), author_id));
drop policy "comment as self" on public.comments;
create policy "comment as self" on public.comments for insert to authenticated with check (author_id = auth.uid() and public.can_view_post(post_id) and public.can_comment(post_id));
drop policy "read messages" on public.messages;
create policy "read messages" on public.messages for select to authenticated using (public.can_access_conversation(conversation_id) and (sender_id = auth.uid() or not public.is_blocked_between(auth.uid(), sender_id)));
drop policy "follow as self" on public.follows;
create policy "follow as self" on public.follows for insert to authenticated with check (follower_id = auth.uid() and not public.is_blocked_between(follower_id, followee_id));

create or replace function public.following_feed(p_before timestamptz default now(), p_limit int default 11) returns setof public.posts
language sql stable security invoker set search_path = '' as $$
  select p.* from public.posts p where p.created_at < p_before
    and (p.author_id = auth.uid() or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id))
    and not exists (select 1 from public.user_mutes um where um.muter_id = auth.uid() and um.muted_id = p.author_id)
  order by p.created_at desc limit least(p_limit, 50)
$$;
create or replace function public.chat_info(p_conv uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c record; o record;
begin
  if not public.can_access_conversation(p_conv) then return null; end if;
  select * into c from public.conversations where id = p_conv;
  if c.kind = 'group' then return jsonb_build_object('kind', 'group', 'group_id', c.group_id, 'group_name', (select name from public.groups where id = c.group_id), 'other', null, 'can_send', public.can_send_message(p_conv)); end if;
  select p.id, p.username, p.name, p.avatar_url into o from public.conversation_members m join public.profiles p on p.id = m.user_id where m.conversation_id = p_conv and m.user_id <> auth.uid() limit 1;
  return jsonb_build_object('kind', 'dm', 'group_id', null, 'group_name', null, 'other', jsonb_build_object('id', o.id, 'username', o.username, 'name', o.name, 'avatar_url', o.avatar_url), 'can_send', public.can_send_message(p_conv));
end $$;
-- notification preferences and blocks are respected when notifications are created
create or replace function public.notify(p_user uuid, p_kind text, p_actor uuid, p_post uuid, p_group uuid, p_class uuid, p_note uuid, p_meta jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  if p_user is null or p_user is not distinct from p_actor then return; end if;
  if p_actor is not null and public.is_blocked_between(p_user, p_actor) then return; end if;
  select coalesce(case when p_kind = 'mention' then s.notify_mentions when p_kind = 'group_join' then s.notify_groups when p_kind = 'class_enroll' then s.notify_classes else s.notify_activity end, true) into ok
  from (select 1) d left join public.user_settings s on s.user_id = p_user;
  if not ok then return; end if;
  insert into public.notifications (user_id, kind, actor_id, post_id, group_id, class_id, note_id, meta)
  values (p_user, p_kind, p_actor, p_post, p_group, p_class, p_note, coalesce(p_meta, '{}'::jsonb)) on conflict do nothing;
end $$;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_kind text not null check (target_kind in ('post','comment','user','note','message')),
  target_id uuid not null,
  target_user_id uuid references public.profiles(id) on delete set null,
  post_id uuid references public.posts(id) on delete set null,
  reason text not null check (reason in ('Spam','Harassment','Hate','Misinformation','Copyright','Inappropriate content','Other')),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  handled_by uuid references public.profiles(id) on delete set null, handled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reporter_id, target_kind, target_id)
);
create index reports_open_idx on public.reports (created_at) where status = 'open';
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
create function public.report_content(p_kind text, p_target uuid, p_reason text, p_details text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare tu uuid; pid uuid; n int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_reason not in ('Spam','Harassment','Hate','Misinformation','Copyright','Inappropriate content','Other') then raise exception 'invalid reason'; end if;
  select count(*) into n from public.reports where reporter_id = auth.uid() and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'report limit reached'; end if;
  if p_kind = 'post' then select author_id into tu from public.posts where id = p_target and public.can_view_post(p_target); pid := p_target;
  elsif p_kind = 'comment' then select c.author_id, c.post_id into tu, pid from public.comments c where c.id = p_target and public.can_view_post(c.post_id);
  elsif p_kind = 'note' then select author_id into tu from public.notes where id = p_target and public.can_view_note(p_target);
  elsif p_kind = 'message' then select m.sender_id into tu from public.messages m where m.id = p_target and public.can_access_conversation(m.conversation_id);
  elsif p_kind = 'user' then select id into tu from public.profiles where id = p_target;
  else raise exception 'invalid kind'; end if;
  if tu is null then raise exception 'target not found'; end if;
  if tu = auth.uid() then raise exception 'cannot report yourself'; end if;
  insert into public.reports (reporter_id, target_kind, target_id, target_user_id, post_id, reason, details)
  values (auth.uid(), p_kind, p_target, tu, pid, p_reason, nullif(btrim(p_details), '')) on conflict do nothing;
end $$;
create function public.is_moderator() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_moderator from public.profiles where id = auth.uid()), false)
$$;
create function public.moderation_queue() returns table (report_id uuid, kind text, target_id uuid, post_id uuid, reason text, details text, created_at timestamptz, reporter_name text, target_user_id uuid, target_username text, snippet text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_moderator() then raise exception 'not allowed'; end if;
  return query select r.id, r.target_kind, r.target_id, r.post_id, r.reason, r.details, r.created_at, rp.name, r.target_user_id, tp.username,
    case r.target_kind
      when 'post' then (select left(p.content, 200) from public.posts p where p.id = r.target_id)
      when 'comment' then (select left(c.body, 200) from public.comments c where c.id = r.target_id)
      when 'note' then (select n.title from public.notes n where n.id = r.target_id)
      when 'message' then (select left(m.body, 200) from public.messages m where m.id = r.target_id)
      else (select pr.name from public.profiles pr where pr.id = r.target_id) end
  from public.reports r left join public.profiles rp on rp.id = r.reporter_id left join public.profiles tp on tp.id = r.target_user_id
  where r.status = 'open' order by r.created_at asc limit 100;
end $$;
create function public.moderate(p_report uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  if not public.is_moderator() then raise exception 'not allowed'; end if;
  if p_action not in ('dismiss','remove') then raise exception 'invalid action'; end if;
  select * into r from public.reports where id = p_report and status = 'open';
  if not found then raise exception 'report not found'; end if;
  if p_action = 'remove' then
    if r.target_kind = 'post' then update public.posts set status = 'removed' where id = r.target_id;
    elsif r.target_kind = 'comment' then delete from public.comments where id = r.target_id;
    elsif r.target_kind = 'note' then update public.notes set status = 'removed' where id = r.target_id;
    elsif r.target_kind = 'message' then update public.messages set body = null, attachment_path = null, attachment_kind = null, attachment_name = null, attachment_size = null, deleted_at = now() where id = r.target_id and deleted_at is null;
    else raise exception 'user reports cannot be removed here'; end if;
  end if;
  update public.reports set status = case when p_action = 'remove' then 'actioned' else 'dismissed' end, handled_by = auth.uid(), handled_at = now()
  where status = 'open' and (id = p_report or (target_kind = r.target_kind and target_id = r.target_id));
end $$;

-- account deletion removes the auth user; every table cascades from profiles. Only an anonymous reason is kept.
create table public.account_deletions (id uuid primary key default gen_random_uuid(), reason text check (char_length(reason) <= 100), created_at timestamptz not null default now());
alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from anon, authenticated;
create function public.delete_my_account(p_reason text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.account_deletions (reason) values (left(p_reason, 100));
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.report_content(text, uuid, text, text), public.is_moderator(), public.moderation_queue(), public.moderate(uuid, text), public.delete_my_account(text) from public;
grant execute on function public.report_content(text, uuid, text, text), public.is_moderator(), public.moderation_queue(), public.moderate(uuid, text), public.delete_my_account(text) to authenticated;
