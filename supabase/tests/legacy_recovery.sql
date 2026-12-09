begin;
create function pg_temp.check_recovery(ok boolean,label text) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'FAIL: %',label;end if;end $$;
do $$
declare teacher uuid;student uuid:=gen_random_uuid();token text;fixture_email text:=student::text||'@example.invalid';expected integer;
begin
 select id into strict teacher from public.profiles where role='teacher';
 perform set_config('request.jwt.claims',json_build_object('sub',teacher,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 perform public.recover_student_entries(jsonb_build_array(jsonb_build_object('id',student,'name','Rollback recovery check','email',fixture_email)),'browser_saved_list');
 perform public.recover_student_entries(jsonb_build_array(jsonb_build_object('id',student,'name','Rollback recovery check','email',fixture_email)),'browser_saved_list');
 perform pg_temp.check_recovery((select count(*)=1 from public.recovered_students where teacher_id=teacher and legacy_key=student::text),'recovery is idempotent');
 select (public.invite_recovered_student(id,fixture_email)).token into token from public.recovered_students where teacher_id=teacher and legacy_key=student::text;
 select count(*) into expected from public.legacy_syllabus_map where teacher_id=teacher and kind='subject';
 execute 'reset role';
 insert into auth.users(id,email,raw_user_meta_data) values(student,fixture_email,jsonb_build_object('full_name','Rollback recovery check','invite_token',token));
 perform pg_temp.check_recovery((select student_id=student from public.recovered_students where teacher_id=teacher and legacy_key=student::text),'signup links preserved roster');
 perform pg_temp.check_recovery((select count(*)=expected from public.student_subjects where student_id=student),'signup assigns recovered syllabus');
 perform set_config('request.jwt.claims',json_build_object('sub',student,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 perform pg_temp.check_recovery((select count(*)=0 from public.recovered_students),'student cannot read private recovery records');
 perform pg_temp.check_recovery((select count(*)>=8 from public.books where uploaded_by=teacher),'linked student can read recovered library documents');
 perform pg_temp.check_recovery((select count(*)>=90 from public.tests where created_by=teacher and subject_id in(select subject_id from public.student_subjects where student_id=student)),'linked student can read restored timetable');
 perform public.save_workspace_record('reading:rollback-check','target',jsonb_build_object('recordType','reading_log','bookId',(select id from public.books limit 1),'pages',3));
 perform pg_temp.check_recovery((select count(*)=1 from public.workspace_records where owner_id=student and kind='target' and data->>'recordType'='reading_log' and (data->>'pages')::int=3),'reading log persists in database');
 begin
  perform public.recover_student_entries('[]','browser_saved_list');raise exception 'FAIL: student import allowed';
 exception when others then if sqlerrm not like '%Teacher access required%' then raise;end if;end;
 execute 'reset role';
 perform set_config('request.jwt.claims',json_build_object('sub',teacher,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 perform pg_temp.check_recovery((select count(*)=1 from public.workspace_records where owner_id=student and kind='target' and data->>'recordType'='reading_log'),'linked teacher can read student progress');
 execute 'reset role';
end $$;
rollback;
select 'PASS: idempotent recovery, invite signup links roster and syllabus, student isolation; fixtures rolled back' as verification;
