-- Fail closed on invalid invites; never create silently disconnected students.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare invitation_record public.invitations%rowtype; assigned_role public.user_role := 'student';
begin
  if not exists(select 1 from public.profiles) then
    assigned_role := 'teacher';
  else
    select i.* into invitation_record from public.invitations i
    join public.profiles teacher on teacher.id=i.invited_by and teacher.role='teacher'
    where i.token=trim(new.raw_user_meta_data->>'invite_token')
      and lower(trim(i.email))=lower(trim(new.email)) and i.role='student'
      and i.accepted_at is null and i.expires_at>now()
    for update of i;
    if not found then raise exception 'A valid, unused student invitation matching this email is required.'; end if;
  end if;
  insert into public.profiles(id,full_name,email,role,academic_class,course,board,academic_session,teacher_id)
  values(new.id,coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),split_part(new.email,'@',1)),
    lower(trim(new.email)),assigned_role,invitation_record.academic_class,invitation_record.course,
    invitation_record.board,invitation_record.academic_session,invitation_record.invited_by);
  if invitation_record.id is not null then
    update public.invitations set accepted_at=now() where id=invitation_record.id;
  end if;
  return new;
end $$;

-- Anonymous users can verify one unguessable token, not enumerate every invite.
drop policy if exists "Verify invitation by token" on public.invitations;
drop policy if exists "Teachers manage invitations" on public.invitations;
create policy "Teachers manage own student invitations" on public.invitations
  for all to authenticated using(public.is_teacher() and invited_by=auth.uid())
  with check(public.is_teacher() and invited_by=auth.uid() and role='student');
create or replace function public.verify_student_invitation(invitation_token text)
returns setof public.invitations language sql stable security definer set search_path=public,pg_temp as $$
  select i.* from public.invitations i join public.profiles p on p.id=i.invited_by and p.role='teacher'
  where i.token=trim(invitation_token) and i.role='student' and i.accepted_at is null and i.expires_at>now()
$$;
revoke all on function public.verify_student_invitation(text) from public;
grant execute on function public.verify_student_invitation(text) to anon,authenticated;

-- Remove the legacy broad policy that let unrelated teachers update attempts.
drop policy if exists "Students submit own attempts" on public.test_attempts;
create policy "Students submit own attempts" on public.test_attempts for update to authenticated
  using(student_id=auth.uid() and status='in_progress')
  with check(student_id=auth.uid() and status in('submitted','timed_out'));

create or replace function public.validate_test_paper_grade()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare limit_marks numeric;
begin
  select total_marks into strict limit_marks from public.tests where id=new.test_id;
  if new.score>limit_marks then raise exception 'Marks cannot exceed the test total (%).',limit_marks; end if;
  if new.status='graded' and new.score is null then raise exception 'A graded paper requires marks.'; end if;
  if tg_op='UPDATE' and (new.student_id is distinct from old.student_id or new.test_id is distinct from old.test_id) then
    raise exception 'A submitted paper cannot be reassigned.';
  end if;
  return new;
end $$;
create trigger validate_test_paper_grade before insert or update on public.test_paper_submissions
  for each row execute function public.validate_test_paper_grade();

-- One transaction saves answers, the attempt and its official result/notification.
create or replace function public.grade_online_test(p_attempt_id uuid,p_marks jsonb,p_feedback text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.test_attempts%rowtype; t public.tests%rowtype; item jsonb; q public.test_questions%rowtype;
  score_sum numeric:=0; score_value numeric; pct numeric; letter text; result_id uuid;
begin
  select * into a from public.test_attempts where id=p_attempt_id for update;
  if not found or not public.is_teacher() or not exists(select 1 from public.profiles where id=a.student_id and teacher_id=auth.uid()) then
    raise exception 'Only the linked teacher may grade this attempt.';
  end if;
  if a.status not in('submitted','timed_out','graded') then raise exception 'The student has not submitted this attempt.'; end if;
  select * into strict t from public.tests where id=a.test_id;
  if jsonb_typeof(p_marks) is distinct from 'array' then raise exception 'Question marks are required.'; end if;
  if jsonb_array_length(p_marks)=0 or jsonb_array_length(p_marks)<>(select count(*) from public.test_questions where test_id=a.test_id)
    or (select count(distinct value->>'questionId') from jsonb_array_elements(p_marks))<>jsonb_array_length(p_marks) then
    raise exception 'Provide exactly one mark for every question.';
  end if;
  for item in select value from jsonb_array_elements(p_marks) loop
    select * into q from public.test_questions where id=(item->>'questionId')::uuid and test_id=a.test_id;
    if not found then raise exception 'Question does not belong to this test.'; end if;
    score_value := (item->>'marksAwarded')::numeric;
    if score_value is null or score_value='NaN'::numeric or score_value<0 or score_value>q.marks then
      raise exception 'Question mark is outside the allowed range.';
    end if;
    insert into public.test_answers(attempt_id,question_id,marks_awarded,feedback,graded_by)
      values(a.id,q.id,score_value,item->>'feedback',auth.uid())
      on conflict(attempt_id,question_id) do update set marks_awarded=excluded.marks_awarded,feedback=excluded.feedback,graded_by=excluded.graded_by;
    score_sum:=score_sum+score_value;
  end loop;
  if score_sum>t.total_marks then raise exception 'Marks exceed the test total.'; end if;
  pct:=round(score_sum/t.total_marks*100);
  letter:=case when pct>=90 then 'A*' when pct>=80 then 'A' when pct>=70 then 'B' when pct>=60 then 'C' when pct>=50 then 'D' else 'F' end;
  update public.test_attempts set status='graded',total_score=score_sum,percentage=pct,grade=letter,
    passed=score_sum>=t.passing_marks,feedback=p_feedback where id=a.id;
  insert into public.results(test_id,student_id,score,max_score,percentage,passing_marks,passed,grade,feedback)
    values(t.id,a.student_id,score_sum,t.total_marks,pct,t.passing_marks,score_sum>=t.passing_marks,letter,p_feedback)
    on conflict(test_id,student_id) do update set score=excluded.score,max_score=excluded.max_score,
      percentage=excluded.percentage,passing_marks=excluded.passing_marks,passed=excluded.passed,
      grade=excluded.grade,feedback=excluded.feedback,created_at=now()
    returning id into result_id;
  return result_id;
end $$;
revoke all on function public.grade_online_test(uuid,jsonb,text) from public;
grant execute on function public.grade_online_test(uuid,jsonb,text) to authenticated;

do $$ declare table_name text; begin
  foreach table_name in array array['profiles','results','test_paper_submissions','test_attempts'] loop
    if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(
      select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=table_name
    ) then execute format('alter publication supabase_realtime add table public.%I',table_name); end if;
  end loop;
end $$;
