-- Run with supabase db query --remote --file ... . All fixtures roll back.
-- Uses authenticated RLS, not service-role reads, for the actual flow.
begin;
set constraints all immediate;
create function pg_temp.check_flow(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %', label; end if; end $$;
do $$
declare t uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); s uuid := gen_random_uuid(); exam uuid := gen_random_uuid(); tok text;
begin
  select id into strict t from public.profiles where role='teacher' order by created_at limit 1;
  perform set_config('flow.teacher', t::text, true);
  perform set_config('flow.student_a', a::text, true);
  perform set_config('flow.student_b', b::text, true);
  perform set_config('flow.test', exam::text, true);
  perform set_config('request.jwt.claims',json_build_object('sub',t,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  insert into public.invitations(email,invited_by) values (a||'@example.invalid',t) returning token into tok;
  execute 'reset role';
  execute 'set local role anon';
  perform pg_temp.check_flow((select count(*)=1 from public.verify_student_invitation(tok)), 'anonymous student verifies valid invitation');
  perform pg_temp.check_flow((select count(*)=0 from public.invitations), 'anonymous users cannot list invitations');
  execute 'reset role';
  perform set_config('request.jwt.claims','{}',true);
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
    select a,a||'@example.invalid',now(),jsonb_build_object('studyhub_google_sub',a,'studyhub_invite',id)
    from public.invitations where token=tok;
  perform pg_temp.check_flow((select count(*)=0 from public.verify_student_invitation(tok)), 'accepted invitation cannot be reused');
  insert into public.invitations(email,invited_by) values (b||'@example.invalid',t) returning token into tok;
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
    select b,b||'@example.invalid',now(),jsonb_build_object('studyhub_google_sub',b,'studyhub_invite',id)
    from public.invitations where token=tok;
  perform pg_temp.check_flow((select count(*)=2 from public.profiles where id in(a,b) and teacher_id=t), 'signup links both students');
  insert into public.subjects(id,name,code,teacher_id) values(s,'Rollback verification',s::text,t);
  insert into public.tests(id,subject_id,title,date,time,total_marks,passing_marks,syllabus_coverage,created_by)
    values(exam,s,'Rollback verification test',current_date,'12:00',50,20,'Verification',t);
  insert into public.test_questions(test_id,question_text,marks) values(exam,'Verification question',50);
  begin
    insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),gen_random_uuid()||'@example.invalid','{"invite_token":"invalid"}');
    raise exception 'FAIL: invalid invitation created an account';
  exception when others then
    if sqlerrm <> 'Use Google and your invitation code' then raise; end if;
  end;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub',current_setting('flow.student_a'),'role','authenticated')::text,true);
select pg_temp.check_flow((select count(*)=1 from public.profiles where id in(current_setting('flow.student_a')::uuid,current_setting('flow.student_b')::uuid)), 'student cannot read other student profile');
insert into public.test_paper_submissions(test_id,student_id,page_paths,page_names,page_sizes)
  values(current_setting('flow.test')::uuid,current_setting('flow.student_a')::uuid,array[current_setting('flow.student_a')||'/verification.pdf'],array['verification.pdf'],array[10]);
insert into public.test_attempts(test_id,student_id) values(current_setting('flow.test')::uuid,current_setting('flow.student_a')::uuid);
insert into public.test_answers(attempt_id,question_id,text_answer)
select a.id,q.id,'draft' from public.test_attempts a join public.test_questions q on q.test_id=a.test_id
where a.test_id=current_setting('flow.test')::uuid;
insert into public.test_answers(attempt_id,question_id,text_answer,is_flagged_for_review)
select a.id,q.id,'final answer',true from public.test_attempts a join public.test_questions q on q.test_id=a.test_id
where a.test_id=current_setting('flow.test')::uuid
on conflict(attempt_id,question_id) do update set text_answer=excluded.text_answer,is_flagged_for_review=excluded.is_flagged_for_review;
update public.test_attempts set status='submitted' where test_id=current_setting('flow.test')::uuid;
select set_config('request.jwt.claims', json_build_object('sub',current_setting('flow.student_b'),'role','authenticated')::text,true);
select pg_temp.check_flow((select count(*)=0 from public.test_paper_submissions where test_id=current_setting('flow.test')::uuid), 'other student cannot read paper');
select pg_temp.check_flow((select count(*)=0 from public.test_attempts where test_id=current_setting('flow.test')::uuid), 'other student cannot read attempt');
do $$ begin
  begin
    perform public.grade_online_test(gen_random_uuid(),'[]','Not allowed');
    raise exception 'FAIL: student grading allowed';
  exception when others then if sqlerrm not like '%Only the linked teacher%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims', json_build_object('sub',current_setting('flow.teacher'),'role','authenticated')::text,true);
