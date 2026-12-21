-- Compare live roster permissions without logging in as a student or changing data.
begin;
do $$
declare r record; expected integer[]; actual integer[]; verified int := 0;
begin
  for r in select id,token from public.invitations where role='student' and accepted_at is null
    and revoked_at is null and expires_at>now()
  loop
    execute 'set local role anon';
    if not exists(select from public.verify_student_invitation(r.token) v where v.id=r.id and v.token=r.token)
      then raise exception 'Pending code not recognized on invitation page'; end if;
    execute 'reset role';
    execute 'set local role service_role';
    if not exists(select from public.verify_student_invitation(r.token) v where v.id=r.id)
      then raise exception 'Pending code not recognized during Google enrollment'; end if;
    execute 'reset role';
  end loop;
  for r in select p.id,p.teacher_id from public.profiles p join public.profiles t
    on t.id=p.teacher_id and t.role='teacher'
    where p.role='student' and p.status='active' and p.removed_at is null
  loop
    select array[count(distinct s.id),count(distinct u.id),count(k.id)] into expected
      from public.subjects s left join public.syllabus_units u on u.subject_id=s.id
      left join public.syllabus_topics k on k.unit_id=u.id where s.teacher_id=r.teacher_id;
    perform set_config('request.jwt.claims',json_build_object('sub',r.id,'role','authenticated')::text,true);
    execute 'set local role authenticated';
    select array[count(distinct s.id),count(distinct u.id),count(k.id)] into actual
      from public.subjects s left join public.syllabus_units u on u.subject_id=s.id
      left join public.syllabus_topics k on k.unit_id=u.id where s.teacher_id=r.teacher_id;
    if actual <> expected then raise exception 'Syllabus mismatch % vs %',actual,expected; end if;
    if exists(select from public.tests t where t.created_by is distinct from r.teacher_id
        or (t.assigned_to is not null and t.assigned_to<>r.id)) then raise exception 'Test outside class'; end if;
    if exists(select from public.subjects s where s.teacher_id is distinct from r.teacher_id)
      then raise exception 'Subject outside class'; end if;
    if exists(select from public.invitations) then raise exception 'Student can list invitations'; end if;
    if exists(select from public.topic_progress where student_id<>r.id) then raise exception 'Progress not private'; end if;
    execute 'reset role';
    verified:=verified+1;
  end loop;
  if verified=0 then raise exception 'No active linked students to check'; end if;
end $$;
rollback;
select 'All active student syllabus counts match teacher and invitations are private' as checks;
