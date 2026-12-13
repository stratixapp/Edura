-- Phase 6: conversations (DM + group chat), messages, notifications, realtime
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('dm','group')),
  group_id uuid references public.groups(id) on delete cascade,
  dm_key text unique,
  last_message_at timestamptz, last_message_preview text,
  created_at timestamptz not null default now(),
  check ((kind = 'group') = (group_id is not null)),
  check ((kind = 'dm') = (dm_key is not null))
);
create unique index conversations_group_key on public.conversations (group_id) where group_id is not null;
create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id);

-- Phase 7 will put blocks and "who can message me" in here; every send and every new DM goes through it
create function public.can_message(sender uuid, recipient uuid) returns boolean language sql stable security definer set search_path = '' as $$ select true $$;

create function public.can_access_conversation(cid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations c where c.id = cid and (
    (c.kind = 'dm' and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = auth.uid()))
    or (c.kind = 'group' and public.is_group_member(c.group_id))))
$$;
create function public.can_send_message(cid uuid) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  if not public.can_access_conversation(cid) then return false; end if;
  select kind into k from public.conversations where id = cid;
  if k = 'group' then return true; end if;
  return exists (select 1 from public.conversation_members m where m.conversation_id = cid and m.user_id <> auth.uid() and public.can_message(auth.uid(), m.user_id));
end $$;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text check (body is null or char_length(body) between 1 and 2000),
  reply_to uuid references public.messages(id) on delete set null,
  attachment_path text, attachment_kind text check (attachment_kind in ('image','file','voice')),
  attachment_name text check (char_length(attachment_name) <= 200), attachment_size bigint,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  delivered_at timestamptz, read_at timestamptz,
  check (deleted_at is not null or body is not null or attachment_path is not null),
  check (attachment_path is null or (attachment_kind is not null and attachment_name is not null and attachment_path like sender_id::text || '/%'))
);
create index messages_conv_idx on public.messages (conversation_id, created_at desc);
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
create policy "read accessible conversations" on public.conversations for select to authenticated using (public.can_access_conversation(id));
create policy "read own membership" on public.conversation_members for select to authenticated using (user_id = auth.uid());
create policy "read messages" on public.messages for select to authenticated using (public.can_access_conversation(conversation_id));
create policy "send messages" on public.messages for insert to authenticated with check (sender_id = auth.uid() and public.can_send_message(conversation_id));
revoke insert, update, delete on public.conversations, public.conversation_members from anon, authenticated;
revoke insert, update, delete on public.messages from anon, authenticated;
grant insert (conversation_id, sender_id, body, reply_to, attachment_path, attachment_kind, attachment_name, attachment_size) on public.messages to authenticated;

create function public.check_reply() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.reply_to is not null and not exists (select 1 from public.messages x where x.id = new.reply_to and x.conversation_id = new.conversation_id) then raise exception 'invalid reply'; end if;
  return new;
end $$;
create trigger messages_check_reply before insert on public.messages for each row execute function public.check_reply();
create function public.after_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = new.created_at,
    last_message_preview = case when new.body is not null then left(new.body, 80) when new.attachment_kind = 'image' then 'Photo' when new.attachment_kind = 'voice' then 'Voice message' else 'File' end
  where id = new.conversation_id;
  update public.conversation_members set last_read_at = new.created_at where conversation_id = new.conversation_id and user_id = new.sender_id;
  return null;
end $$;
create trigger messages_after_insert after insert on public.messages for each row execute function public.after_message();

create function public.start_dm(p_other uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); k text; cid uuid;
begin
  if me is null then raise exception 'not authenticated'; end if;
  if p_other is null or p_other = me or not exists (select 1 from public.profiles where id = p_other) then raise exception 'invalid recipient'; end if;
  if not public.can_message(me, p_other) then raise exception 'not allowed'; end if;
  k := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  select id into cid from public.conversations where dm_key = k;
  if cid is null then
    insert into public.conversations (kind, dm_key) values ('dm', k) on conflict (dm_key) do nothing returning id into cid;
    if cid is null then select id into cid from public.conversations where dm_key = k; end if;
  end if;
  insert into public.conversation_members (conversation_id, user_id) values (cid, me), (cid, p_other) on conflict do nothing;
  return cid;
