-- Keep authorization in the existing SELECT policies. Never stream answer keys.
begin;
-- Restrict the legacy authenticated-wide read policies before publishing changes.
create or replace function studyhub_private.academic_teacher()
returns uuid language sql stable security definer set search_path='' as $$
  select case when role='teacher' then id else teacher_id end
  from public.profiles where id=auth.uid() and status='active' and removed_at is null
$$;
revoke all on function studyhub_private.academic_teacher() from public,anon;
grant execute on function studyhub_private.academic_teacher() to authenticated;

create policy "Class subjects only" on public.subjects as restrictive for select to authenticated
using (teacher_id=(select studyhub_private.academic_teacher()));
create policy "Class chapters only" on public.syllabus_units as restrictive for select to authenticated
using (exists(select from public.subjects s where s.id=subject_id));
create policy "Class topics only" on public.syllabus_topics as restrictive for select to authenticated
using (exists(select from public.syllabus_units u where u.id=unit_id));
create policy "Assigned class tests only" on public.tests as restrictive for select to authenticated
using (created_by=(select studyhub_private.academic_teacher())
  and (created_by=auth.uid() or assigned_to is null or assigned_to=auth.uid()));
create policy "Assigned test questions only" on public.test_questions as restrictive for select to authenticated
using (exists(select from public.tests t where t.id=test_id));
create policy "Assigned options only" on public.test_options as restrictive for select to authenticated
using (exists(select from public.test_questions q where q.id=question_id));
create policy "Class subject memberships only" on public.student_subjects as restrictive for select to authenticated
using (exists(select from public.profiles p where p.id=student_id and p.teacher_id=(select studyhub_private.academic_teacher())));
create policy "Class progress only" on public.topic_progress as restrictive for select to authenticated
using (exists(select from public.profiles p where p.id=student_id and p.teacher_id=(select studyhub_private.academic_teacher())));

do $$
declare item text;
begin
  foreach item in array array['invitations','subjects','syllabus_units','syllabus_topics','topic_progress','student_subjects','tests']
  loop
    if not exists (select from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=item and c.relrowsecurity and c.relreplident='d')
      then raise exception 'Expected RLS and default replica identity on %',item; end if;
    if not exists (select from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename=item) then
      execute format('alter publication supabase_realtime add table public.%I',item);
    end if;
  end loop;
end $$;
commit;
