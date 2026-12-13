-- Phase 5: notes library, classes, progress tracking
alter table public.profiles add column is_instructor boolean not null default false;
-- clients may only edit these profile columns (is_instructor can only be set from the dashboard)
revoke update on public.profiles from anon, authenticated;
grant update (name, avatar_url, bio, location, education, interests, skills, learning_goal, onboarded) on public.profiles to authenticated;

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  category text not null default 'Other' check (char_length(category) <= 40),
  subject text check (char_length(subject) <= 60),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  file_path text not null check (file_path like author_id::text || '/%'),
  file_name text not null check (char_length(file_name) <= 200),
  file_type text not null check (file_type in ('pdf','doc','docx','ppt','pptx','image')),
  file_size bigint not null check (file_size between 1 and 20971520),
  visibility text not null default 'everyone' check (visibility in ('everyone','group')),
  group_id uuid references public.groups(id) on delete cascade,
  status text not null default 'active' check (status in ('active','hidden','removed')),
  download_count int not null default 0, save_count int not null default 0,
  rating_sum int not null default 0, rating_count int not null default 0,
  created_at timestamptz not null default now(),
  check ((group_id is not null) = (visibility = 'group'))
);
create index notes_feed_idx on public.notes (created_at desc);
create index notes_cat_idx on public.notes (category, created_at desc);
create index notes_group_idx on public.notes (group_id, created_at desc) where group_id is not null;
alter table public.notes enable row level security;

create function public.can_view_note(nid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.notes n where n.id = nid and (n.author_id = auth.uid() or (n.status = 'active' and (
    n.visibility = 'everyone' or (n.visibility = 'group' and exists (select 1 from public.group_members m where m.group_id = n.group_id and m.user_id = auth.uid()))))))
$$;
create function public.can_view_note_file(fname text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.notes n where n.file_path = fname and public.can_view_note(n.id))
$$;
revoke all on function public.can_view_note(uuid), public.can_view_note_file(text) from public;
grant execute on function public.can_view_note(uuid), public.can_view_note_file(text) to authenticated;

create policy "view notes" on public.notes for select to authenticated using (author_id = auth.uid() or public.can_view_note(id));
create policy "upload own notes" on public.notes for insert to authenticated with check (author_id = auth.uid() and (group_id is null or public.is_group_member(group_id)));
create policy "edit own notes" on public.notes for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "delete own notes" on public.notes for delete to authenticated using (author_id = auth.uid());
create policy "group admins remove group notes" on public.notes for delete to authenticated using (group_id is not null and public.is_group_admin(group_id));
revoke insert, update on public.notes from anon, authenticated;
grant insert (author_id, title, description, category, subject, tags, file_path, file_name, file_type, file_size, visibility, group_id) on public.notes to authenticated;
grant update (title, description, category, subject, tags) on public.notes to authenticated;

