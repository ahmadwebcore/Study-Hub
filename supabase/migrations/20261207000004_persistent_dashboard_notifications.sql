-- Persist notifications for each dashboard account. Apply after migration 03.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  title text not null,
  message text not null,
  category text not null check (category in ('assignment', 'test', 'grade', 'schedule', 'system', 'board', 'chat')),
  action_url text,
  action_label text,
  badge text,
  urgent boolean not null default false,
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (recipient_id, entity_type, entity_id)
);

create index if not exists idx_notifications_recipient_created
  on public.notifications(recipient_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists "Users read their notifications" on public.notifications;
create policy "Users read their notifications" on public.notifications
  for select to authenticated using (recipient_id = auth.uid());
drop policy if exists "Users mark their notifications read" on public.notifications;
create policy "Users mark their notifications read" on public.notifications
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

revoke all on public.notifications from anon, authenticated, public;
grant select, update(read_at) on public.notifications to authenticated;

create or replace function public.notify_linked_teacher_test_paper()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  teacher_uuid uuid;
  student_label text;
  test_label text;
begin
  select teacher_id, coalesce(full_name, 'Student') into teacher_uuid, student_label
  from public.profiles where id = new.student_id;
  select title into test_label from public.tests where id = new.test_id;
  if teacher_uuid is not null then
    insert into public.notifications (
      recipient_id, actor_id, title, message, category, action_url, action_label,
      badge, urgent, entity_type, entity_id
    ) values (
      teacher_uuid, new.student_id, 'New test paper submitted',
      student_label || ' submitted ' || coalesce(test_label, 'a test') || ' for marking.',
      'assignment', '/submissions?assignmentId=' || new.test_id::text,
      'Review submission', 'Needs marking', true, 'test_paper_submission', new.id
    )
    on conflict (recipient_id, entity_type, entity_id) do update
      set title = excluded.title, message = excluded.message,
          read_at = null, created_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists notify_teacher_test_paper_submitted on public.test_paper_submissions;
create trigger notify_teacher_test_paper_submitted
  after insert on public.test_paper_submissions
  for each row execute function public.notify_linked_teacher_test_paper();

create or replace function public.notify_linked_teacher_online_test()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  teacher_uuid uuid;
  student_label text;
  test_label text;
begin
  if new.status <> 'submitted' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'submitted' then
    return new;
  end if;
  select teacher_id, coalesce(full_name, 'Student') into teacher_uuid, student_label
  from public.profiles where id = new.student_id;
  select title into test_label from public.tests where id = new.test_id;
  if teacher_uuid is not null then
    insert into public.notifications (
      recipient_id, actor_id, title, message, category, action_url, action_label,
      badge, urgent, entity_type, entity_id
    ) values (
      teacher_uuid, new.student_id, 'Online test submitted',
      student_label || ' submitted ' || coalesce(test_label, 'a test') || ' for marking.',
      'test', '/submissions?testId=' || new.test_id::text,
      'Review test', 'Needs marking', true, 'test_attempt', new.id
    )
    on conflict (recipient_id, entity_type, entity_id) do update
      set title = excluded.title, message = excluded.message,
          read_at = null, created_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists notify_teacher_online_test_submitted on public.test_attempts;
create trigger notify_teacher_online_test_submitted
  after insert or update of status on public.test_attempts
  for each row execute function public.notify_linked_teacher_online_test();

create or replace function public.notify_linked_teacher_assignment()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  teacher_uuid uuid;
  student_label text;
  assignment_label text;
begin
  if new.status <> 'submitted' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'submitted' then
    return new;
  end if;
  select teacher_id, coalesce(full_name, 'Student') into teacher_uuid, student_label
  from public.profiles where id = new.student_id;
  select title into assignment_label from public.assignments where id = new.assignment_id;
  if teacher_uuid is not null then
    insert into public.notifications (
      recipient_id, actor_id, title, message, category, action_url, action_label,
      badge, urgent, entity_type, entity_id
    ) values (
      teacher_uuid, new.student_id, 'Assignment submitted',
      student_label || ' submitted ' || coalesce(assignment_label, 'an assignment') || '.',
      'assignment', '/submissions?assignmentId=' || new.assignment_id::text,
      'Review submission', 'Submitted', true, 'assignment_submission', new.id
    )
    on conflict (recipient_id, entity_type, entity_id) do update
      set title = excluded.title, message = excluded.message,
          read_at = null, created_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists notify_teacher_assignment_submitted on public.submissions;
create trigger notify_teacher_assignment_submitted
  after insert or update of status on public.submissions
  for each row execute function public.notify_linked_teacher_assignment();

create or replace function public.notify_student_of_grade()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  test_label text;
  student_score numeric;
  score_limit numeric;
begin
  if new.score is null then return new; end if;
  if tg_op = 'UPDATE' then
    if old.score is not distinct from new.score
       and old.grade is not distinct from new.grade
       and old.feedback is not distinct from new.feedback then
      return new;
    end if;
  end if;
  select title into test_label from public.tests where id = new.test_id;
  student_score := new.score;
  score_limit := new.max_score;
  insert into public.notifications (
    recipient_id, actor_id, title, message, category, action_url, action_label,
    badge, urgent, entity_type, entity_id
  ) values (
    new.student_id, auth.uid(), 'Test marks are ready',
    coalesce(test_label, 'Your test') || ' has been marked: ' || student_score::text || '/' || score_limit::text || '.',
    'grade', '/results', 'View result', student_score::text || '/' || score_limit::text,
    coalesce(new.passed, false) = false, 'test_result', new.id
  )
  on conflict (recipient_id, entity_type, entity_id) do update
    set title = excluded.title, message = excluded.message, badge = excluded.badge,
        urgent = excluded.urgent, read_at = null, created_at = now();
  return new;
end;
$$;

drop trigger if exists notify_student_after_grade on public.results;
create trigger notify_student_after_grade
  after insert or update of score, grade, feedback on public.results
  for each row execute function public.notify_student_of_grade();

create or replace function public.notify_teacher_of_invitation()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.invited_by is not null then
    insert into public.notifications (
      recipient_id, actor_id, title, message, category, action_url, action_label,
      badge, entity_type, entity_id
    ) values (
      new.invited_by, new.invited_by, 'Student invitation created',
      'An invitation for ' || new.email || ' is ready to share.',
      'system', '/students', 'View students', 'Invitation', 'invitation', new.id
    )
    on conflict (recipient_id, entity_type, entity_id) do update
      set title = excluded.title, message = excluded.message,
          read_at = null, created_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists notify_teacher_new_invitation on public.invitations;
create trigger notify_teacher_new_invitation
  after insert on public.invitations
  for each row execute function public.notify_teacher_of_invitation();

create or replace function public.notify_teacher_of_linked_student()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.role <> 'student' or new.teacher_id is null then return new; end if;
  if tg_op = 'UPDATE' then
    if old.teacher_id is not distinct from new.teacher_id then return new; end if;
  end if;
  insert into public.notifications (
    recipient_id, actor_id, title, message, category, action_url, action_label,
    badge, entity_type, entity_id
  ) values (
    new.teacher_id, new.id, 'Student connected to your dashboard',
    coalesce(new.full_name, 'A student') || ' is now linked to your teacher account.',
    'system', '/students', 'View students', 'New student', 'student_profile', new.id
  )
  on conflict (recipient_id, entity_type, entity_id) do update
    set title = excluded.title, message = excluded.message,
        read_at = null, created_at = now();
  insert into public.notifications (
    recipient_id, actor_id, title, message, category, action_url, action_label,
    badge, entity_type, entity_id
  ) values (
    new.id, new.teacher_id, 'Your teacher dashboard is connected',
    'Your account is linked to your teacher. Submitted tests and graded results will appear here.',
    'system', '/dashboard', 'Open dashboard', 'Connected', 'student_profile', new.id
  )
  on conflict (recipient_id, entity_type, entity_id) do update
    set title = excluded.title, message = excluded.message,
        read_at = null, created_at = now();
  return new;
end;
$$;

drop trigger if exists notify_teacher_linked_student on public.profiles;
create trigger notify_teacher_linked_student
  after insert or update of teacher_id on public.profiles
  for each row execute function public.notify_teacher_of_linked_student();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'notifications'
     ) then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end;
$$;
