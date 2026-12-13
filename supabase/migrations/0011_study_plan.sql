-- 0011: study-plan fields collected during onboarding (exam target, exam date, study language, daily goal, institution).
alter table public.profiles
  add column if not exists exam_target text check (exam_target is null or char_length(exam_target) <= 60),
  add column if not exists exam_date date,
  add column if not exists study_language text check (study_language is null or char_length(study_language) <= 30),
  add column if not exists daily_goal_min int check (daily_goal_min is null or daily_goal_min between 10 and 720),
  add column if not exists institution text check (institution is null or char_length(institution) <= 80);
-- Users may edit only these columns (plus the ones granted earlier); is_instructor / is_moderator stay staff-only.
grant update (exam_target, exam_date, study_language, daily_goal_min, institution) on public.profiles to authenticated;
