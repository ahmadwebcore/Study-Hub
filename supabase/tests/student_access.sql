-- Run in SQL Editor. Test records are rolled back.
begin;
do $$
declare t uuid; s uuid:=gen_random_uuid(); tok text;
begin
  select id into strict t from public.profiles where role='teacher' order by created_at limit 1;
  insert into public.invitations(email,invited_by) values(s||'@example.invalid',t) returning token into tok;
  insert into auth.users(id,email,raw_user_meta_data) values(s,s||'@example.invalid',jsonb_build_object('full_name','Rollback check','invite_token',tok));
  perform set_config('request.jwt.claims',json_build_object('sub',t,'role','authenticated','aal','aal2')::text,true);
  execute 'set local role authenticated';
  perform public.manage_student_access(s,'authenticator');
  perform public.manage_student_access(s,'remove');
  if not exists(select 1 from public.profiles where id=s and removed_at is not null and status='inactive') then raise exception 'Removal failed'; end if;
  perform public.manage_student_access(s,'restore');
  if not exists(select 1 from public.profiles where id=s and removed_at is null and status='active') then raise exception 'Restore failed'; end if;
  perform set_config('request.jwt.claims',json_build_object('sub',s,'role','authenticated','aal','aal2')::text,true);
  if not exists(select 1 from public.notifications where recipient_id=s and entity_type='authenticator_change') then raise exception 'Missing notification'; end if;
  begin
    perform public.manage_student_access(s,'remove');
    raise exception 'Student allowed';
  exception when others then
    if sqlerrm <> 'Verified teacher required' then raise; end if;
  end;
end $$;
select 'Removal, restore, notification, student denial passed' as test;
rollback;
