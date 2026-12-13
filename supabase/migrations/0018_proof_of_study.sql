-- Proof of Study: the server times each focus session, so the minutes on a proof card cannot be typed in by the client.
alter table public.posts add column proof jsonb;
create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(), minutes int, post_id uuid references public.posts(id) on delete set null, proved boolean not null default false);
alter table public.focus_sessions enable row level security;
revoke all on public.focus_sessions from anon, authenticated;

create function public.start_focus() returns uuid language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if auth.uid() is null or public.is_suspended() then raise exception 'not allowed'; end if;
  delete from public.focus_sessions where user_id = auth.uid() and minutes is null;
  insert into public.focus_sessions(user_id) values (auth.uid()) returning id into sid; return sid;
end $$;

create function public.finish_focus(p_session uuid, p_minutes int) returns int language plpgsql security definer set search_path = '' as $$
declare s public.focus_sessions; m int;
begin
  select * into s from public.focus_sessions where id = p_session and user_id = auth.uid() and minutes is null for update;
  if not found then raise exception 'no open session'; end if;
  m := least(p_minutes, ceil(extract(epoch from now() - s.started_at) / 60)::int, 180);
  perform public.log_study(m);
  update public.focus_sessions set minutes = m where id = s.id; return m;
end $$;

create function public.publish_proof(p_session uuid, p_subject text, p_note text, p_media jsonb default '[]') returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.focus_sessions; pid uuid;
begin
  if auth.uid() is null or public.is_suspended() then raise exception 'not allowed'; end if;
  select * into s from public.focus_sessions where id = p_session and user_id = auth.uid() and minutes >= 10 and not proved for update;
  if not found then raise exception 'session cannot be posted'; end if;
  if char_length(btrim(p_subject)) not between 2 and 40 then raise exception 'invalid subject'; end if;
  if jsonb_array_length(p_media) > 1 or exists (select 1 from jsonb_array_elements(p_media) x where x->>'kind' <> 'image' or x->>'path' not like auth.uid()::text || '/%') then raise exception 'invalid photo'; end if;
  insert into public.posts(author_id, type, content, media, visibility, proof)
  values (auth.uid(), 'text', btrim(p_note), p_media, 'everyone', jsonb_build_object('minutes', s.minutes, 'subject', btrim(p_subject))) returning id into pid;
  update public.focus_sessions set proved = true, post_id = pid where id = s.id; return pid;
end $$;
revoke all on function public.start_focus(), public.finish_focus(uuid,int), public.publish_proof(uuid,text,text,jsonb) from public;
grant execute on function public.start_focus(), public.finish_focus(uuid,int), public.publish_proof(uuid,text,text,jsonb) to authenticated;
