-- Phase 9: constraint hotfix, private accounts + follow requests, suspensions, MFA enforcement, message reactions,
-- class comments, certificate images, device tokens + push/email dispatch, media cleanup support.

-- 0. Hotfix (safe to run on databases that already ran 0004/0005 with the inverted check): group posts/notes need a group, everything else must not have one
alter table public.posts drop constraint if exists posts_group_visibility_chk;
alter table public.posts add constraint posts_group_visibility_chk check ((group_id is not null) = (visibility = 'group'));
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'public.notes'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%group_id%visibility%' loop
    execute format('alter table public.notes drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.notes add constraint notes_group_visibility_chk check ((group_id is not null) = (visibility = 'group'));
alter table public.posts add column if not exists moderated_at timestamptz;
alter table public.notes add column if not exists moderated_at timestamptz;

-- 1. Settings: private account, push / message / email notification switches
alter table public.user_settings
  add column private_account boolean not null default false,
  add column notify_push boolean not null default true,
  add column notify_messages boolean not null default true,
  add column notify_email boolean not null default false,
  add column last_digest_at timestamptz;

-- 2. Suspensions (read-only mode). Moderators manage them, the user can only see their own.
create table public.user_suspensions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  until timestamptz not null, reason text check (char_length(reason) <= 300),
  created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now()
);
alter table public.user_suspensions enable row level security;
create policy "own suspension read" on public.user_suspensions for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.user_suspensions from anon, authenticated;
create function public.is_suspended(uid uuid default auth.uid()) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_suspensions where user_id = uid and until > now())
$$;
create function public.suspend_user(p_user uuid, p_days int, p_reason text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator() then raise exception 'not allowed'; end if;
  if p_user = auth.uid() or exists (select 1 from public.profiles where id = p_user and is_moderator) then raise exception 'cannot suspend this user'; end if;
  if p_days < 1 or p_days > 365 then raise exception 'invalid duration'; end if;
  insert into public.user_suspensions (user_id, until, reason, created_by) values (p_user, now() + make_interval(days => p_days), left(p_reason, 300), auth.uid())
  on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, created_by = excluded.created_by, created_at = now();
end $$;
create function public.unsuspend_user(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator() then raise exception 'not allowed'; end if;
  delete from public.user_suspensions where user_id = p_user;
end $$;

-- 3. Two-factor enforcement in the database: once a user has a verified TOTP factor, protected writes need an aal2 session
create function public.mfa_ok() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;

-- 4. Private accounts and follow requests. Following now always goes through follow_user().
create table public.follow_requests (
  requester_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (requester_id, target_id), check (requester_id <> target_id)
);
create index follow_requests_target_idx on public.follow_requests (target_id, created_at desc);
alter table public.follow_requests enable row level security;
create policy "see requests involving me" on public.follow_requests for select to authenticated using (requester_id = auth.uid() or target_id = auth.uid());
create policy "cancel my request" on public.follow_requests for delete to authenticated using (requester_id = auth.uid());
revoke insert, update on public.follow_requests from anon, authenticated;
create function public.is_private(uid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private_account from public.user_settings where user_id = uid), false)
$$;
drop policy "follow as self" on public.follows;
revoke insert on public.follows from anon, authenticated;
create function public.follow_user(p_target uuid) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_target is null or p_target = me or not exists (select 1 from public.profiles where id = p_target) then raise exception 'invalid user'; end if;
  if public.is_blocked_between(me, p_target) or public.is_suspended(me) then raise exception 'not allowed'; end if;
  if exists (select 1 from public.follows where follower_id = me and followee_id = p_target) then return 'following'; end if;
  if public.is_private(p_target) then
    insert into public.follow_requests (requester_id, target_id) values (me, p_target) on conflict do nothing;
    perform public.notify(p_target, 'follow_request', me, null, null, null, null, null);
    return 'requested';
  end if;
  insert into public.follows (follower_id, followee_id) values (me, p_target) on conflict do nothing;
  return 'following';
end $$;
create function public.respond_follow_request(p_requester uuid, p_accept boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.follow_requests where requester_id = p_requester and target_id = auth.uid()) then raise exception 'request not found'; end if;
  delete from public.follow_requests where requester_id = p_requester and target_id = auth.uid();
  if p_accept and not public.is_blocked_between(auth.uid(), p_requester) then
    insert into public.follows (follower_id, followee_id) values (p_requester, auth.uid()) on conflict do nothing;
    perform public.notify(p_requester, 'follow_accepted', auth.uid(), null, null, null, null, null);
  end if;
end $$;
create function public.follow_state(p_target uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.follows where follower_id = auth.uid() and followee_id = p_target) then 'following'
              when exists (select 1 from public.follow_requests where requester_id = auth.uid() and target_id = p_target) then 'requested' else 'none' end
$$;
-- going public approves everyone who was waiting
create function public.trg_privacy_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.private_account and not new.private_account then
    insert into public.follows (follower_id, followee_id) select requester_id, target_id from public.follow_requests where target_id = new.user_id on conflict do nothing;
    delete from public.follow_requests where target_id = new.user_id;
  end if;
  return null;
end $$;
create trigger user_settings_privacy after update of private_account on public.user_settings for each row execute function public.trg_privacy_change();

create or replace function public.can_view_post(pid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.id = pid and (
    p.author_id = auth.uid() or (p.status = 'active' and not public.is_blocked_between(auth.uid(), p.author_id) and (
      (p.visibility = 'everyone' and (not public.is_private(p.author_id) or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id)))
      or (p.visibility = 'followers' and exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id))
      or (p.visibility = 'group' and exists (select 1 from public.group_members m where m.group_id = p.group_id and m.user_id = auth.uid()))))))
