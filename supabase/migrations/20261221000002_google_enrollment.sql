begin;
-- Signup and invitation consumption commit together. The Edge Function supplies the
-- invitation ID via admin-only app metadata after verifying the private code.
create or replace function public.handle_new_user() returns trigger language plpgsql
security definer set search_path='' as $$
declare i public.invitations; subject_id text; metadata jsonb;
begin
  select raw_app_meta_data into metadata from auth.users where id=new.id and email_confirmed_at is not null;
  subject_id:=metadata->>'studyhub_google_sub';
  if subject_id is null or length(subject_id)<1 then raise exception 'Use Google and your invitation code'; end if;
  select v.* into strict i from public.invitations v
    join public.profiles t on t.id=v.invited_by and t.role='teacher' and t.status='active'
    where v.id=(metadata->>'studyhub_invite')::uuid and v.role='student'
      and (v.email is null or lower(trim(v.email))=lower(new.email))
      and v.accepted_at is null and v.revoked_at is null and v.expires_at>now() for update of v;
  insert into studyhub_private.google_bindings values(new.id,subject_id,lower(new.email));
  insert into public.profiles(id,full_name,email,role,academic_class,course,board,academic_session,teacher_id)
    values(new.id,coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),split_part(new.email,'@',1)),
    lower(new.email),'student',i.academic_class,i.course,i.board,i.academic_session,i.invited_by);
  update public.invitations set accepted_at=now(),email=lower(new.email) where id=i.id;
  return new;
end $$;

-- Auth writes administrator metadata after the initial insert, within the same transaction.
drop trigger if exists on_auth_user_created on auth.users;
create constraint trigger on_auth_user_created after insert on auth.users
  deferrable initially deferred for each row execute function public.handle_new_user();

notify pgrst,'reload schema';
commit;
