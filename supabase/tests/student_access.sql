-- Run in SQL Editor. Test records are rolled back.
begin;
set constraints all immediate;
do $$
declare t uuid; s uuid:=gen_random_uuid(); code uuid;
begin
  select id into strict t from public.profiles where role='teacher' order by created_at limit 1;
  insert into public.invitations(email,invited_by) values(s||'@example.invalid',t) returning id into code;
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(s,s||'@example.invalid',now(),
     jsonb_build_object('studyhub_invite',code,'studyhub_google_sub',s));
  perform set_config('request.jwt.claims',json_build_object('sub',t,'role','authenticated','aal','aal1')::text,true);
  execute 'set local role authenticated';
  perform public.manage_student_access(s,'remove');
  if not exists(select 1 from public.profiles where id=s and removed_at is not null and status='inactive') then raise exception 'Removal failed'; end if;
  perform public.manage_student_access(s,'restore');
  if not exists(select 1 from public.profiles where id=s and removed_at is null and status='active') then raise exception 'Restore failed'; end if;
  perform set_config('request.jwt.claims',json_build_object('sub',s,'role','authenticated','aal','aal1')::text,true);
  begin
    perform public.manage_student_access(s,'remove');
    raise exception 'Student allowed';
  exception when others then
    if sqlerrm <> 'Verified teacher required' then raise; end if;
  end;
end $$;
select 'Google enrollment, removal, restore, student denial passed' as test;
rollback;
