begin;
set constraints all immediate;
do $$
declare teacher uuid; address text:=gen_random_uuid()||'@example.invalid'; link public.invitations; other uuid:=gen_random_uuid();
begin
  select id into strict teacher from public.profiles where role='teacher' limit 1;
  insert into public.invitations(invited_by,email) values(teacher,address) returning * into link;
  begin
    insert into public.invitations(invited_by,email) values(teacher,upper(address));
    raise exception 'Duplicate accepted';
  exception when others then
    if sqlerrm not like 'A link is already active%' then raise; end if;
  end;
  perform set_config('request.jwt.claims',json_build_object('sub',other,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  if public.cancel_student_invitation(link.id) then raise exception 'Wrong owner'; end if;
  perform set_config('request.jwt.claims',json_build_object('sub',teacher,'role','authenticated')::text,true);
  if not public.cancel_student_invitation(link.id) then raise exception 'Cancel failed'; end if;
  if exists(select from public.verify_student_invitation(link.token)) then raise exception 'Cancelled token usable'; end if;
  insert into public.invitations(invited_by,email) values(teacher,address) returning * into link;
  execute 'reset role';
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(other,address,now(),jsonb_build_object('studyhub_invite',link.id,'studyhub_google_sub',other));
  if public.cancel_student_invitation(link.id) then raise exception 'Cancelled used invitation'; end if;
  if exists(select from public.verify_student_invitation(link.token)) then raise exception 'Token replay'; end if;
end $$;
select 'Duplicate, ownership, cancellation, reissue and single-use checks passed' as result;
rollback;