create table public.note_downloads (note_id uuid not null references public.notes(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (note_id, user_id));
create table public.note_saves (user_id uuid not null references public.profiles(id) on delete cascade, note_id uuid not null references public.notes(id) on delete cascade, created_at timestamptz not null default now(), primary key (user_id, note_id));
create table public.note_ratings (note_id uuid not null references public.notes(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, rating int not null check (rating between 1 and 5), created_at timestamptz not null default now(), primary key (note_id, user_id));
create index note_saves_user_idx on public.note_saves (user_id, created_at desc);
alter table public.note_downloads enable row level security;
alter table public.note_saves enable row level security;
alter table public.note_ratings enable row level security;
revoke all on public.note_downloads from anon, authenticated;
create policy "own note saves read" on public.note_saves for select to authenticated using (user_id = auth.uid());
create policy "save note as self" on public.note_saves for insert to authenticated with check (user_id = auth.uid() and public.can_view_note(note_id));
create policy "unsave note as self" on public.note_saves for delete to authenticated using (user_id = auth.uid());
create policy "own ratings read" on public.note_ratings for select to authenticated using (user_id = auth.uid());
create policy "rate as self" on public.note_ratings for insert to authenticated with check (user_id = auth.uid() and public.can_view_note(note_id) and not exists (select 1 from public.notes n where n.id = note_id and n.author_id = auth.uid()));
create policy "change own rating" on public.note_ratings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "remove own rating" on public.note_ratings for delete to authenticated using (user_id = auth.uid());

create function public.bump_note_counter() returns trigger language plpgsql security definer set search_path = '' as $$
declare col text := tg_argv[0]; nid uuid; d int;
begin
  if tg_op = 'INSERT' then nid := new.note_id; d := 1; else nid := old.note_id; d := -1; end if;
  execute format('update public.notes set %I = greatest(%I + $1, 0) where id = $2', col, col) using d, nid;
  return null;
end $$;
create trigger note_downloads_count after insert or delete on public.note_downloads for each row execute function public.bump_note_counter('download_count');
create trigger note_saves_count after insert or delete on public.note_saves for each row execute function public.bump_note_counter('save_count');
create function public.rate_trg() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.notes set rating_sum = rating_sum + new.rating, rating_count = rating_count + 1 where id = new.note_id;
  elsif tg_op = 'UPDATE' then update public.notes set rating_sum = rating_sum - old.rating + new.rating where id = new.note_id;
  else update public.notes set rating_sum = greatest(rating_sum - old.rating, 0), rating_count = greatest(rating_count - 1, 0) where id = old.note_id; end if;
  return null;
end $$;
create trigger note_ratings_agg after insert or update or delete on public.note_ratings for each row execute function public.rate_trg();

-- one counted download per user per note
create function public.record_download(p_note uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.can_view_note(p_note) then raise exception 'not allowed'; end if;
  insert into public.note_downloads (note_id, user_id) values (p_note, auth.uid()) on conflict do nothing;
end $$;
revoke all on function public.record_download(uuid) from public;
grant execute on function public.record_download(uuid) to authenticated;

-- private bucket: files are only reachable through signed URLs the user is allowed to create
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('notes', 'notes', false, 20971520, array[
  'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create policy "notes own insert" on storage.objects for insert to authenticated with check (bucket_id = 'notes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "notes own or visible select" on storage.objects for select to authenticated using (bucket_id = 'notes' and ((storage.foldername(name))[1] = auth.uid()::text or public.can_view_note_file(name)));
create policy "notes own delete" on storage.objects for delete to authenticated using (bucket_id = 'notes' and (storage.foldername(name))[1] = auth.uid()::text);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  category text not null default 'General' check (char_length(category) <= 40),
  instructor_name text not null check (char_length(btrim(instructor_name)) between 2 and 80),
  instructor_id uuid references public.profiles(id) on delete set null,
  duration_min int not null default 0 check (duration_min between 0 and 1440),
  scheduled_at timestamptz,
  video_url text check (video_url is null or video_url ~ '^https://'),
  student_count int not null default 0,
  created_at timestamptz not null default now(),
  check (scheduled_at is null or duration_min > 0)
);
create index classes_recent_idx on public.classes (created_at desc);
alter table public.classes enable row level security;
create policy "classes readable" on public.classes for select to authenticated using (true);
create policy "instructors create classes" on public.classes for insert to authenticated
  with check (instructor_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_instructor));
create policy "instructors edit own classes" on public.classes for update to authenticated using (instructor_id = auth.uid()) with check (instructor_id = auth.uid());
create policy "instructors delete own classes" on public.classes for delete to authenticated using (instructor_id = auth.uid());
revoke insert, update on public.classes from anon, authenticated;
grant insert (title, description, category, instructor_name, instructor_id, duration_min, scheduled_at, video_url) on public.classes to authenticated;
grant update (title, description, category, instructor_name, duration_min, scheduled_at, video_url) on public.classes to authenticated;

create table public.class_enrollments (
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  progress_seconds int not null default 0 check (progress_seconds between 0 and 86400),
  completed boolean not null default false, completed_at timestamptz,
  last_watched_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
create index class_enroll_user_idx on public.class_enrollments (user_id, last_watched_at desc);
create table public.class_saves (user_id uuid not null references public.profiles(id) on delete cascade, class_id uuid not null references public.classes(id) on delete cascade, created_at timestamptz not null default now(), primary key (user_id, class_id));
create table public.class_resources (class_id uuid not null references public.classes(id) on delete cascade, note_id uuid not null references public.notes(id) on delete cascade, primary key (class_id, note_id));
alter table public.class_enrollments enable row level security;
alter table public.class_saves enable row level security;
alter table public.class_resources enable row level security;
create policy "own enrollments read" on public.class_enrollments for select to authenticated using (user_id = auth.uid());
create policy "enroll as self" on public.class_enrollments for insert to authenticated with check (user_id = auth.uid());
create policy "update own progress" on public.class_enrollments for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update on public.class_enrollments from anon, authenticated;
grant insert (class_id, user_id) on public.class_enrollments to authenticated;
grant update (progress_seconds, completed, completed_at, last_watched_at) on public.class_enrollments to authenticated;
create policy "own class saves read" on public.class_saves for select to authenticated using (user_id = auth.uid());
create policy "save class as self" on public.class_saves for insert to authenticated with check (user_id = auth.uid());
create policy "unsave class as self" on public.class_saves for delete to authenticated using (user_id = auth.uid());
create policy "resources readable" on public.class_resources for select to authenticated using (true);
create policy "instructors attach own notes" on public.class_resources for insert to authenticated
  with check (exists (select 1 from public.classes c where c.id = class_id and c.instructor_id = auth.uid()) and exists (select 1 from public.notes n where n.id = note_id and n.author_id = auth.uid()));
create policy "instructors detach resources" on public.class_resources for delete to authenticated using (exists (select 1 from public.classes c where c.id = class_id and c.instructor_id = auth.uid()));

create function public.bump_students() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.classes set student_count = student_count + 1 where id = new.class_id;
  else update public.classes set student_count = greatest(student_count - 1, 0) where id = old.class_id; end if;
  return null;
end $$;
create trigger class_students_count after insert or delete on public.class_enrollments for each row execute function public.bump_students();

create function public.learning_stats(p_tz text default 'UTC') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_streak int := 0; v_today date;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  v_today := (now() at time zone p_tz)::date;
  with days as (
    select distinct (t at time zone p_tz)::date as day from (
      select last_watched_at as t from public.class_enrollments where user_id = auth.uid()
      union all select created_at from public.question_attempts where user_id = auth.uid()
      union all select created_at from public.note_downloads where user_id = auth.uid()) x),
  grp as (select day, day - (row_number() over (order by day))::int as g from days)
  select count(*)::int into v_streak from grp
  where g = (select g from grp where day = case when exists (select 1 from days where day = v_today) then v_today else v_today - 1 end);
  return jsonb_build_object(
    'classes_completed', (select count(*) from public.class_enrollments where user_id = auth.uid() and completed),
    'learning_seconds', coalesce((select sum(progress_seconds) from public.class_enrollments where user_id = auth.uid()), 0),
    'notes_saved', (select count(*) from public.note_saves where user_id = auth.uid()),
    'notes_read', (select count(*) from public.note_downloads where user_id = auth.uid()),
    'questions_answered', (select count(*) from public.question_attempts where user_id = auth.uid()),
    'streak_days', v_streak);
end $$;
revoke all on function public.learning_stats(text) from public;
grant execute on function public.learning_stats(text) to authenticated;
