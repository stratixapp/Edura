-- Optional sample classes (official, no instructor account). Add video_url in the Table Editor when you have real videos.
insert into public.classes (title, description, category, instructor_name, duration_min, scheduled_at) values
 ('Polity Basics: The Constitution', 'Preamble, fundamental rights and the structure of the Indian Constitution.', 'UPSC', 'Dr. Meera Nair', 18, null),
 ('Mains Answer Writing', 'Structure, time management and examples for GS answers.', 'UPSC', 'Anu Krishnan', 32, null),
 ('Current Affairs Analysis', 'Weekly analysis of national and international developments.', 'Government Exams', 'Rahul Varma', 45, now() + interval '2 days'),
 ('Indian Geography: Monsoon', 'Mechanism, regional variation and exam-relevant facts.', 'UPSC', 'Joel Thomas', 22, null);
