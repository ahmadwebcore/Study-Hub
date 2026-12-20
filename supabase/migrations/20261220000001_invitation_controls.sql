begin;
alter table public.invitations add column if not exists revoked_at timestamptz;

-- Existing tokens keep their original expiry. Prevent two simultaneous new links.
create or replace function public.guard_student_invite() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.role <> 'student' then return new; end if;
  new.email := lower(trim(new.email));
  if new.email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Enter a valid email address.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.invited_by::text || new.email, 0));
  if exists(select from public.profiles where teacher_id=new.invited_by and lower(trim(email))=new.email) then
    raise exception 'This student already has an account. Check Active, Inactive or Removed students.';
  end if;
  if exists(select from public.invitations where invited_by=new.invited_by and lower(trim(email))=new.email
    and role='student' and accepted_at is null and revoked_at is null and expires_at>now()) then
    raise exception 'A link is already active. Copy or cancel it under Invitations.';
  end if;
  return new;
end $$;
create or replace trigger guard_student_invite before insert on public.invitations
for each row execute function public.guard_student_invite();

create or replace function public.cancel_student_invitation(invitation uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  -- All signup paths already require expires_at > now(), including Google and recovery.
  update public.invitations set revoked_at=now(), expires_at=now()
  where id=invitation and invited_by=auth.uid() and role='student'
    and accepted_at is null and expires_at>now() and revoked_at is null
    and exists(select from public.profiles where id=auth.uid() and role='teacher');
  return found;
end $$;
revoke all on function public.cancel_student_invitation(uuid) from public, anon;
grant execute on function public.cancel_student_invitation(uuid) to authenticated;
-- Teachers can issue and list links. Redemption and cancellation use checked functions.
revoke update,delete on public.invitations from authenticated,anon;
notify pgrst,'reload schema';
commit;