end $$;
create function public.open_group_chat(p_group uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  if auth.uid() is null or not public.is_group_member(p_group) then raise exception 'not allowed'; end if;
  select id into cid from public.conversations where group_id = p_group;
  if cid is null then
    insert into public.conversations (kind, group_id) values ('group', p_group) on conflict (group_id) where group_id is not null do nothing returning id into cid;
    if cid is null then select id into cid from public.conversations where group_id = p_group; end if;
  end if;
  insert into public.conversation_members (conversation_id, user_id) values (cid, auth.uid()) on conflict do nothing;
  return cid;
end $$;
create function public.chat_info(p_conv uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c record; o record;
begin
  if not public.can_access_conversation(p_conv) then return null; end if;
  select * into c from public.conversations where id = p_conv;
  if c.kind = 'group' then return jsonb_build_object('kind', 'group', 'group_id', c.group_id, 'group_name', (select name from public.groups where id = c.group_id), 'other', null); end if;
  select p.id, p.username, p.name, p.avatar_url into o from public.conversation_members m join public.profiles p on p.id = m.user_id where m.conversation_id = p_conv and m.user_id <> auth.uid() limit 1;
  return jsonb_build_object('kind', 'dm', 'group_id', null, 'group_name', null, 'other', jsonb_build_object('id', o.id, 'username', o.username, 'name', o.name, 'avatar_url', o.avatar_url));
end $$;
create function public.inbox() returns table (c_id uuid, c_kind text, c_group_id uuid, c_group_name text, o_id uuid, o_username text, o_name text, o_avatar text, c_last_at timestamptz, c_preview text, c_unread int)
language sql stable security definer set search_path = '' as $$
  select c.id, c.kind, c.group_id, g.name, o.id, o.username, o.name, o.avatar_url, c.last_message_at, c.last_message_preview,
    (select count(*)::int from public.messages x where x.conversation_id = c.id and x.sender_id <> auth.uid() and x.deleted_at is null and x.created_at > me.last_read_at)
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id
  left join public.groups g on g.id = c.group_id
  left join lateral (select p.id, p.username, p.name, p.avatar_url from public.conversation_members cm join public.profiles p on p.id = cm.user_id where cm.conversation_id = c.id and cm.user_id <> auth.uid() and c.kind = 'dm' limit 1) o on true
  where me.user_id = auth.uid() and (c.kind = 'dm' or public.is_group_member(c.group_id))
  order by c.last_message_at desc nulls last limit 100
$$;
create function public.mark_read(p_conv uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_access_conversation(p_conv) then raise exception 'not allowed'; end if;
  update public.conversation_members set last_read_at = now() where conversation_id = p_conv and user_id = auth.uid();
  if (select kind from public.conversations where id = p_conv) = 'dm' then
    update public.messages set delivered_at = coalesce(delivered_at, now()), read_at = now() where conversation_id = p_conv and sender_id <> auth.uid() and read_at is null;
  end if;
end $$;
create function public.mark_delivered() returns void language sql security definer set search_path = '' as $$
  update public.messages m set delivered_at = now()
  where m.delivered_at is null and m.sender_id <> auth.uid()
    and exists (select 1 from public.conversation_members cm join public.conversations c on c.id = cm.conversation_id where cm.conversation_id = m.conversation_id and cm.user_id = auth.uid() and c.kind = 'dm')
$$;
create function public.delete_message(p_id uuid) returns text language plpgsql security definer set search_path = '' as $$
declare p text;
begin
  select attachment_path into p from public.messages where id = p_id and sender_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'not allowed'; end if;
  update public.messages set body = null, attachment_path = null, attachment_kind = null, attachment_name = null, attachment_size = null, deleted_at = now() where id = p_id;
  return p;
end $$;
revoke all on function public.start_dm(uuid), public.open_group_chat(uuid), public.chat_info(uuid), public.inbox(), public.mark_read(uuid), public.mark_delivered(), public.delete_message(uuid),
  public.can_access_conversation(uuid), public.can_send_message(uuid), public.can_message(uuid, uuid) from public;
grant execute on function public.start_dm(uuid), public.open_group_chat(uuid), public.chat_info(uuid), public.inbox(), public.mark_read(uuid), public.mark_delivered(), public.delete_message(uuid),
  public.can_access_conversation(uuid), public.can_send_message(uuid) to authenticated;

create function public.can_view_chat_file(fname text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.messages m where m.attachment_path = fname and public.can_access_conversation(m.conversation_id))
$$;
revoke all on function public.can_view_chat_file(text) from public; grant execute on function public.can_view_chat_file(text) to authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('chat-files', 'chat-files', false, 10485760, array[
  'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation','image/jpeg','image/png','image/webp','audio/webm','audio/ogg','audio/mp4','audio/mpeg']) on conflict (id) do nothing;
create policy "chat files own insert" on storage.objects for insert to authenticated with check (bucket_id = 'chat-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "chat files own or visible select" on storage.objects for select to authenticated using (bucket_id = 'chat-files' and ((storage.foldername(name))[1] = auth.uid()::text or public.can_view_chat_file(name)));
create policy "chat files own delete" on storage.objects for delete to authenticated using (bucket_id = 'chat-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- notifications are only ever created by triggers
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('helpful','comment','reply','mention','follow','group_join','class_enroll','milestone')),
  actor_id uuid references public.profiles(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  class_id uuid references public.classes(id) on delete cascade,
  note_id uuid references public.notes(id) on delete cascade,
  meta jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create unique index notifications_dedup on public.notifications (user_id, kind, actor_id, coalesce(post_id, group_id, class_id, note_id, actor_id));
alter table public.notifications enable row level security;
create policy "read own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "delete own notifications" on public.notifications for delete to authenticated using (user_id = auth.uid());
revoke insert, update on public.notifications from anon, authenticated;
create function public.mark_notifications_read() returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;
revoke all on function public.mark_notifications_read() from public; grant execute on function public.mark_notifications_read() to authenticated;

create function public.notify(p_user uuid, p_kind text, p_actor uuid, p_post uuid, p_group uuid, p_class uuid, p_note uuid, p_meta jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_user is not distinct from p_actor then return; end if;
  insert into public.notifications (user_id, kind, actor_id, post_id, group_id, class_id, note_id, meta)
  values (p_user, p_kind, p_actor, p_post, p_group, p_class, p_note, coalesce(p_meta, '{}'::jsonb)) on conflict do nothing;
end $$;
revoke all on function public.notify(uuid, text, uuid, uuid, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
create function public.notify_mentions(p_actor uuid, p_body text, p_post uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select p.id from public.profiles p where p.username in (select distinct t.m[1] from regexp_matches(lower(p_body), '@([a-z0-9_]{3,20})', 'g') as t(m) limit 10) loop
    perform public.notify(r.id, 'mention', p_actor, p_post, null, null, null, null);
  end loop;
end $$;
revoke all on function public.notify_mentions(uuid, text, uuid) from public, anon, authenticated;

create function public.trg_notify_reaction() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.notify((select author_id from public.posts where id = new.post_id), 'helpful', new.user_id, new.post_id, null, null, null, null); return null; end $$;
create trigger notify_reaction after insert on public.reactions for each row execute function public.trg_notify_reaction();
create function public.trg_notify_comment() returns trigger language plpgsql security definer set search_path = '' as $$
declare pa uuid; ca uuid;
begin
  select author_id into pa from public.posts where id = new.post_id;
  if new.parent_id is not null then
    select author_id into ca from public.comments where id = new.parent_id;
    perform public.notify(ca, 'reply', new.author_id, new.post_id, null, null, null, null);
  end if;
  if pa is distinct from ca then perform public.notify(pa, 'comment', new.author_id, new.post_id, null, null, null, null); end if;
  perform public.notify_mentions(new.author_id, new.body, new.post_id);
  return null;
end $$;
create trigger notify_comment after insert on public.comments for each row execute function public.trg_notify_comment();
create function public.trg_notify_post() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.notify_mentions(new.author_id, new.content, new.id); return null; end $$;
create trigger notify_post after insert on public.posts for each row execute function public.trg_notify_post();
create function public.trg_notify_follow() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.notify(new.followee_id, 'follow', new.follower_id, null, null, null, null, null); return null; end $$;
create trigger notify_follow after insert on public.follows for each row execute function public.trg_notify_follow();
create function public.trg_notify_group_join() returns trigger language plpgsql security definer set search_path = '' as $$
declare o uuid; g text;
begin
  if new.role = 'owner' then return null; end if;
  select user_id into o from public.group_members where group_id = new.group_id and role = 'owner' limit 1;
  select name into g from public.groups where id = new.group_id;
  perform public.notify(o, 'group_join', new.user_id, null, new.group_id, null, null, jsonb_build_object('name', g));
  return null;
end $$;
create trigger notify_group_join after insert on public.group_members for each row execute function public.trg_notify_group_join();
create function public.trg_notify_enroll() returns trigger language plpgsql security definer set search_path = '' as $$
declare i uuid; t text;
begin
  select instructor_id, title into i, t from public.classes where id = new.class_id;
  perform public.notify(i, 'class_enroll', new.user_id, null, null, new.class_id, null, jsonb_build_object('name', t));
  return null;
end $$;
create trigger notify_enroll after insert on public.class_enrollments for each row execute function public.trg_notify_enroll();
create function public.trg_notify_milestone() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.notify(new.author_id, 'milestone', null, null, null, null, new.id, jsonb_build_object('downloads', new.download_count, 'title', new.title)); return null; end $$;
create trigger notify_milestone after update of download_count on public.notes for each row
  when (new.download_count in (100, 500, 1000) and new.download_count > old.download_count) execute function public.trg_notify_milestone();

alter publication supabase_realtime add table public.messages, public.notifications;

-- voice rooms: Realtime presence on private channels named voice:<group id>, members only
create function public.can_join_voice(t text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if t !~ '^voice:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  return public.is_group_member(substr(t, 7)::uuid);
end $$;
revoke all on function public.can_join_voice(text) from public; grant execute on function public.can_join_voice(text) to authenticated;
do $$ begin
  create policy "voice rooms read" on realtime.messages for select to authenticated using (public.can_join_voice((select realtime.topic())));
  create policy "voice rooms write" on realtime.messages for insert to authenticated with check (public.can_join_voice((select realtime.topic())));
exception when others then raise notice 'Skipped realtime.messages policies (%). Voice room presence will not connect until they exist.', sqlerrm;
end $$;
