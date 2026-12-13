-- Phase 2: onboarding fields, certifications, avatar storage
alter table public.profiles
  add column learning_goal text,
  add column onboarded boolean not null default false,
  add constraint bio_len check (char_length(bio) <= 300),
  add constraint skills_max check (cardinality(skills) <= 30),
  add constraint interests_max check (cardinality(interests) <= 20);

create table public.certifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  organization text not null check (char_length(organization) between 1 and 120),
  issued_on date,
  credential_id text check (char_length(credential_id) <= 80),
  created_at timestamptz not null default now()
);
create index certifications_user_idx on public.certifications(user_id);
alter table public.certifications enable row level security;
create policy "certs readable by signed-in users" on public.certifications for select to authenticated using (true);
create policy "users add own certs" on public.certifications for insert to authenticated with check (auth.uid() = user_id);
create policy "users edit own certs" on public.certifications for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users delete own certs" on public.certifications for delete to authenticated using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;
-- files live under <user id>/..., users may only touch their own folder
create policy "avatars own select" on storage.objects for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own insert" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own update" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own delete" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
