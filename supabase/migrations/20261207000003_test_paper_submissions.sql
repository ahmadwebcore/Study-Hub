-- Persist handwritten test papers separately from assignment submissions.
create table if not exists public.test_paper_submissions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  page_paths text[] not null check (cardinality(page_paths) > 0),
  page_names text[] not null,
  page_sizes integer[] not null,
  comment text,
  status text not null default 'submitted' check (status in ('submitted', 'graded')),
  score numeric(6,2) check (score >= 0),
  feedback text,
  submitted_at timestamptz not null default now(),
  graded_at timestamptz,
  graded_by uuid references public.profiles(id) on delete set null,
  check (cardinality(page_paths) = cardinality(page_names)),
  check (cardinality(page_paths) = cardinality(page_sizes))
);

create index if not exists idx_test_paper_submissions_test
  on public.test_paper_submissions(test_id, submitted_at desc);
create index if not exists idx_test_paper_submissions_student
  on public.test_paper_submissions(student_id, submitted_at desc);

alter table public.test_paper_submissions enable row level security;

drop policy if exists "Students and their teacher read test papers" on public.test_paper_submissions;
create policy "Students and their teacher read test papers"
  on public.test_paper_submissions for select to authenticated
  using (
    student_id = auth.uid()
    or exists (
      select 1 from public.profiles student_profile
      where student_profile.id = test_paper_submissions.student_id
        and student_profile.teacher_id = auth.uid()
        and public.is_teacher()
    )
  );

drop policy if exists "Students submit their own test papers" on public.test_paper_submissions;
create policy "Students submit their own test papers"
  on public.test_paper_submissions for insert to authenticated
  with check (
    student_id = auth.uid()
    and status = 'submitted' and score is null and feedback is null and graded_at is null and graded_by is null
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id = auth.uid()
        and student_profile.role = 'student'
        and student_profile.teacher_id is not null
    )
    and exists (
      select 1 from public.tests test_record
      where test_record.id = test_paper_submissions.test_id
        and (test_record.assigned_to is null or test_record.assigned_to = auth.uid())
    )
  );

drop policy if exists "Linked teacher grades test papers" on public.test_paper_submissions;
create policy "Linked teacher grades test papers"
  on public.test_paper_submissions for update to authenticated
  using (
    public.is_teacher()
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id = test_paper_submissions.student_id
        and student_profile.teacher_id = auth.uid()
    )
  )
  with check (
    public.is_teacher()
    and (graded_by is null or graded_by = auth.uid())
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id = test_paper_submissions.student_id
        and student_profile.teacher_id = auth.uid()
    )
  );

create or replace function public.publish_test_paper_result()
returns trigger as $$
declare
  test_total numeric;
  test_pass numeric;
  result_percentage numeric;
  result_grade text;
  result_passed boolean;
begin
  if new.status <> 'graded' or new.score is null then
    return new;
  end if;

  select total_marks, passing_marks into test_total, test_pass
  from public.tests where id = new.test_id;
  test_total := coalesce(test_total, 30);
  test_pass := coalesce(test_pass, ceil(test_total * 0.4));
  result_percentage := round(new.score / test_total * 100);
  result_passed := new.score >= test_pass;
  result_grade := case
    when result_percentage >= 90 then 'A*'
    when result_percentage >= 80 then 'A'
    when result_percentage >= 70 then 'B'
    when result_percentage >= 60 then 'C'
    when result_percentage >= 50 then 'D'
    else 'F'
  end;

  insert into public.results (
    test_id, student_id, score, max_score, grade, feedback,
    percentage, passing_marks, passed
  ) values (
    new.test_id, new.student_id, new.score, test_total, result_grade,
    new.feedback, result_percentage, test_pass, result_passed
  )
  on conflict (test_id, student_id) do update set
    score = excluded.score,
    max_score = excluded.max_score,
    grade = excluded.grade,
    feedback = excluded.feedback,
    percentage = excluded.percentage,
    passing_marks = excluded.passing_marks,
    passed = excluded.passed,
    created_at = now();

  return new;
end;
$$ language plpgsql;

drop trigger if exists publish_test_paper_result_after_grade on public.test_paper_submissions;
create trigger publish_test_paper_result_after_grade
  after insert or update of status, score, feedback on public.test_paper_submissions
  for each row execute function public.publish_test_paper_result();

