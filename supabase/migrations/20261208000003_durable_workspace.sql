create table public.workspace_records (
  id text not null, kind text not null check(kind in('task','target','media','attendance','chat','ai_config','integration_config','activity')),
  owner_id uuid not null references public.profiles(id), student_id uuid references public.profiles(id),
  data jsonb not null check(jsonb_typeof(data)='object'), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), primary key(kind,id)
);
create index workspace_records_owner_idx on public.workspace_records(owner_id);
create index workspace_records_student_idx on public.workspace_records(student_id);
alter table public.workspace_records enable row level security;
create policy "Scoped workspace reads" on public.workspace_records for select to authenticated using(
  owner_id=auth.uid() or student_id=auth.uid()
  or (kind in('task','target','media','attendance','activity') and exists(select 1 from public.profiles p where p.id=workspace_records.student_id and p.teacher_id=auth.uid() and public.is_teacher()))
  or (kind='media' and exists(select 1 from public.profiles p where p.id=auth.uid() and p.teacher_id=workspace_records.owner_id))
);
revoke all on public.workspace_records from anon,authenticated;
grant select on public.workspace_records to authenticated;
create or replace function public.save_workspace_record(p_id text,p_kind text,p_data jsonb,p_student uuid default null)
returns public.workspace_records language plpgsql security definer set search_path=public,pg_temp as $$
declare actor public.profiles%rowtype; previous public.workspace_records%rowtype; saved public.workspace_records%rowtype; target uuid; record_id text:=p_id;
begin
  select * into actor from public.profiles where id=auth.uid();
  if not found then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>500000 then raise exception 'Invalid record'; end if;
  if p_id is null or length(p_id)>200 or length(p_id)=0 then raise exception 'Invalid ID'; end if;
  if p_kind='activity' then raise exception 'Activity is generated from saved actions'; end if;
  target:=case when p_kind in('chat','ai_config','integration_config') then null when actor.role='student' then actor.id else p_student end;
  if actor.role='teacher' and target is not null and not exists(select 1 from public.profiles where id=target and teacher_id=actor.id and role='student') then raise exception 'Student is not linked to this teacher'; end if;
  if p_kind in('chat','ai_config','integration_config','target') and p_id not like actor.id::text||':%' then record_id:=actor.id::text||':'||p_id; end if;
  if p_kind='attendance' then
    if actor.role<>'student' then raise exception 'Students check in with their own account'; end if;
    record_id:=actor.id::text||':'||(now() at time zone 'Asia/Karachi')::date::text;
    p_data:=jsonb_build_object('studentId',actor.id,'studentName',actor.full_name,'date',(now() at time zone 'Asia/Karachi')::date,'status','present','syncedToGoogleSheet',false,'timeMarked',now());
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_kind||':'||record_id,0));
  select * into previous from public.workspace_records where kind=p_kind and id=record_id for update;
  if found then
    if not(previous.owner_id=actor.id or (p_kind='task' and previous.student_id=actor.id) or (p_kind='task' and actor.role='teacher' and exists(select 1 from public.profiles where id=previous.student_id and teacher_id=actor.id))) then raise exception 'Record access denied'; end if;
    if p_kind='task' and actor.role='student' then
      if p_data->>'status'<>'submitted_for_approval' or previous.data->>'status' not in('pending','overdue','revision_requested') then raise exception 'Only the teacher can approve work'; end if;
      p_data:=previous.data||jsonb_build_object('status','submitted_for_approval','studentSubmission',p_data->'studentSubmission');
    end if;
    if p_kind='attendance' then return previous; end if;
    target:=previous.student_id;
  elsif p_kind='task' and actor.role='student' and coalesce(p_data->>'status','pending')<>'pending' then raise exception 'New student tasks must be pending';
  end if;
  if p_kind='task' then
    if target is null then raise exception 'Choose a linked student for the task'; end if;
    if previous.id is null and p_data->>'status' is distinct from 'pending' then raise exception 'New tasks must be pending'; end if;
    if actor.role='teacher' and previous.id is not null and (previous.data->>'status'<>'submitted_for_approval' or p_data->>'status' not in('approved','revision_requested')) then raise exception 'Review a submitted task'; end if;
    if actor.role='student' and previous.id is not null then p_data:=jsonb_set(p_data,'{studentSubmission,submittedAt}',to_jsonb(now())); end if;
    if actor.role='teacher' and previous.id is not null then p_data:=p_data||jsonb_build_object('approval',jsonb_build_object('approvedBy',actor.full_name,'approvedAt',now(),'feedback',p_data#>>'{approval,feedback}')); end if;
    if not exists(select 1 from public.subjects where id::text=p_data->>'subjectId' and teacher_id=case when actor.role='teacher' then actor.id else actor.teacher_id end) then raise exception 'Choose a subject belonging to the linked teacher'; end if;
    p_data:=p_data||jsonb_build_object('studentId',target,'studentName',(select full_name from public.profiles where id=target));
  end if;
  insert into public.workspace_records(id,kind,owner_id,student_id,data) values(record_id,p_kind,actor.id,target,p_data||jsonb_build_object('id',p_id))
  on conflict(kind,id) do update set data=excluded.data,updated_at=now() returning * into saved;
  if p_kind='task' and (previous.data->>'status' is distinct from saved.data->>'status' or previous.id is null) then
    insert into public.notifications(recipient_id,actor_id,title,message,category,action_url,entity_type,entity_id)
    values(case when actor.role='student' then (select teacher_id from public.profiles where id=actor.id) else target end,
      actor.id,case when actor.role='student' then 'Task submitted for review' else 'Study task updated' end,
      coalesce(saved.data->>'title','Study task')||': '||coalesce(saved.data->>'status','pending'),'assignment','/tasks','workspace_task',gen_random_uuid());
  end if;
  if p_kind in('task','attendance','target') then
    insert into public.workspace_records(id,kind,owner_id,student_id,data)
    values(gen_random_uuid()::text,'activity',actor.id,target,jsonb_build_object(
      'date',now(),'studentName',coalesce((select full_name from public.profiles where id=target),actor.full_name),
      'activityType',case when p_kind='attendance' then 'Daily Attendance (Present)' else 'General Activity' end,
      'subject',coalesce(p_data->>'subjectName',''),'score',coalesce(p_data->>'status','Recorded'),
      'resultStatus',case when p_kind='attendance' then 'PRESENT' else 'COMPLETED' end,
      'remarks',coalesce(p_data->>'title',p_data->>'bookTitle',p_kind)||' saved','syncStatus','pending','syncedAt',''));
  end if;
  return saved;
end $$;
revoke all on function public.save_workspace_record(text,text,jsonb,uuid) from public;
grant execute on function public.save_workspace_record(text,text,jsonb,uuid) to authenticated;
create or replace function public.delete_workspace_record(p_kind text,p_id text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  delete from public.workspace_records where kind=p_kind and id=p_id and owner_id=auth.uid() and (kind<>'task' or public.is_teacher());
  if not found then raise exception 'Record not found or permission denied'; end if;
end $$;
revoke all on function public.delete_workspace_record(text,text) from public;
grant execute on function public.delete_workspace_record(text,text) to authenticated;
alter publication supabase_realtime add table public.workspace_records;
insert into storage.buckets(id,name,public,file_size_limit) values('workspace-media','workspace-media',false,52428800) on conflict(id) do nothing;
create policy "Upload own workspace files" on storage.objects for insert to authenticated with check(bucket_id='workspace-media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Read workspace files" on storage.objects for select to authenticated using(bucket_id='workspace-media' and (
  (storage.foldername(name))[1]=auth.uid()::text or exists(select 1 from public.workspace_records r where r.kind='media' and r.data->>'storagePath'=name)
));
create policy "Delete own workspace files" on storage.objects for delete to authenticated using(bucket_id='workspace-media' and (storage.foldername(name))[1]=auth.uid()::text);

create table public.assistant_request_limits(user_id uuid primary key references public.profiles(id),window_start timestamptz not null default now(),requests integer not null default 0);
alter table public.assistant_request_limits enable row level security;
revoke all on public.assistant_request_limits from anon,authenticated;
create function public.claim_assistant_request() returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare allowed boolean;
begin
 if auth.uid() is null then return false; end if;
 insert into public.assistant_request_limits(user_id,requests) values(auth.uid(),1)
 on conflict(user_id) do update set requests=case when assistant_request_limits.window_start<now()-interval '1 minute' then 1 else assistant_request_limits.requests+1 end,
 window_start=case when assistant_request_limits.window_start<now()-interval '1 minute' then now() else assistant_request_limits.window_start end
 returning requests<=20 into allowed;
 return allowed;
end $$;
revoke all on function public.claim_assistant_request() from public;
grant execute on function public.claim_assistant_request() to authenticated;