select pg_temp.check_flow((select count(*)=2 from public.profiles where id in(current_setting('flow.student_a')::uuid,current_setting('flow.student_b')::uuid)), 'teacher sees both linked students');
select pg_temp.check_flow((select count(*)=1 from public.test_answers ans join public.test_attempts a on ans.attempt_id=a.id
  where a.test_id=current_setting('flow.test')::uuid and ans.text_answer='final answer' and ans.is_flagged_for_review),
  'teacher receives final edited answer with review flag');
select pg_temp.check_flow((select count(*)=2 from public.notifications where actor_id=current_setting('flow.student_a')::uuid and entity_type in('test_paper_submission','test_attempt')), 'teacher receives paper and online submission notifications');
update public.test_paper_submissions set score=42,status='graded',feedback='Rollback verification',graded_by=current_setting('flow.teacher')::uuid,graded_at=now() where test_id=current_setting('flow.test')::uuid;
do $$ begin
  begin
    update public.test_paper_submissions set score=51 where test_id=current_setting('flow.test')::uuid;
    raise exception 'FAIL: oversized marks accepted';
  exception when others then if sqlerrm not like '%Marks cannot exceed%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims', json_build_object('sub',current_setting('flow.student_a'),'role','authenticated')::text,true);
select pg_temp.check_flow((select score=42 and max_score=50 and percentage=84 and grade='A' and feedback='Rollback verification' from public.results where test_id=current_setting('flow.test')::uuid), 'student receives saved 42/50 result');
select pg_temp.check_flow((select count(*)=1 from public.notifications where entity_type='test_result' and message like '%42%50%'), 'student receives grade notification');
update public.notifications set read_at=now() where entity_type='test_result';
select pg_temp.check_flow((select read_at is not null from public.notifications where entity_type='test_result'), 'notification read state persists');
select set_config('request.jwt.claims', json_build_object('sub',current_setting('flow.student_b'),'role','authenticated')::text,true);
select pg_temp.check_flow((select count(*)=0 from public.results where test_id=current_setting('flow.test')::uuid), 'other student cannot read marks');
select pg_temp.check_flow((select count(*)=0 from public.notifications where entity_type='test_result'), 'other student cannot read result notification');
select set_config('request.jwt.claims', json_build_object('sub',current_setting('flow.teacher'),'role','authenticated')::text,true);
select public.grade_online_test(
  (select id from public.test_attempts where test_id=current_setting('flow.test')::uuid),
  (select jsonb_agg(jsonb_build_object('questionId',id,'marksAwarded',45)) from public.test_questions where test_id=current_setting('flow.test')::uuid),
  'Atomic grading verification');
select pg_temp.check_flow((select total_score=45 and status='graded' from public.test_attempts where test_id=current_setting('flow.test')::uuid),'online attempt grade saved');
select set_config('request.jwt.claims', json_build_object('sub',current_setting('flow.student_a'),'role','authenticated')::text,true);
select pg_temp.check_flow((select score=45 and percentage=90 and grade='A*' and feedback='Atomic grading verification' from public.results where test_id=current_setting('flow.test')::uuid),'atomic online result saved');
select pg_temp.check_flow((select read_at is null and message like '%45%50%' from public.notifications where entity_type='test_result'),'revised marks refresh notification');
rollback;
select 'PASS: signup link, invalid invite rejection, roster isolation, paper and online alerts, grading limits, atomic online grading, private results, notification read state; all fixtures rolled back' as verification;
