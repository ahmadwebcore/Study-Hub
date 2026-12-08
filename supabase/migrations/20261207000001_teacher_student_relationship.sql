-- Persist the teacher who invited each student so dashboards can scope records.
alter table public.profiles
  add column if not exists teacher_id uuid references public.profiles(id) on delete set null;

create index if not exists idx_profiles_teacher_id on public.profiles(teacher_id);

-- Backfill students whose invitation has already been redeemed.
update public.profiles p
set teacher_id = invited.invited_by
from (
  select distinct on (lower(email)) lower(email) as email, invited_by
  from public.invitations
  where accepted_at is not null
  order by lower(email), accepted_at desc
) invited
where p.role = 'student'
  and lower(p.email) = invited.email
  and p.teacher_id is null;

-- Link future student profiles to the teacher who issued their accepted invite.
create or replace function public.handle_new_user()
returns trigger as $$
declare
  assigned_role user_role := 'student'::user_role;
  invitation_record public.invitations%rowtype;
  invite_token text;
  total_users_count int;
begin
  select count(*) into total_users_count from public.profiles;
  if total_users_count = 0 then
    assigned_role := 'teacher'::user_role;
  end if;

  invite_token := new.raw_user_meta_data->>'invite_token';
  if invite_token is not null then
    select * into invitation_record
    from public.invitations
    where token = invite_token
      and lower(email) = lower(new.email)
      and accepted_at is null
      and expires_at > now();

    if found then
      assigned_role := invitation_record.role;
      update public.invitations set accepted_at = now() where id = invitation_record.id;
    end if;
  end if;

  insert into public.profiles (
    id, full_name, email, role, avatar_url, phone, institution, title,
    academic_class, course, board, academic_session, teacher_id
  ) values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    assigned_role,
    coalesce(new.raw_user_meta_data->>'avatar_url', 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?q=80&w=256&auto=format&fit=crop'),
    new.raw_user_meta_data->>'phone',
    coalesce(new.raw_user_meta_data->>'institution', 'StudyHub Academic Center'),
    case when assigned_role = 'teacher' then 'Lead Instructor & STEM Director' else 'Grade 11 Honors Scholar' end,
    coalesce(invitation_record.academic_class, new.raw_user_meta_data->>'academic_class', 'Grade 11'),
    coalesce(invitation_record.course, new.raw_user_meta_data->>'course', 'Advanced STEM'),
    coalesce(invitation_record.board, new.raw_user_meta_data->>'board', 'CBSE / IB / Cambridge'),
    coalesce(invitation_record.academic_session, new.raw_user_meta_data->>'academic_session', '2026-2027'),
    case when assigned_role = 'student' then invitation_record.invited_by else null end
  );

  return new;
end;
$$ language plpgsql security definer;