-- Scope dashboard reads and grading permissions to the teacher relationship.
drop policy if exists "Read profiles policy" on public.profiles;
create policy "Read own and linked profiles" on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or (public.is_teacher() and teacher_id = auth.uid())
  );

drop policy if exists "Linked teachers update student profiles" on public.profiles;
create policy "Linked teachers update student profiles" on public.profiles
  for update to authenticated
  using (
    public.is_teacher()
    and role = 'student'
    and teacher_id = auth.uid()
  )
  with check (
    public.is_teacher()
    and role = 'student'
    and teacher_id = auth.uid()
  );

drop policy if exists "View submissions policy" on public.submissions;
create policy "Students and linked teachers view submissions" on public.submissions
  for select to authenticated
  using (
    student_id = auth.uid()
    or exists (
      select 1 from public.profiles student_profile
      where student_profile.id = submissions.student_id
        and student_profile.teacher_id = auth.uid()
        and public.is_teacher()
    )
  );

drop policy if exists "Update submissions policy" on public.submissions;
create policy "Students and linked teachers update submissions" on public.submissions
  for update to authenticated
  using (
    (student_id = auth.uid() and status <> 'graded')
    or exists (
      select 1 from public.profiles student_profile
      where student_profile.id = submissions.student_id
        and student_profile.teacher_id = auth.uid()
        and public.is_teacher()
    )
  )
  with check (
    (student_id = auth.uid() and status <> 'graded')
    or exists (
      select 1 from public.profiles student_profile
      where student_profile.id = submissions.student_id
        and student_profile.teacher_id = auth.uid()
        and public.is_teacher()
    )
  );

drop policy if exists "View results policy" on public.results;
create policy "Students and linked teachers view results" on public.results
  for select to authenticated
  using (
    student_id = auth.uid()
    or exists (
      select 1 from public.profiles student_profile
      where student_profile.id = results.student_id
        and student_profile.teacher_id = auth.uid()
        and public.is_teacher()
    )
  );

drop policy if exists "Teachers manage results" on public.results;
create policy "Linked teachers manage results" on public.results
  for all to authenticated
  using (
    public.is_teacher()
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id = results.student_id
        and student_profile.teacher_id = auth.uid()
    )
  )
  with check (
    public.is_teacher()
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id = results.student_id
        and student_profile.teacher_id = auth.uid()
    )
  );

drop policy if exists "Teachers manage test attempts" on public.test_attempts;
drop policy if exists "Students read own attempts" on public.test_attempts;
create policy "Students read own attempts" on public.test_attempts
  for select to authenticated using (student_id = auth.uid());
create policy "Linked teachers read test attempts" on public.test_attempts
  for select to authenticated
  using (
    public.is_teacher()
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id = test_attempts.student_id
        and student_profile.teacher_id = auth.uid()
    )
  );
create policy "Linked teachers grade test attempts" on public.test_attempts
  for update to authenticated
  using (
    public.is_teacher()
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id = test_attempts.student_id
        and student_profile.teacher_id = auth.uid()
    )
  )
  with check (
    public.is_teacher()
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id = test_attempts.student_id
        and student_profile.teacher_id = auth.uid()
    )
  );

drop policy if exists "Students start own attempts" on public.test_attempts;
create policy "Students start linked test attempts" on public.test_attempts
  for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id = auth.uid()
        and student_profile.role = 'student'
        and student_profile.teacher_id is not null
    )
    and exists (
      select 1 from public.tests test_record
      where test_record.id = test_attempts.test_id
        and (test_record.assigned_to is null or test_record.assigned_to = auth.uid())
    )
  );

create or replace function public.guard_student_test_attempt_write()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and not public.is_teacher() then
    if tg_op = 'INSERT' then
      if new.student_id <> auth.uid()
         or new.status <> 'in_progress'
         or new.total_score is not null
         or new.percentage is not null
         or new.grade is not null
         or new.passed is not null
         or new.feedback is not null then
        raise exception 'Students may only start their own ungraded test attempt.';
      end if;
    else
      if old.student_id <> auth.uid()
         or old.status <> 'in_progress'
         or new.status not in ('submitted', 'timed_out')
         or new.test_id is distinct from old.test_id
         or new.student_id is distinct from old.student_id
         or new.started_at is distinct from old.started_at
         or new.total_score is distinct from old.total_score
         or new.percentage is distinct from old.percentage
         or new.grade is distinct from old.grade
         or new.passed is distinct from old.passed
         or new.feedback is distinct from old.feedback then
        raise exception 'Students may submit an attempt but cannot change its marks.';
      end if;
      new.submitted_at := coalesce(old.submitted_at, now());
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_student_test_attempt_write on public.test_attempts;
create trigger guard_student_test_attempt_write
  before insert or update on public.test_attempts
  for each row execute function public.guard_student_test_attempt_write();

