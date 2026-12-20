begin;
set constraints all immediate;
do $$
declare t uuid; student uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); code uuid;
  first_email text:=student||'@example.invalid'; second_email text:=other||'@example.invalid';
  proof text:=gen_random_uuid()::text;
begin
  select id into strict t from public.profiles where role='teacher' limit 1;
  insert into public.invitations(invited_by,email) values(t,second_email) returning id into code;
  begin
    insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(other,first_email,now(),
      jsonb_build_object('studyhub_invite',code,'studyhub_google_sub',other));
    raise exception 'Email restriction ignored';
  exception when no_data_found then null; end;
  update public.invitations set expires_at=now()-interval '1 minute' where id=code;
  begin
    insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(other,second_email,now(),
      jsonb_build_object('studyhub_invite',code,'studyhub_google_sub',other));
    raise exception 'Expired code accepted';
  exception when no_data_found then null; end;
  insert into public.invitations(invited_by,email) values(t,null) returning id into code;
  begin
    insert into auth.users(id,email,raw_user_meta_data) values(other,first_email,jsonb_build_object('studyhub_invite',code));
    raise exception 'Unsafe signup';
  exception when others then if sqlerrm not like 'Use Google%' then raise; end if; end;
  set constraints all deferred;
  insert into auth.users(id,email) values(student,first_email);
  update auth.users set email_confirmed_at=now(),raw_app_meta_data=jsonb_build_object('studyhub_invite',code,'studyhub_google_sub',student) where id=student;
  set constraints all immediate;
  if public.google_login_target(student::text,first_email,proof) is distinct from student then raise exception 'Login failed'; end if;
  begin
    perform public.google_login_target(student::text,first_email,proof);
    raise exception 'Replayed proof accepted';
  exception when unique_violation then null; end;
  if not exists(select from public.profiles where id=student and teacher_id=t and role='student') then raise exception 'Wrong teacher'; end if;
  begin
    perform public.google_login_target(other::text,first_email,gen_random_uuid()::text);
    raise exception 'Wrong Google allowed';
  exception when others then if sqlerrm <> 'Wrong identity' then raise; end if; end;
  begin
    insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(other,second_email,now(),
      jsonb_build_object('studyhub_invite',code,'studyhub_google_sub',other));
    raise exception 'Code replay allowed';
  exception when no_data_found then null; end;
  update auth.users set email=second_email,raw_app_meta_data=jsonb_build_object('studyhub_previous_sub',student,'studyhub_google_sub',other) where id=student;
  if public.google_login_target(other::text,second_email,gen_random_uuid()::text) is distinct from student then raise exception 'Switch failed'; end if;
  if public.google_login_target(student::text,first_email,gen_random_uuid()::text) is not null then raise exception 'Old login retained'; end if;
  if not exists(select from public.profiles where id=student and email=second_email and teacher_id=t) then raise exception 'Profile changed'; end if;
end $$;
select 'Google binding, code replay, switch, old identity rejection and teacher link passed' as checks;
rollback;
