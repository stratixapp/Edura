-- Phase 4: groups, memberships, roles, group posts
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 3 and 60),
  description text not null default '' check (char_length(description) <= 500),
  category text not null default 'General' check (char_length(category) <= 40),
  member_count int not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index groups_name_key on public.groups (lower(btrim(name)));
create index groups_popular_idx on public.groups (member_count desc);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members(user_id);

create function public.is_group_member(gid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = gid and m.user_id = auth.uid())
$$;
create function public.is_group_admin(gid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = gid and m.user_id = auth.uid() and m.role in ('owner','admin'))
$$;
revoke all on function public.is_group_member(uuid), public.is_group_admin(uuid) from public;
grant execute on function public.is_group_member(uuid), public.is_group_admin(uuid) to authenticated;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
create policy "groups readable" on public.groups for select to authenticated using (true);
create policy "admins edit group" on public.groups for update to authenticated using (public.is_group_admin(id)) with check (public.is_group_admin(id));
revoke insert, update, delete on public.groups from anon, authenticated;
grant update (name, description, category) on public.groups to authenticated;

create policy "members readable" on public.group_members for select to authenticated using (true);
create policy "join as self" on public.group_members for insert to authenticated with check (user_id = auth.uid() and role = 'member');
create policy "leave or be removed" on public.group_members for delete to authenticated
  using ((user_id = auth.uid() and role <> 'owner') or (role = 'member' and public.is_group_admin(group_id)));
revoke update on public.group_members from anon, authenticated;

create function public.bump_members() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.groups set member_count = member_count + 1 where id = new.group_id;
  else update public.groups set member_count = greatest(member_count - 1, 0) where id = old.group_id; end if;
  return null;
end $$;
create trigger group_members_count after insert or delete on public.group_members for each row execute function public.bump_members();

create function public.create_group(p_name text, p_description text, p_category text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if (select count(*) from public.groups where created_by = auth.uid()) >= 5 then raise exception 'group limit reached'; end if;
  insert into public.groups (name, description, category, created_by)
  values (btrim(p_name), coalesce(p_description, ''), coalesce(nullif(btrim(p_category), ''), 'General'), auth.uid()) returning id into gid;
  insert into public.group_members (group_id, user_id, role) values (gid, auth.uid(), 'owner');
  return gid;
end $$;

create function public.set_member_role(p_group uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_role not in ('admin','member') then raise exception 'invalid role'; end if;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = auth.uid() and role = 'owner') then raise exception 'not allowed'; end if;
  update public.group_members set role = p_role where group_id = p_group and user_id = p_user and role <> 'owner';
end $$;

-- posts can now belong to a group; group posts are visible to members only
alter table public.posts add column group_id uuid references public.groups(id) on delete cascade;
alter table public.posts drop constraint posts_visibility_check;
alter table public.posts add constraint posts_visibility_check check (visibility in ('everyone','followers','group'));
alter table public.posts add constraint posts_group_visibility_chk check ((group_id is not null) = (visibility = 'group'));
create index posts_group_idx on public.posts (group_id, created_at desc) where group_id is not null;
grant insert (group_id) on public.posts to authenticated;

create or replace function public.can_view_post(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.id = pid and (
    p.author_id = auth.uid() or (p.status = 'active' and (
      p.visibility = 'everyone'
      or (p.visibility = 'followers' and exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id))
      or (p.visibility = 'group' and exists (select 1 from public.group_members m where m.group_id = p.group_id and m.user_id = auth.uid()))))))
$$;

drop policy "create own posts" on public.posts;
create policy "create own posts" on public.posts for insert to authenticated
  with check (author_id = auth.uid() and type in ('text','image') and (group_id is null or public.is_group_member(group_id)));
create policy "group admins remove group posts" on public.posts for delete to authenticated using (group_id is not null and public.is_group_admin(group_id));

drop function public.create_question(text, text[], int, text);
create function public.create_question(p_content text, p_options text[], p_correct int, p_visibility text default 'everyone', p_group uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if cardinality(p_options) not between 2 and 4 or p_correct < 0 or p_correct >= cardinality(p_options) then raise exception 'invalid question'; end if;
  if exists (select 1 from unnest(p_options) o where char_length(btrim(o)) not between 1 and 200) then raise exception 'invalid option'; end if;
  if p_visibility not in ('everyone','followers','group') or (p_visibility = 'group') <> (p_group is not null) then raise exception 'invalid visibility'; end if;
  if p_group is not null and not public.is_group_member(p_group) then raise exception 'not a member'; end if;
  insert into public.posts (author_id, type, content, options, visibility, group_id) values (auth.uid(), 'question', p_content, to_jsonb(p_options), p_visibility, p_group) returning id into pid;
  insert into public.question_keys values (pid, p_correct);
  return pid;
end $$;

revoke all on function public.create_group(text, text, text), public.set_member_role(uuid, uuid, text), public.create_question(text, text[], int, text, uuid) from public;
grant execute on function public.create_group(text, text, text), public.set_member_role(uuid, uuid, text), public.create_question(text, text[], int, text, uuid) to authenticated;