drop policy if exists "Teachers manage test answers" on public.test_answers;
drop policy if exists "Students read own answers" on public.test_answers;
drop policy if exists "Students upsert own answers" on public.test_answers;
drop policy if exists "Students save own answers" on public.test_answers;
create policy "Students read own answers" on public.test_answers
  for select to authenticated
  using (exists (
    select 1 from public.test_attempts attempt
    where attempt.id = test_answers.attempt_id and attempt.student_id = auth.uid()
  ));
create policy "Linked teachers read test answers" on public.test_answers
  for select to authenticated
  using (exists (
    select 1 from public.test_attempts attempt
    join public.profiles student_profile on student_profile.id = attempt.student_id
    where attempt.id = test_answers.attempt_id
      and student_profile.teacher_id = auth.uid()
      and public.is_teacher()
  ));
create policy "Students insert own active answers" on public.test_answers
  for insert to authenticated
  with check (exists (
    select 1 from public.test_attempts attempt
    where attempt.id = test_answers.attempt_id
      and attempt.student_id = auth.uid()
      and attempt.status = 'in_progress'
  ));
create policy "Students update own active answers" on public.test_answers
  for update to authenticated
  using (exists (
    select 1 from public.test_attempts attempt
    where attempt.id = test_answers.attempt_id
      and attempt.student_id = auth.uid()
      and attempt.status = 'in_progress'
  ))
  with check (exists (
    select 1 from public.test_attempts attempt
    where attempt.id = test_answers.attempt_id
      and attempt.student_id = auth.uid()
      and attempt.status = 'in_progress'
  ));
create policy "Linked teachers grade test answers" on public.test_answers
  for update to authenticated
  using (exists (
    select 1 from public.test_attempts attempt
    join public.profiles student_profile on student_profile.id = attempt.student_id
    where attempt.id = test_answers.attempt_id
      and student_profile.teacher_id = auth.uid()
      and public.is_teacher()
  ))
  with check (exists (
    select 1 from public.test_attempts attempt
    join public.profiles student_profile on student_profile.id = attempt.student_id
    where attempt.id = test_answers.attempt_id
      and student_profile.teacher_id = auth.uid()
      and public.is_teacher()
  ));

create or replace function public.guard_student_test_answer_write()
returns trigger language plpgsql as $$
declare
  attempt_student uuid;
  attempt_status text;
begin
  if auth.uid() is not null and not public.is_teacher() then
    select student_id, status into attempt_student, attempt_status
    from public.test_attempts where id = new.attempt_id;
    if attempt_student is distinct from auth.uid()
       or attempt_status <> 'in_progress'
       or new.marks_awarded is not null
       or new.feedback is not null
       or new.graded_by is not null
       or not exists (
         select 1 from public.test_questions question
         join public.test_attempts attempt on attempt.test_id = question.test_id
         where question.id = new.question_id and attempt.id = new.attempt_id
       ) then
      raise exception 'Students may only save ungraded answers for their own active test.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_student_test_answer_write on public.test_answers;
create trigger guard_student_test_answer_write
  before insert or update on public.test_answers
  for each row execute function public.guard_student_test_answer_write();

create or replace function public.protect_student_teacher_link()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and new.teacher_id is distinct from old.teacher_id then
    raise exception 'Teacher links can only be changed by the invitation or database setup flow.';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_student_teacher_link on public.profiles;
create trigger protect_student_teacher_link
  before update of teacher_id on public.profiles
  for each row execute function public.protect_student_teacher_link();

-- Keep uploaded handwritten work visible only to its student and linked teacher.
drop policy if exists "Teachers read student submissions" on storage.objects;
create policy "Linked teachers read student submissions"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'student-submissions'
    and public.is_teacher()
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id::text = (storage.foldername(name))[1]
        and student_profile.teacher_id = auth.uid()
    )
  );

drop policy if exists "Teachers delete submissions" on storage.objects;
create policy "Linked teachers delete student submissions"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'student-submissions'
    and public.is_teacher()
    and exists (
      select 1 from public.profiles student_profile
      where student_profile.id::text = (storage.foldername(name))[1]
        and student_profile.teacher_id = auth.uid()
    )
  );
