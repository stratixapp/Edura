-- Phase 10: explicit API grants + robust profile creation.
--
-- Since April 2026 new Supabase projects no longer give the API roles (anon, authenticated, service_role) automatic access to tables
-- in the public schema, and from 2026-10-30 that applies to every project. Row-level security decides WHICH rows a user may touch;
-- these grants decide WHETHER the API may touch the table at all. Everything here is deliberate and minimal:
--   * column-level INSERT/UPDATE grants made in earlier migrations (posts, comments, notes, classes, profiles ...) are kept as they are
--   * tables that are only reached through server functions (answer keys, reports, download log ...) get no client grant at all
-- Safe to run on old and new projects, and safe to run more than once.

grant usage on schema public to anon, authenticated, service_role;

-- Signed-in members: read and the few direct writes the app makes (everything else goes through RPC functions)
grant select on public.profiles, public.user_suspensions, public.device_tokens, public.groups, public.conversations, public.conversation_members, public.class_enrollments to authenticated;
grant select, delete on public.follows, public.follow_requests, public.user_blocks, public.posts, public.comments, public.notes, public.classes, public.class_comments, public.notifications to authenticated;
grant select, insert, delete on public.user_mutes, public.post_hides, public.reactions, public.saves, public.group_members, public.note_saves, public.class_saves, public.class_resources, public.message_reactions to authenticated;
grant select, insert, update, delete on public.user_settings, public.certifications, public.note_ratings to authenticated;
grant select on public.messages to authenticated;
-- (INSERT/UPDATE on posts, comments, notes, classes, messages, class_enrollments, class_comments and UPDATE on profiles/groups stay column-level, granted earlier)

-- Server side (Edge Functions use the service role)
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Functions the app calls directly (RPC) or that row-level-security policies call on the member's behalf
grant execute on function public.is_username_available(text) to anon, authenticated;
grant execute on function
  public.can_view_post(uuid), public.can_view_note(uuid), public.can_view_note_file(text), public.can_view_chat_file(text), public.can_comment(uuid),
  public.can_access_conversation(uuid), public.can_send_message(uuid), public.can_access_message(uuid), public.can_join_voice(text),
  public.is_group_member(uuid), public.is_group_admin(uuid), public.is_blocked_between(uuid, uuid), public.is_private(uuid), public.is_suspended(uuid), public.is_moderator(), public.mfa_ok(),
  public.follow_user(uuid), public.follow_state(uuid), public.respond_follow_request(uuid, boolean), public.block_user(uuid), public.block_state(uuid),
  public.create_question(text, text[], int, text, uuid), public.answer_question(uuid, int), public.my_question_results(uuid[]), public.following_feed(timestamptz, int),
  public.create_group(text, text, text), public.set_member_role(uuid, uuid, text), public.open_group_chat(uuid),
  public.start_dm(uuid), public.inbox(), public.chat_info(uuid), public.mark_read(uuid), public.mark_delivered(), public.delete_message(uuid),
  public.record_download(uuid), public.learning_stats(text), public.search_people(text, int), public.suggested_people(int), public.trending_topics(),
  public.mark_notifications_read(), public.report_content(text, uuid, text, text), public.moderation_queue(), public.moderate(uuid, text), public.suspend_user(uuid, int, text), public.unsuspend_user(uuid),
  public.register_device(text, text), public.unregister_device(text)
  to authenticated;

-- Profiles are created for every new sign-up, even when the sign-up carries no (or an unusable) username, for example from an
-- email invite or the dashboard. Without this the whole sign-up failed with "Database error saving new user".
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare u text := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
begin
  if u !~ '^[a-z0-9_]{3,20}$' or exists (select 1 from public.profiles where username = u) then u := 'user' || substr(replace(new.id::text, '-', ''), 1, 12); end if;
  insert into public.profiles (id, username, name)
  values (new.id, u, coalesce(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Member'));
  return new;
end $$;

-- Accounts that signed up before the database was set up (or while the trigger was missing) get their profile now.
insert into public.profiles (id, username, name)
select u.id,
       case when lower(u.raw_user_meta_data ->> 'username') ~ '^[a-z0-9_]{3,20}$' and not exists (select 1 from public.profiles p where p.username = lower(u.raw_user_meta_data ->> 'username'))
            then lower(u.raw_user_meta_data ->> 'username') else 'user' || substr(replace(u.id::text, '-', ''), 1, 12) end,
       coalesce(nullif(btrim(u.raw_user_meta_data ->> 'name'), ''), nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'Member')
from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;