$$;
create or replace function public.can_view_note(nid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.notes n where n.id = nid and (n.author_id = auth.uid() or (n.status = 'active' and not public.is_blocked_between(auth.uid(), n.author_id) and (
    (n.visibility = 'everyone' and (not public.is_private(n.author_id) or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = n.author_id)))
    or (n.visibility = 'group' and exists (select 1 from public.group_members m where m.group_id = n.group_id and m.user_id = auth.uid()))))))
$$;
create or replace function public.can_message(sender uuid, recipient uuid) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare s text;
begin
  if sender is null or recipient is null or sender = recipient or public.is_suspended(sender) then return false; end if;
  if public.is_blocked_between(sender, recipient) then return false; end if;
  select coalesce((select who_can_message from public.user_settings where user_id = recipient), 'everyone') into s;
  if s = 'everyone' then return true; elsif s = 'nobody' then return false; end if;
  return exists (select 1 from public.follows where follower_id = sender and followee_id = recipient);
end $$;

-- 5. Notification kinds
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('helpful','comment','reply','mention','follow','follow_request','follow_accepted','group_join','class_enroll','class_reminder','class_comment','milestone'));

-- 6. Message reactions
create function public.can_access_message(mid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.messages m where m.id = mid and public.can_access_conversation(m.conversation_id) and (m.sender_id = auth.uid() or not public.is_blocked_between(auth.uid(), m.sender_id)))
$$;
create table public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('like','love','laugh','wow','thanks')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, kind)
);
alter table public.message_reactions enable row level security;
create policy "read message reactions" on public.message_reactions for select to authenticated using (public.can_access_message(message_id));
create policy "react to message" on public.message_reactions for insert to authenticated with check (user_id = auth.uid() and public.can_access_message(message_id));
create policy "remove my message reaction" on public.message_reactions for delete to authenticated using (user_id = auth.uid());

-- 7. Class comments
create table public.class_comments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index class_comments_idx on public.class_comments (class_id, created_at);
alter table public.class_comments enable row level security;
create policy "read class comments" on public.class_comments for select to authenticated using (not public.is_blocked_between(auth.uid(), author_id));
create policy "comment on class" on public.class_comments for insert to authenticated with check (author_id = auth.uid());
create policy "delete class comment" on public.class_comments for delete to authenticated
  using (author_id = auth.uid() or exists (select 1 from public.classes c where c.id = class_id and c.instructor_id = auth.uid()));
