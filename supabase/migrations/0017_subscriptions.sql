-- Monthly creator subscriptions. Money tables are written only by the server (service role) after a verified payment.
create table public.creator_plans (creator_id uuid primary key references public.profiles(id) on delete cascade, price_inr int not null check (price_inr between 49 and 9999));
create table public.subscriptions (subscriber_id uuid not null references public.profiles(id) on delete cascade, creator_id uuid not null references public.profiles(id) on delete cascade, expires_at timestamptz not null, primary key (subscriber_id, creator_id));
create table public.subscription_payments (
  id uuid primary key default gen_random_uuid(), payment_ref text not null unique,
  subscriber_id uuid references public.profiles(id) on delete set null, creator_id uuid references public.profiles(id) on delete set null,
  gross numeric(10,2) not null, store_fee numeric(10,2) not null default 0,
  platform_fee numeric(10,2) generated always as (round(gross * 0.01, 2)) stored,
  creator_amount numeric(10,2) generated always as (gross - store_fee - round(gross * 0.01, 2)) stored,
  created_at timestamptz not null default now());
create table public.class_premium_links (class_id uuid primary key references public.classes(id) on delete cascade, url text not null check (url ~ '^https://'));
alter table public.creator_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_payments enable row level security;
alter table public.class_premium_links enable row level security;
revoke all on public.creator_plans, public.subscriptions, public.subscription_payments, public.class_premium_links from anon, authenticated;
grant select, insert, update on public.creator_plans, public.class_premium_links to authenticated;
grant select on public.subscriptions, public.subscription_payments to authenticated;
create policy "plans readable" on public.creator_plans for select to authenticated using (true);
create policy "instructor adds plan" on public.creator_plans for insert to authenticated with check (creator_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_instructor));
create policy "instructor edits plan" on public.creator_plans for update to authenticated using (creator_id = auth.uid()) with check (creator_id = auth.uid());
create policy "own subscriptions" on public.subscriptions for select to authenticated using (subscriber_id = auth.uid() or creator_id = auth.uid());
create policy "creator sees earnings" on public.subscription_payments for select to authenticated using (creator_id = auth.uid());
create policy "link for owner or subscriber" on public.class_premium_links for select to authenticated using (exists (select 1 from public.classes c where c.id = class_id and (c.instructor_id = auth.uid() or exists (select 1 from public.subscriptions s where s.creator_id = c.instructor_id and s.subscriber_id = auth.uid() and s.expires_at > now()))));
create policy "owner adds link" on public.class_premium_links for insert to authenticated with check (exists (select 1 from public.classes c where c.id = class_id and c.instructor_id = auth.uid()));
create policy "owner edits link" on public.class_premium_links for update to authenticated using (exists (select 1 from public.classes c where c.id = class_id and c.instructor_id = auth.uid()));
