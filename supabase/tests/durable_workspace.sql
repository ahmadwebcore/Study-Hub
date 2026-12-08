-- Run with supabase db query --remote --file ... . All fixtures roll back.
-- Uses authenticated RLS, not service-role reads, for the actual flow.
begin;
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
  insert into auth.users(id,email,raw_user_meta_data) values(a,a||'@example.invalid',jsonb_build_object('full_name','Rollback verification A','invite_token',tok));
  perform pg_temp.check_flow((select count(*)=0 from public.verify_student_invitation(tok)), 'accepted invitation cannot be reused');
  insert into public.invitations(email,invited_by) values (b||'@example.invalid',t) returning token into tok;
  insert into auth.users(id,email,raw_user_meta_data) values(b,b||'@example.invalid',jsonb_build_object('full_name','Rollback verification B','invite_token',tok));
  perform pg_temp.check_flow((select count(*)=2 from public.profiles where id in(a,b) and teacher_id=t), 'signup links both students');
  insert into public.subjects(id,name,code,teacher_id) values(s,'Rollback verification',s::text,t);
  insert into public.tests(id,subject_id,title,date,time,total_marks,passing_marks,syllabus_coverage,created_by)
    values(exam,s,'Rollback verification test',current_date,'12:00',50,20,'Verification',t);
  insert into public.test_questions(test_id,question_text,marks) values(exam,'Verification question',50);
  begin
    insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),gen_random_uuid()||'@example.invalid','{"invite_token":"invalid"}');
    raise exception 'FAIL: invalid invitation created an account';
  exception when others then
    if sqlerrm not like '%valid, unused student invitation%' then raise; end if;
  end;
end $$;

select set_config('request.jwt.claims',json_build_object('sub',current_setting('flow.teacher'),'role','authenticated')::text,true);
set local role authenticated;
select public.save_workspace_record('verify-task','task',jsonb_build_object('title','Verification work','subjectId',(select subject_id::text from public.tests where id=current_setting('flow.test')::uuid),'status','pending'),current_setting('flow.student_a')::uuid);

select set_config('request.jwt.claims',json_build_object('sub',current_setting('flow.student_b'),'role','authenticated')::text,true);
select pg_temp.check_flow((select count(*)=0 from public.workspace_records where id='verify-task'),'student B cannot read student A task');
do $$ begin
 begin
  perform public.save_workspace_record('verify-task','task','{"status":"submitted_for_approval"}');
  raise exception 'FAIL: other student edited task';
 exception when others then if sqlerrm not like '%Record access denied%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims',json_build_object('sub',current_setting('flow.student_a'),'role','authenticated')::text,true);
do $$ begin
 begin
  perform public.save_workspace_record('verify-task','task','{"status":"approved"}');
  raise exception 'FAIL: student self-approved';
 exception when others then if sqlerrm not like '%Only the teacher%' then raise; end if; end;
end $$;
select public.save_workspace_record('verify-task','task','{"status":"submitted_for_approval","title":"Spoofed","studentSubmission":{"notes":"Completed exercise"}}');
select pg_temp.check_flow((select data->>'title'='Verification work' and data->>'status'='submitted_for_approval' from public.workspace_records where kind='task' and id='verify-task'),'submission preserves teacher instructions');
select public.save_workspace_record('spoof','attendance','{"date":"1999-01-01","studentName":"Wrong","status":"absent"}');
select pg_temp.check_flow((select count(*)=1 from public.workspace_records where kind='attendance' and student_id=auth.uid() and data->>'date'=(now() at time zone 'Asia/Karachi')::date::text and data->>'status'='present'),'attendance uses server identity and date');
select public.save_workspace_record('again','attendance','{}');
select pg_temp.check_flow((select count(*)=1 from public.workspace_records where kind='attendance' and student_id=auth.uid()),'attendance idempotent');
select public.save_workspace_record('message','chat','{"text":"Private student message","timestamp":"2026-12-08T00:00:00Z"}');
select public.save_workspace_record('book','target','{"subjectId":"reading","totalPages":100,"completedPages":4}');
select public.save_workspace_record('resource','media',jsonb_build_object('storagePath',auth.uid()::text||'/verification.pdf'));
insert into storage.objects(bucket_id,name) values('workspace-media',auth.uid()::text||'/verification.pdf');
select set_config('request.jwt.claims',json_build_object('sub',current_setting('flow.student_b'),'role','authenticated')::text,true);
select pg_temp.check_flow((select count(*)=0 from public.workspace_records where kind='chat' and data->>'text'='Private student message'),'chat is private from other students');
select pg_temp.check_flow((select count(*)=0 from storage.objects where bucket_id='workspace-media' and name=current_setting('flow.student_a')||'/verification.pdf'),'other student cannot read uploaded file');
select set_config('request.jwt.claims',json_build_object('sub',current_setting('flow.teacher'),'role','authenticated')::text,true);
select pg_temp.check_flow((select count(*)=0 from public.workspace_records where kind='chat' and data->>'text'='Private student message'),'teacher cannot read student private chat');
select pg_temp.check_flow((select count(*)=1 from storage.objects where bucket_id='workspace-media' and name=current_setting('flow.student_a')||'/verification.pdf'),'linked teacher can read uploaded file');
select pg_temp.check_flow((select count(*)=1 from public.notifications where actor_id=current_setting('flow.student_a')::uuid and entity_type='workspace_task'),'teacher receives task submission notification');
select public.save_workspace_record('verify-task','task',(select data||'{"status":"approved","approval":{"feedback":"Reviewed"}}'::jsonb from public.workspace_records where kind='task' and id='verify-task'));
select set_config('request.jwt.claims',json_build_object('sub',current_setting('flow.student_a'),'role','authenticated')::text,true);
select pg_temp.check_flow((select data->>'status'='approved' and data#>>'{approval,feedback}'='Reviewed' from public.workspace_records where kind='task' and id='verify-task'),'student receives approved work and feedback');
select pg_temp.check_flow((select count(*)=2 from public.notifications where recipient_id=auth.uid() and entity_type='workspace_task'),'student receives assignment and approval notifications');
select pg_temp.check_flow((select count(*)>=2 from public.workspace_records where kind='activity' and student_id=auth.uid()),'actual changes create exportable activity');
select pg_temp.check_flow(public.claim_assistant_request(),'authenticated assistant request allowed');
reset role;
rollback;
select 'PASS: workspace authorization, persistence, private chat, storage, attendance, task notifications and approval' as verification;
