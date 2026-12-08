-- Additive recovery only: no existing students, syllabus, or progress are deleted.
create table public.legacy_syllabus_map(
 teacher_id uuid not null references public.profiles(id), source_id text not null, kind text not null check(kind in('subject','unit','topic')), target_id uuid not null,
 primary key(teacher_id,kind,source_id)
);
alter table public.legacy_syllabus_map enable row level security;
create policy "Teacher recovery map" on public.legacy_syllabus_map for select to authenticated using(teacher_id=auth.uid());
create table public.recovered_students(
 id uuid primary key default gen_random_uuid(), teacher_id uuid not null references public.profiles(id), legacy_key text not null,
 name text not null, email text, source text not null, saved_details jsonb not null default '{}', student_id uuid references public.profiles(id),
 recovered_at timestamptz not null default now(), unique(teacher_id,legacy_key)
);
alter table public.recovered_students enable row level security;
create policy "Teacher reads recovered roster" on public.recovered_students for select to authenticated using(teacher_id=auth.uid() and public.is_teacher());
create table public.legacy_recovery_snapshots(
 id uuid primary key default gen_random_uuid(), teacher_id uuid not null references public.profiles(id), source text not null,payload jsonb not null,
 fingerprint text not null, recovered_at timestamptz not null default now(),unique(teacher_id,source,fingerprint)
);
alter table public.legacy_recovery_snapshots enable row level security;
create policy "Teacher recovery snapshots" on public.legacy_recovery_snapshots for select to authenticated using(teacher_id=auth.uid() and public.is_teacher());
revoke all on public.recovered_students,public.legacy_syllabus_map,public.legacy_recovery_snapshots from anon,authenticated;
grant select on public.recovered_students,public.legacy_syllabus_map,public.legacy_recovery_snapshots to authenticated;

create function public.recover_student_entries(p_entries jsonb,p_source text) returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare item jsonb; k text; e text; n text; linked uuid; existing uuid; count_rows integer:=0;
begin
 if not public.is_teacher() then raise exception 'Teacher access required';end if;
 if jsonb_typeof(p_entries)<>'array' or jsonb_array_length(p_entries)>200 or octet_length(p_entries::text)>1000000 then raise exception 'Invalid recovery data';end if;
 if p_source not in('browser_saved_list','legacy_source_code','teacher_requested_roster') then raise exception 'Unknown recovery source';end if;
 insert into public.legacy_recovery_snapshots(teacher_id,source,payload,fingerprint) values(auth.uid(),p_source,p_entries,md5(p_entries::text)) on conflict do nothing;
 for item in select value from jsonb_array_elements(p_entries) loop
  n:=trim(item->>'name');e:=nullif(lower(trim(item->>'email')),'');k:=coalesce(nullif(item->>'id',''),e,n);
  if n is null or length(n)<2 or length(n)>200 or k is null then raise exception 'Student name is required';end if;
  if e is not null and e !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Invalid saved email';end if;
  select id into linked from public.profiles where role='student' and teacher_id=auth.uid() and lower(email)=e;
  select id into existing from public.recovered_students where teacher_id=auth.uid() and (legacy_key=k or (e is not null and email=e) or (email is null and lower(name)=lower(n))) order by recovered_at limit 1;
  if existing is null then
   insert into public.recovered_students(teacher_id,legacy_key,name,email,source,saved_details,student_id) values(auth.uid(),k,n,e,p_source,item,linked);
  else
   -- Keep the first snapshot. Browser-saved details may enrich a source-code/name-only entry.
   update public.recovered_students set student_id=coalesce(student_id,linked),
    name=case when p_source='browser_saved_list' then n else name end,
    email=coalesce(email,e), saved_details=case when p_source='browser_saved_list' then item else saved_details end,
    source=case when p_source='browser_saved_list' then p_source else source end where id=existing;
  end if;
  count_rows:=count_rows+1;
 end loop;
 return count_rows;
end $$;
revoke all on function public.recover_student_entries(jsonb,text) from public;
grant execute on function public.recover_student_entries(jsonb,text) to authenticated;

