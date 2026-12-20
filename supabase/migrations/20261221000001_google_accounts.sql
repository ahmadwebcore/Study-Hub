begin;
-- Blank email means a private code. Existing email-restricted invitations stay restricted.
alter table public.invitations alter column email drop not null;
create schema if not exists studyhub_private;
revoke all on schema studyhub_private from public,anon,authenticated;
create table if not exists studyhub_private.google_bindings(
  account uuid primary key references auth.users(id) on delete cascade,
  subject text not null unique, address text not null unique
);
create table if not exists studyhub_private.used_google_nonces(
  nonce text primary key, used_at timestamptz not null default now()
);

-- Resolve only from trusted Auth rows, never from editable profile fields.
create or replace function public.google_login_target(subject_id text,address text,proof_nonce text)
returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  if subject_id is null or address is null or length(proof_nonce)<32 then raise exception 'Invalid proof'; end if;
  delete from studyhub_private.used_google_nonces where used_at < now()-interval '15 minutes';
  insert into studyhub_private.used_google_nonces(nonce) values(proof_nonce);
  select u.id into target from auth.users u
    where lower(u.email)=address and u.email_confirmed_at is not null and u.deleted_at is null
    for update;
  if target is null then return null; end if;
  if not exists(select from public.profiles p where p.id=target and p.status='active' and p.removed_at is null)
    then raise exception 'Account unavailable'; end if;
  insert into studyhub_private.google_bindings values(target,subject_id,address)
    on conflict(account) do nothing;
  if not exists(select from studyhub_private.google_bindings g where g.account=target
    and g.subject=subject_id and g.address=google_login_target.address) then raise exception 'Wrong identity'; end if;
  return target;
end $$;
revoke all on function public.google_login_target(text,text,text) from public,anon,authenticated;
grant execute on function public.google_login_target(text,text,text) to service_role;

-- A verified switch must match the old subject and new email in a single admin update.
create or replace function studyhub_private.sync_google_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare metadata jsonb;
begin
  select raw_app_meta_data into metadata from auth.users where id=new.id;
  if lower(new.email) is not distinct from lower(old.email) then return new; end if;
  if exists(select from studyhub_private.google_bindings where account=new.id) then
    if metadata->>'studyhub_google_sub' is null or
       metadata->>'studyhub_google_sub' = metadata->>'studyhub_previous_sub'
      then raise exception 'Verify both Google accounts in Settings'; end if;
    update studyhub_private.google_bindings set subject=metadata->>'studyhub_google_sub',address=lower(new.email)
      where account=new.id and subject=metadata->>'studyhub_previous_sub' and address=lower(old.email);
    if not found then raise exception 'Google verification changed'; end if;
    update public.profiles set email=lower(new.email) where id=new.id;
  end if;
  return new;
end $$;
drop trigger if exists sync_google_change on auth.users;
create constraint trigger sync_google_change after update of email on auth.users
  deferrable initially deferred for each row execute function studyhub_private.sync_google_change();
notify pgrst,'reload schema';
create or replace function public.notify_teacher_of_invitation()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.invited_by is not null then
    insert into public.notifications (
      recipient_id, actor_id, title, message, category, action_url, action_label,
      badge, entity_type, entity_id
    ) values (
      new.invited_by, new.invited_by, 'Student invitation created',
      case when new.email is null then 'A single-use Google signup code is ready to share.' else 'An invitation for ' || new.email || ' is ready to share.' end,
      'system', '/students', 'View students', 'Invitation', 'invitation', new.id
    )
    on conflict (recipient_id, entity_type, entity_id) do update
      set title = excluded.title, message = excluded.message,
          read_at = null, created_at = now();
  end if;
  return new;
end;
$$;
commit;
