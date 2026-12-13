-- Doubt SOS, Teach Back, Exam War Room, Note Family Tree
alter table public.posts add column sos jsonb, add column teach jsonb;
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('helpful','comment','reply','mention','follow','follow_request','follow_accepted','group_join','class_enroll','class_reminder','class_comment','milestone','doubt_sos'));

create function public.ask_doubt(p_subject text, p_text text, p_media jsonb default '[]') returns uuid language plpgsql security definer set search_path = '' as $$
declare pid uuid; u record; s text := btrim(p_subject);
begin
  if auth.uid() is null or public.is_suspended() then raise exception 'not allowed'; end if;
  if char_length(s) not between 2 and 40 then raise exception 'invalid subject'; end if;
  if exists (select 1 from public.posts where author_id = auth.uid() and sos is not null and created_at > now() - interval '10 minutes') then raise exception 'wait'; end if;
  insert into public.posts(author_id, type, content, media, visibility, sos) values (auth.uid(), 'text', btrim(p_text), p_media, 'everyone', jsonb_build_object('subject', s, 'until', now() + interval '15 minutes')) returning id into pid;
  for u in select id from public.profiles p where p.id <> auth.uid() and exists (select 1 from unnest(coalesce(p.skills, '{}') || coalesce(p.interests, '{}')) x where lower(x) = lower(s)) limit 50 loop
    perform public.notify(u.id, 'doubt_sos', auth.uid(), pid, null, null, null, jsonb_build_object('subject', s));
  end loop;
  return pid;
end $$;

create function public.solve_doubt(p_post uuid, p_comment uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  select c.author_id into h from public.comments c where c.id = p_comment and c.post_id = p_post and c.author_id <> auth.uid();
  if h is null then raise exception 'pick a reply from someone else'; end if;
  update public.posts set sos = sos || jsonb_build_object('helper', h) where id = p_post and author_id = auth.uid() and sos is not null and not sos ? 'helper';
end $$;
create function public.helper_count(p_user uuid) returns int language sql stable security definer set search_path = '' as $$ select count(*)::int from public.posts where sos->>'helper' = p_user::text $$;

create function public.teach_back(p_topic text, p_media jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare pid uuid; t text := btrim(p_topic);
begin
  if auth.uid() is null or public.is_suspended() then raise exception 'not allowed'; end if;
  if char_length(t) not between 3 and 100 or jsonb_array_length(p_media) <> 1 or p_media->0->>'kind' <> 'audio' then raise exception 'invalid'; end if;
  insert into public.posts(author_id, type, content, media, visibility, teach) values (auth.uid(), 'text', t, p_media, 'everyone', jsonb_build_object('topic', t)) returning id into pid; return pid;
end $$;
create table public.teach_votes (post_id uuid not null references public.posts(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, clear boolean not null, primary key (post_id, user_id));
alter table public.teach_votes enable row level security;
revoke all on public.teach_votes from anon, authenticated;
create function public.teach_vote(p_post uuid, p_clear boolean default null) returns table (yes int, no int) language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.can_view_post(p_post) then raise exception 'not allowed'; end if;
  if p_clear is not null and exists (select 1 from public.posts p where p.id = p_post and p.teach is not null and p.author_id <> auth.uid()) then
    insert into public.teach_votes values (p_post, auth.uid(), p_clear) on conflict (post_id, user_id) do update set clear = excluded.clear;
  end if;
  return query select (count(*) filter (where v.clear))::int, (count(*) filter (where not v.clear))::int from public.teach_votes v where v.post_id = p_post;
end $$;

-- War Room: only first names and today's minutes of people preparing for the same exam
create function public.war_room() returns table (name text, minutes int, me boolean) language sql stable security definer set search_path = '' as $$
  select split_part(p.name, ' ', 1), coalesce(d.minutes, 0), p.id = auth.uid() from public.profiles p
  join public.profiles m on m.id = auth.uid() and m.exam_target = p.exam_target and m.exam_date is not distinct from p.exam_date
  left join public.study_days d on d.user_id = p.id and d.day = (now() at time zone 'Asia/Kolkata')::date
  where m.exam_target <> 'Not preparing for an exam' order by 2 desc, 1 limit 50
$$;

alter table public.notes add column parent_id uuid references public.notes(id) on delete set null;
create function public.link_remix(p_parent uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_view_note(p_parent) then raise exception 'not allowed'; end if;
  update public.notes set parent_id = p_parent where parent_id is null and id <> p_parent and id = (select id from public.notes where author_id = auth.uid() and created_at > now() - interval '2 minutes' order by created_at desc limit 1);
end $$;
revoke all on function public.ask_doubt(text,text,jsonb), public.solve_doubt(uuid,uuid), public.helper_count(uuid), public.teach_back(text,jsonb), public.teach_vote(uuid,boolean), public.war_room(), public.link_remix(uuid) from public;
grant execute on function public.ask_doubt(text,text,jsonb), public.solve_doubt(uuid,uuid), public.helper_count(uuid), public.teach_back(text,jsonb), public.teach_vote(uuid,boolean), public.war_room(), public.link_remix(uuid) to authenticated;
