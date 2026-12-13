-- 0016: study log behind the Today dashboard (minutes studied per day, streak). Written only through log_study(); a day counts toward the streak from 10 minutes.
create table public.study_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  minutes int not null default 0 check (minutes between 0 and 960),
  primary key (user_id, day)
);
alter table public.study_days enable row level security;
create policy "own study days" on public.study_days for select to authenticated using (user_id = auth.uid());
grant select on public.study_days to authenticated;

create function public.log_study(p_minutes int) returns int language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date; total int;
begin
  if auth.uid() is null or public.is_suspended() then raise exception 'not allowed'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 180 then raise exception 'invalid minutes'; end if;
  insert into public.study_days(user_id, day, minutes) values (auth.uid(), d, least(p_minutes, 960))
  on conflict (user_id, day) do update set minutes = least(public.study_days.minutes + p_minutes, 960) returning minutes into total;
  return total;
end $$;

create function public.study_summary() returns table (today_minutes int, streak int, last7 int[]) language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date; d date; s int := 0; m int;
begin
  if auth.uid() is null then return; end if;
  select coalesce(sd.minutes, 0) into m from public.study_days sd where sd.user_id = auth.uid() and sd.day = today; m := coalesce(m, 0);
  d := case when m >= 10 then today else today - 1 end;
  while s < 3650 and exists (select 1 from public.study_days sd where sd.user_id = auth.uid() and sd.day = d and sd.minutes >= 10) loop s := s + 1; d := d - 1; end loop;
  return query select m, s, array(select coalesce((select sd.minutes from public.study_days sd where sd.user_id = auth.uid() and sd.day = today - g), 0) from generate_series(6, 0, -1) g);
end $$;
revoke all on function public.log_study(int), public.study_summary() from public;
grant execute on function public.log_study(int), public.study_summary() to authenticated;
