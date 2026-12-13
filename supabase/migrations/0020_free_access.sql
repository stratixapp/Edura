-- Subscriptions are free for now: anyone who can see the class can open its live link.
drop policy "link for owner or subscriber" on public.class_premium_links;
create policy "link free for class viewers" on public.class_premium_links for select to authenticated using (exists (select 1 from public.classes c where c.id = class_id));