revoke insert on public.class_comments from anon, authenticated;
grant insert (class_id, author_id, body) on public.class_comments to authenticated;
create function public.trg_notify_class_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare i uuid; t text;
begin
  select instructor_id, title into i, t from public.classes where id = new.class_id;
  perform public.notify(i, 'class_comment', new.author_id, null, null, new.class_id, null, jsonb_build_object('name', t));
  return null;
end $$;
create trigger notify_class_comment after insert on public.class_comments for each row execute function public.trg_notify_class_comment();

-- 8. Certificate images (private bucket, readable by signed-in users because certificates are shown on profiles)
alter table public.certifications add column image_path text check (image_path is null or image_path like user_id::text || '/%');
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('certificates', 'certificates', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
create policy "certificates own insert" on storage.objects for insert to authenticated with check (bucket_id = 'certificates' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "certificates signed-in read" on storage.objects for select to authenticated using (bucket_id = 'certificates');
create policy "certificates own delete" on storage.objects for delete to authenticated using (bucket_id = 'certificates' and (storage.foldername(name))[1] = auth.uid()::text);

-- 9. Reports and moderation for class comments, plus moderation timestamps for later media cleanup
alter table public.reports drop constraint reports_target_kind_check;
alter table public.reports add constraint reports_target_kind_check check (target_kind in ('post','comment','user','note','message','class_comment'));
create or replace function public.report_content(p_kind text, p_target uuid, p_reason text, p_details text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare tu uuid; pid uuid; n int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_reason not in ('Spam','Harassment','Hate','Misinformation','Copyright','Inappropriate content','Other') then raise exception 'invalid reason'; end if;
  select count(*) into n from public.reports where reporter_id = auth.uid() and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'report limit reached'; end if;
  if p_kind = 'post' then select author_id into tu from public.posts where id = p_target and public.can_view_post(p_target); pid := p_target;
  elsif p_kind = 'comment' then select c.author_id, c.post_id into tu, pid from public.comments c where c.id = p_target and public.can_view_post(c.post_id);
  elsif p_kind = 'class_comment' then select author_id into tu from public.class_comments where id = p_target;
  elsif p_kind = 'note' then select author_id into tu from public.notes where id = p_target and public.can_view_note(p_target);
  elsif p_kind = 'message' then select m.sender_id into tu from public.messages m where m.id = p_target and public.can_access_conversation(m.conversation_id);
  elsif p_kind = 'user' then select id into tu from public.profiles where id = p_target;
  else raise exception 'invalid kind'; end if;
  if tu is null then raise exception 'target not found'; end if;
  if tu = auth.uid() then raise exception 'cannot report yourself'; end if;
  insert into public.reports (reporter_id, target_kind, target_id, target_user_id, post_id, reason, details)
  values (auth.uid(), p_kind, p_target, tu, pid, p_reason, nullif(btrim(p_details), '')) on conflict do nothing;
end $$;
create or replace function public.moderation_queue() returns table (report_id uuid, kind text, target_id uuid, post_id uuid, reason text, details text, created_at timestamptz, reporter_name text, target_user_id uuid, target_username text, snippet text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_moderator() then raise exception 'not allowed'; end if;
  return query select r.id, r.target_kind, r.target_id, r.post_id, r.reason, r.details, r.created_at, rp.name, r.target_user_id, tp.username,
    case r.target_kind
      when 'post' then (select left(p.content, 200) from public.posts p where p.id = r.target_id)
      when 'comment' then (select left(c.body, 200) from public.comments c where c.id = r.target_id)
      when 'class_comment' then (select left(cc.body, 200) from public.class_comments cc where cc.id = r.target_id)
      when 'note' then (select n.title from public.notes n where n.id = r.target_id)
      when 'message' then (select left(m.body, 200) from public.messages m where m.id = r.target_id)
      else (select pr.name from public.profiles pr where pr.id = r.target_id) end
  from public.reports r left join public.profiles rp on rp.id = r.reporter_id left join public.profiles tp on tp.id = r.target_user_id
  where r.status = 'open' order by r.created_at asc limit 100;
end $$;
create or replace function public.moderate(p_report uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  if not public.is_moderator() then raise exception 'not allowed'; end if;
  if p_action not in ('dismiss','remove') then raise exception 'invalid action'; end if;
  select * into r from public.reports where id = p_report and status = 'open';
  if not found then raise exception 'report not found'; end if;
  if p_action = 'remove' then
    if r.target_kind = 'post' then update public.posts set status = 'removed', moderated_at = now() where id = r.target_id;
    elsif r.target_kind = 'comment' then delete from public.comments where id = r.target_id;
    elsif r.target_kind = 'class_comment' then delete from public.class_comments where id = r.target_id;
    elsif r.target_kind = 'note' then update public.notes set status = 'removed', moderated_at = now() where id = r.target_id;
    elsif r.target_kind = 'message' then update public.messages set body = null, attachment_path = null, attachment_kind = null, attachment_name = null, attachment_size = null, deleted_at = now() where id = r.target_id and deleted_at is null;
    else raise exception 'user reports cannot be removed here'; end if;
  end if;
  update public.reports set status = case when p_action = 'remove' then 'actioned' else 'dismissed' end, handled_by = auth.uid(), handled_at = now()
  where status = 'open' and (id = p_report or (target_kind = r.target_kind and target_id = r.target_id));
end $$;

-- 10. Questions and groups are created by definer functions, so they must honour suspensions themselves
create or replace function public.create_question(p_content text, p_options text[], p_correct int, p_visibility text default 'everyone', p_group uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if public.is_suspended() or not public.mfa_ok() then raise exception 'not allowed'; end if;
  if cardinality(p_options) not between 2 and 4 or p_correct < 0 or p_correct >= cardinality(p_options) then raise exception 'invalid question'; end if;
  if exists (select 1 from unnest(p_options) o where char_length(btrim(o)) not between 1 and 200) then raise exception 'invalid option'; end if;
  if p_visibility not in ('everyone','followers','group') or (p_visibility = 'group') <> (p_group is not null) then raise exception 'invalid visibility'; end if;
  if p_group is not null and not public.is_group_member(p_group) then raise exception 'not a member'; end if;
  insert into public.posts (author_id, type, content, options, visibility, group_id) values (auth.uid(), 'question', p_content, to_jsonb(p_options), p_visibility, p_group) returning id into pid;
  insert into public.question_keys values (pid, p_correct);
  return pid;
end $$;
create or replace function public.create_group(p_name text, p_description text, p_category text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  if auth.uid() is null or public.is_suspended() then raise exception 'not allowed'; end if;
  if (select count(*) from public.groups where created_by = auth.uid()) >= 5 then raise exception 'group limit reached'; end if;
  insert into public.groups (name, description, category, created_by)
  values (btrim(p_name), coalesce(p_description, ''), coalesce(nullif(btrim(p_category), ''), 'General'), auth.uid()) returning id into gid;
  insert into public.group_members (group_id, user_id, role) values (gid, auth.uid(), 'owner');
  return gid;
end $$;

-- 11. Restrictive policies: suspended users are read-only, and protected writes need MFA when a factor is enrolled
create policy "not suspended: posts" on public.posts as restrictive for insert to authenticated with check (not public.is_suspended());
create policy "not suspended: comments" on public.comments as restrictive for insert to authenticated with check (not public.is_suspended());
create policy "not suspended: messages" on public.messages as restrictive for insert to authenticated with check (not public.is_suspended());
create policy "not suspended: notes" on public.notes as restrictive for insert to authenticated with check (not public.is_suspended());
create policy "not suspended: class comments" on public.class_comments as restrictive for insert to authenticated with check (not public.is_suspended());
create policy "not suspended: message reactions" on public.message_reactions as restrictive for insert to authenticated with check (not public.is_suspended());
create policy "mfa: posts write" on public.posts as restrictive for insert to authenticated with check (public.mfa_ok());
create policy "mfa: posts change" on public.posts as restrictive for update to authenticated using (public.mfa_ok());
create policy "mfa: posts remove" on public.posts as restrictive for delete to authenticated using (public.mfa_ok());
create policy "mfa: comments write" on public.comments as restrictive for insert to authenticated with check (public.mfa_ok());
create policy "mfa: notes write" on public.notes as restrictive for insert to authenticated with check (public.mfa_ok());
create policy "mfa: messages" on public.messages as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());
create policy "mfa: settings" on public.user_settings as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());
create policy "mfa: profile edits" on public.profiles as restrictive for update to authenticated using (public.mfa_ok());

-- 12. Device tokens for push notifications
create table public.device_tokens (
  token text primary key check (char_length(token) between 20 and 4096),
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('android','ios','web')),
  updated_at timestamptz not null default now()
);
create index device_tokens_user_idx on public.device_tokens (user_id);
alter table public.device_tokens enable row level security;
create policy "own devices read" on public.device_tokens for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.device_tokens from anon, authenticated;
create function public.register_device(p_token text, p_platform text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.device_tokens (token, user_id, platform) values (p_token, auth.uid(), p_platform)
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
end $$;
create function public.unregister_device(p_token text) returns void language sql security definer set search_path = '' as $$
  delete from public.device_tokens where token = p_token and user_id = auth.uid()
$$;

-- 13. Calling Edge Functions from the database. Secrets live in Supabase Vault: edura_functions_url, edura_webhook_secret.
-- If they are not set, or pg_net is missing, these functions silently do nothing and never block a write.
create function public.trigger_edge(p_path text, p_body jsonb default '{}'::jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u text; s text;
begin
  select decrypted_secret into u from vault.decrypted_secrets where name = 'edura_functions_url';
  select decrypted_secret into s from vault.decrypted_secrets where name = 'edura_webhook_secret';
  if u is null or s is null then return; end if;
  perform net.http_post(url := rtrim(u, '/') || '/' || p_path, headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', s), body := p_body, timeout_milliseconds := 3000);
exception when others then null;
end $$;
create function public.trg_dispatch_notification() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.trigger_edge('push', jsonb_build_object('type', 'notification', 'id', new.id)); return null; end $$;
create function public.trg_dispatch_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.trigger_edge('push', jsonb_build_object('type', 'message', 'id', new.id)); return null; end $$;
create trigger dispatch_notification after insert on public.notifications for each row execute function public.trg_dispatch_notification();
create trigger dispatch_message after insert on public.messages for each row execute function public.trg_dispatch_message();
revoke all on function public.trigger_edge(text, jsonb) from public, anon, authenticated;

alter publication supabase_realtime add table public.message_reactions;

-- 14. Grants for the new functions
revoke all on function public.is_suspended(uuid), public.suspend_user(uuid, int, text), public.unsuspend_user(uuid), public.mfa_ok(), public.is_private(uuid), public.follow_user(uuid),
  public.respond_follow_request(uuid, boolean), public.follow_state(uuid), public.can_access_message(uuid), public.register_device(text, text), public.unregister_device(text) from public;
grant execute on function public.is_suspended(uuid), public.suspend_user(uuid, int, text), public.unsuspend_user(uuid), public.mfa_ok(), public.is_private(uuid), public.follow_user(uuid),
  public.respond_follow_request(uuid, boolean), public.follow_state(uuid), public.can_access_message(uuid), public.register_device(text, text), public.unregister_device(text) to authenticated;
-- account deletion now runs in the delete-account Edge Function (it also removes storage files); the SQL shortcut is retired
revoke execute on function public.delete_my_account(text) from authenticated;

-- 15. Scheduled jobs (pg_cron): daily email digest and weekly media cleanup
do $$ begin
  perform cron.schedule('edura-daily-digest', '0 3 * * *', $c$select public.trigger_edge('daily-digest')$c$);
  perform cron.schedule('edura-media-cleanup', '0 4 * * 0', $c$select public.trigger_edge('cleanup')$c$);
exception when others then
  raise notice 'pg_cron jobs not scheduled (%). Enable pg_cron, then schedule public.trigger_edge(''daily-digest'') daily and public.trigger_edge(''cleanup'') weekly.', sqlerrm;
end $$;
