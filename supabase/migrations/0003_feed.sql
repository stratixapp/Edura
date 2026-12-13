-- Phase 3: follows, posts, comments, helpful, saves, MCQ questions
create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id), check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows(followee_id);
alter table public.follows enable row level security;
create policy "follows readable" on public.follows for select to authenticated using (true);
create policy "follow as self" on public.follows for insert to authenticated with check (follower_id = auth.uid());
create policy "unfollow as self" on public.follows for delete to authenticated using (follower_id = auth.uid());

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('text','image','question')),
  content text not null check (char_length(content) between 1 and 2000),
  media_path text check (media_path is null or media_path like author_id::text || '/%'),
  options jsonb,
  visibility text not null default 'everyone' check (visibility in ('everyone','followers')),
  status text not null default 'active' check (status in ('active','hidden','removed')),
  helpful_count int not null default 0, comment_count int not null default 0, save_count int not null default 0,
  created_at timestamptz not null default now(), edited_at timestamptz
);
create index posts_feed_idx on public.posts(created_at desc);
create index posts_author_idx on public.posts(author_id, created_at desc);
alter table public.posts enable row level security;

-- single source of truth for "can this user see this post"
create function public.can_view_post(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.id = pid and (
    p.author_id = auth.uid() or (p.status = 'active' and (p.visibility = 'everyone' or exists (
      select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id)))))
$$;
revoke all on function public.can_view_post(uuid) from public;
grant execute on function public.can_view_post(uuid) to authenticated;

create policy "view posts" on public.posts for select to authenticated using (author_id = auth.uid() or public.can_view_post(id));
create policy "create own posts" on public.posts for insert to authenticated with check (author_id = auth.uid() and type in ('text','image'));
create policy "edit own posts" on public.posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "delete own posts" on public.posts for delete to authenticated using (author_id = auth.uid());
-- users can never write counters, status or options directly
revoke insert, update on public.posts from anon, authenticated;
grant insert (author_id, type, content, media_path, visibility) on public.posts to authenticated;
grant update (content, visibility, edited_at) on public.posts to authenticated;

create table public.reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'helpful' check (kind = 'helpful'),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);
alter table public.reactions enable row level security;
create policy "own reactions read" on public.reactions for select to authenticated using (user_id = auth.uid());
create policy "react as self" on public.reactions for insert to authenticated with check (user_id = auth.uid() and public.can_view_post(post_id));
create policy "unreact as self" on public.reactions for delete to authenticated using (user_id = auth.uid());

create table public.saves (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index saves_user_idx on public.saves(user_id, created_at desc);
alter table public.saves enable row level security;
create policy "own saves read" on public.saves for select to authenticated using (user_id = auth.uid());
create policy "save as self" on public.saves for insert to authenticated with check (user_id = auth.uid() and public.can_view_post(post_id));
create policy "unsave as self" on public.saves for delete to authenticated using (user_id = auth.uid());

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index comments_post_idx on public.comments(post_id, created_at);
alter table public.comments enable row level security;
create policy "view comments" on public.comments for select to authenticated using (public.can_view_post(post_id));
create policy "comment as self" on public.comments for insert to authenticated with check (author_id = auth.uid() and public.can_view_post(post_id));
create policy "delete own comment" on public.comments for delete to authenticated using (author_id = auth.uid());
revoke insert on public.comments from anon, authenticated;
grant insert (post_id, parent_id, author_id, body) on public.comments to authenticated;

-- replies are one level deep and must belong to the same post
create function public.check_comment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.comments c where c.id = new.parent_id and c.post_id = new.post_id and c.parent_id is null)
  then raise exception 'invalid parent comment'; end if;
  return new;
end $$;
create trigger comments_check before insert on public.comments for each row execute function public.check_comment();

-- denormalised counters, only ever changed here
create function public.bump_counter() returns trigger language plpgsql security definer set search_path = '' as $$
declare col text := tg_argv[0]; pid uuid; d int;
begin
  if tg_op = 'INSERT' then pid := new.post_id; d := 1; else pid := old.post_id; d := -1; end if;
  execute format('update public.posts set %I = greatest(%I + $1, 0) where id = $2', col, col) using d, pid;
  return null;
end $$;
create trigger reactions_count after insert or delete on public.reactions for each row execute function public.bump_counter('helpful_count');
create trigger saves_count after insert or delete on public.saves for each row execute function public.bump_counter('save_count');
create trigger comments_count after insert or delete on public.comments for each row execute function public.bump_counter('comment_count');

-- MCQ: the answer key is never readable by clients, only revealed after answering
create table public.question_keys (post_id uuid primary key references public.posts(id) on delete cascade, correct int not null check (correct between 0 and 3));
create table public.question_attempts (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  choice int not null check (choice between 0 and 3), created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.question_keys enable row level security;
alter table public.question_attempts enable row level security;
revoke all on public.question_keys, public.question_attempts from anon, authenticated;

create function public.create_question(p_content text, p_options text[], p_correct int, p_visibility text default 'everyone') returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if cardinality(p_options) not between 2 and 4 or p_correct < 0 or p_correct >= cardinality(p_options) then raise exception 'invalid question'; end if;
  if exists (select 1 from unnest(p_options) o where char_length(btrim(o)) not between 1 and 200) then raise exception 'invalid option'; end if;
  if p_visibility not in ('everyone','followers') then raise exception 'invalid visibility'; end if;
  insert into public.posts (author_id, type, content, options, visibility) values (auth.uid(), 'question', p_content, to_jsonb(p_options), p_visibility) returning id into pid;
  insert into public.question_keys values (pid, p_correct);
  return pid;
end $$;

create function public.answer_question(p_post uuid, p_choice int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k int; c int; n int;
begin
  if auth.uid() is null or not public.can_view_post(p_post) then raise exception 'not allowed'; end if;
  select jsonb_array_length(options) into n from public.posts where id = p_post and type = 'question';
  if n is null or p_choice < 0 or p_choice >= n then raise exception 'invalid answer'; end if;
  select correct into k from public.question_keys where post_id = p_post;
  insert into public.question_attempts (post_id, user_id, choice) values (p_post, auth.uid(), p_choice) on conflict do nothing;
  select choice into c from public.question_attempts where post_id = p_post and user_id = auth.uid();
  return jsonb_build_object('correct', k, 'choice', c);
end $$;

create function public.my_question_results(ids uuid[]) returns table (post_id uuid, choice int, correct int)
language sql stable security definer set search_path = '' as $$
  select a.post_id, a.choice, k.correct from public.question_attempts a join public.question_keys k using (post_id)
  where a.user_id = auth.uid() and a.post_id = any(ids)
$$;

create function public.following_feed(p_before timestamptz default now(), p_limit int default 11) returns setof public.posts
language sql stable security invoker set search_path = '' as $$
  select p.* from public.posts p where p.created_at < p_before and (p.author_id = auth.uid() or exists (
    select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id))
  order by p.created_at desc limit least(p_limit, 50)
$$;

revoke all on function public.create_question(text, text[], int, text), public.answer_question(uuid, int), public.my_question_results(uuid[]), public.following_feed(timestamptz, int) from public;
grant execute on function public.create_question(text, text[], int, text), public.answer_question(uuid, int), public.my_question_results(uuid[]), public.following_feed(timestamptz, int) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', true, 3145728, array['image/webp']) on conflict (id) do nothing;
create policy "post media own insert" on storage.objects for insert to authenticated with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "post media own select" on storage.objects for select to authenticated using (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "post media own delete" on storage.objects for delete to authenticated using (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);
