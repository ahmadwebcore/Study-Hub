-- Restore the original first-user teacher profile when auth signup predates
-- the profile trigger. This only acts when there is exactly one auth user and
-- no profile rows, so it cannot guess between multiple existing accounts.
insert into public.profiles (
  id,
  full_name,
  email,
  role,
  avatar_url,
  institution,
  title,
  academic_class,
  course,
  board,
  academic_session
)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)),
  u.email,
  'teacher'::user_role,
  coalesce(
    nullif(u.raw_user_meta_data->>'avatar_url', ''),
    'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?q=80&w=256&auto=format&fit=crop'
  ),
  coalesce(nullif(u.raw_user_meta_data->>'institution', ''), 'StudyHub Academic Center'),
  'Lead Instructor & STEM Director',
  coalesce(nullif(u.raw_user_meta_data->>'academic_class', ''), 'Grade 11'),
  coalesce(nullif(u.raw_user_meta_data->>'course', ''), 'Advanced STEM'),
  coalesce(nullif(u.raw_user_meta_data->>'board', ''), 'CBSE / IB / Cambridge'),
  coalesce(nullif(u.raw_user_meta_data->>'academic_session', ''), '2026-2027')
from auth.users u
where (select count(*) from auth.users) = 1
  and not exists (select 1 from public.profiles)
on conflict (id) do nothing;
