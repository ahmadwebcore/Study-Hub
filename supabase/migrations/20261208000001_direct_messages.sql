-- Private conversations between linked teacher and student accounts.
create table if not exists public.direct_messages (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references public.profiles(id),
 recipient_id uuid not null references public.profiles(id),
 body text not null check (char_length(btrim(body)) between 1 and 5000),
 created_at timestamptz not null default now(),
 read_at timestamptz,
 check (sender_id <> recipient_id)
);
create index if not exists direct_messages_recipient_time on public.direct_messages(recipient_id, created_at desc);
alter table public.direct_messages enable row level security;
create or replace function public.linked_chat_contacts()
returns table(id uuid, full_name text, role text)
language sql stable security definer set search_path = public, pg_temp as $$
 select p.id, p.full_name, p.role::text from public.profiles p
 join public.profiles me on me.id = auth.uid()
 where (me.role = 'teacher' and p.role = 'student' and p.teacher_id = me.id)
 or (me.role = 'student' and p.role = 'teacher' and me.teacher_id = p.id);
$$;
revoke all on function public.linked_chat_contacts() from public, anon;
grant execute on function public.linked_chat_contacts() to authenticated;
drop policy if exists "Read own conversations" on public.direct_messages;
create policy "Read own conversations" on public.direct_messages for select to authenticated
using (auth.uid() in (sender_id, recipient_id));
drop policy if exists "Send to linked contacts" on public.direct_messages;
create policy "Send to linked contacts" on public.direct_messages for insert to authenticated
with check (sender_id = auth.uid() and recipient_id in (select id from public.linked_chat_contacts()));
drop policy if exists "Recipient marks read" on public.direct_messages;
create policy "Recipient marks read" on public.direct_messages for update to authenticated
using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
revoke all on public.direct_messages from anon, authenticated;
grant select on public.direct_messages to authenticated;
grant insert(sender_id, recipient_id, body), update(read_at) on public.direct_messages to authenticated;
create or replace function public.notify_direct_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
 insert into public.notifications(recipient_id, actor_id, title, message, category, action_url, action_label, entity_type, entity_id)
 values (new.recipient_id, new.sender_id, 'New message', 'You have a new message from a connected account.', 'chat', '/chat', 'Open messages', 'direct_message', new.id);
 return new;
end; $$;
drop trigger if exists notify_direct_message on public.direct_messages;
create trigger notify_direct_message after insert on public.direct_messages for each row execute function public.notify_direct_message();
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='direct_messages') then
 alter publication supabase_realtime add table public.direct_messages;
 end if;
end; $$;
