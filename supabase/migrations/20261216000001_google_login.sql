begin;
-- Fail closed on invalid invites; never create silently disconnected students.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare invitation_record public.invitations%rowtype; assigned_role public.user_role := 'student';
begin
  -- Supabase sets app metadata. Never trust a provider name supplied in user metadata.
  if new.raw_app_meta_data->>'provider' = 'google' then
    if new.raw_user_meta_data->>'email_verified' is distinct from 'true' then
      raise exception 'Google must verify your email first';
    end if;
    -- Redirect sign-in cannot carry a registration token. Only accept a unique
    -- active invitation for this verified address, never guess between teachers.
    begin
      select i.* into strict invitation_record from public.invitations i
        join public.profiles teacher on teacher.id=i.invited_by and teacher.role='teacher'
        where lower(trim(i.email))=lower(trim(new.email)) and i.role='student'
          and i.accepted_at is null and i.expires_at>now()
        for update of i;
    exception when no_data_found or too_many_rows then
      raise exception 'Use a single active invitation for your Google email';
    end;
  elsif not exists(select 1 from public.profiles) then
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

create or replace function public.manage_student_access(student uuid, operation text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); target public.profiles;
begin
  if actor is null or not exists
    (select 1 from public.profiles where id=actor and role='teacher')
  then raise exception 'Verified teacher required'; end if;
  select * into target from public.profiles where id=student and teacher_id=actor and role='student' for update;
  if not found then raise exception 'Student is not linked to this teacher'; end if;
  if operation is null or operation not in ('restore','pause','remove') then raise exception 'Invalid action'; end if;
  if operation='pause' and target.removed_at is not null then raise exception 'Student already removed'; end if;
  update public.profiles set status=case when operation='restore' then 'active' else 'inactive' end,
    removed_at=case when operation='remove' then now() else null end
    where id=student returning * into target;
  return jsonb_build_object('id',student,'status',target.status,'removed',target.removed_at is not null);
end $$;
revoke all on function public.manage_student_access(uuid,text) from public,anon;
grant execute on function public.manage_student_access(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