create function public.restore_legacy_syllabus(p_data jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare s jsonb;u jsonb;t jsonb;sid uuid;uid uuid;tid uuid; sc integer:=0;uc integer:=0;tc integer:=0;
begin
 if not public.is_teacher() then raise exception 'Teacher access required';end if;
 if jsonb_typeof(p_data->'subjects')<>'array' or octet_length(p_data::text)>2000000 then raise exception 'Invalid syllabus';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':syllabus_recovery',0));
 insert into public.legacy_recovery_snapshots(teacher_id,source,payload,fingerprint) values(auth.uid(),'legacy_syllabus',p_data,md5(p_data::text)) on conflict do nothing;
 for s in select value from jsonb_array_elements(p_data->'subjects') loop
  select target_id into sid from public.legacy_syllabus_map where teacher_id=auth.uid() and kind='subject' and source_id=s->>'legacyId';
  if sid is null then
   select id into sid from public.subjects where code=s->>'code' and teacher_id=auth.uid();
   if sid is null then
    insert into public.subjects(name,code,teacher_id,accent_color,total_modules,category,schedule_days,next_class_time,course)
    values(s->>'name',s->>'code',auth.uid(),s->>'accentColor',greatest(1,jsonb_array_length(s->'units')),s->>'category',array(select jsonb_array_elements_text(s->'scheduleDays')),null,'1st Year FA-IT (BISE D.G. Khan)') returning id into sid;
   end if;
   insert into public.legacy_syllabus_map values(auth.uid(),s->>'legacyId','subject',sid);
  end if;sc:=sc+1;
  for u in select value from jsonb_array_elements(s->'units') loop
   select target_id into uid from public.legacy_syllabus_map where teacher_id=auth.uid() and kind='unit' and source_id=u->>'legacyId';
   if uid is null then
    select id into uid from public.syllabus_units where subject_id=sid and unit_number=(u->>'number')::int;
    if uid is null then insert into public.syllabus_units(subject_id,unit_number,title,description,sort_order) values(sid,(u->>'number')::int,u->>'title',u->>'description',(u->>'number')::int) returning id into uid;end if;
    insert into public.legacy_syllabus_map values(auth.uid(),u->>'legacyId','unit',uid);
   end if;uc:=uc+1;
   for t in select value from jsonb_array_elements(u->'topics') loop
    select target_id into tid from public.legacy_syllabus_map where teacher_id=auth.uid() and kind='topic' and source_id=t->>'legacyId';
    if tid is null then
     select id into tid from public.syllabus_topics where unit_id=uid and title=t->>'title' limit 1;
     if tid is null then insert into public.syllabus_topics(unit_id,title,estimated_hours,notes_content,completed) values(uid,t->>'title',greatest(0.1,(t->>'hours')::numeric),t->>'notes',false) returning id into tid;end if;
     insert into public.legacy_syllabus_map values(auth.uid(),t->>'legacyId','topic',tid);
    end if;tc:=tc+1;
   end loop;
  end loop;
 end loop;
 -- Assign recovered curriculum to existing linked students without changing their progress.
 insert into public.student_subjects(student_id,subject_id) select p.id,m.target_id from public.profiles p join public.legacy_syllabus_map m on m.teacher_id=p.teacher_id and m.kind='subject' where p.teacher_id=auth.uid() and p.role='student' on conflict(student_id,subject_id) do nothing;
 return jsonb_build_object('subjects',sc,'chapters',uc,'topics',tc);
end $$;
revoke all on function public.restore_legacy_syllabus(jsonb) from public;
grant execute on function public.restore_legacy_syllabus(jsonb) to authenticated;

create function public.connect_recovered_student() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.role='student' and new.teacher_id is not null then
  update public.recovered_students set student_id=new.id where teacher_id=new.teacher_id and lower(email)=lower(new.email) and student_id is null;
  insert into public.student_subjects(student_id,subject_id) select new.id,target_id from public.legacy_syllabus_map where teacher_id=new.teacher_id and kind='subject' on conflict(student_id,subject_id) do nothing;
 end if;return new;
end $$;
create trigger connect_recovered_student after insert or update of teacher_id on public.profiles for each row execute function public.connect_recovered_student();
alter publication supabase_realtime add table public.recovered_students;

create function public.invite_recovered_student(p_record uuid,p_email text) returns public.invitations language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.recovered_students%rowtype;i public.invitations%rowtype;e text:=lower(trim(p_email));
begin
 if not public.is_teacher() then raise exception 'Teacher access required';end if;
 select * into r from public.recovered_students where id=p_record and teacher_id=auth.uid() for update;
 if not found or r.student_id is not null then raise exception 'Pending roster entry not found';end if;
 if e is null or e !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Enter the actual registered email';end if;
 if exists(select 1 from public.profiles where lower(email)=e) then raise exception 'This email already has an account; review its teacher link before inviting';end if;
 select * into i from public.invitations where lower(email)=e and invited_by=auth.uid() and accepted_at is null and expires_at>now() order by created_at desc limit 1;
 if not found then
 insert into public.invitations(email,invited_by,academic_class,course,board,academic_session)
 values(e,auth.uid(),coalesce(r.saved_details->>'academicClass',''),coalesce(r.saved_details->>'course',''),coalesce(r.saved_details->>'board',''),coalesce(r.saved_details->>'academicSession','')) returning * into i;
 end if;
 update public.recovered_students set email=e where id=r.id;
 return i;
end $$;
revoke all on function public.invite_recovered_student(uuid,text) from public;
grant execute on function public.invite_recovered_student(uuid,text) to authenticated;
