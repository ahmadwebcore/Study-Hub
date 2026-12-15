begin;
alter table public.profiles add column if not exists removed_at timestamptz;

create or replace function public.guard_roster_state() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') and
    (new.status is distinct from old.status or new.removed_at is distinct from old.removed_at)
  then raise exception 'Use student access controls'; end if;
  return new;
end $$;
create or replace trigger guard_roster_state before update of status,removed_at on public.profiles
for each row execute function public.guard_roster_state();

create or replace function public.manage_student_access(student uuid, operation text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); target public.profiles; mode text;
begin
  if auth.jwt()->>'aal' is distinct from 'aal2' or not exists
    (select 1 from public.profiles where id=actor and role='teacher')
  then raise exception 'Verified teacher required'; end if;
  select * into target from public.profiles where id=student and teacher_id=actor and role='student' for update;
  if not found then raise exception 'Student is not linked to this teacher'; end if;
  if operation='authenticator' then
    if target.status <> 'active' then raise exception 'Restore access first'; end if;
    mode := case when exists(select 1 from auth.mfa_factors where user_id=student and factor_type='totp' and status='verified')
      then 'verified' else 'setup' end;
    insert into public.notifications(recipient_id,actor_id,title,message,category,action_url,action_label,entity_type,entity_id)
    values(student,actor,'Authenticator change requested','Your teacher requested a new authenticator. Use your own phone and never share your code.','system','/settings?tab=security','Manage authenticator','authenticator_change',student)
    on conflict(recipient_id,entity_type,entity_id) do update set created_at=now(),read_at=null,actor_id=actor;
    return jsonb_build_object('mode',mode);
  end if;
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
