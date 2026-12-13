-- Optional: official starter communities (no owner). Run once in the SQL editor.
insert into public.groups (name, description, category) values
 ('UPSC Aspirants', 'Daily discussion, strategy and peer support for civil services preparation.', 'UPSC'),
 ('UPSC 2027', 'Plan and track the 2027 attempt together.', 'UPSC'),
 ('Kerala UPSC Aspirants', 'Regional strategy, optional subjects and meetups.', 'UPSC'),
 ('Current Affairs Discussion', 'Daily news analysis for exam preparation.', 'Government Exams'),
 ('History Optional', 'Notes, previous-year questions and answer reviews.', 'UPSC'),
 ('Daily Answer Writing', 'One question a day with peer feedback.', 'UPSC'),
 ('Logistics Professionals', 'Supply chain and logistics careers, tools and certifications.', 'Logistics'),
 ('AI and Technology', 'Learn and discuss AI, programming and data science.', 'AI')
on conflict do nothing;
