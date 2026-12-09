// Additive recovery from the checked-in historical curriculum. Never resets results.
import { readFileSync, writeFileSync } from 'node:fs';
const curriculum = JSON.parse(readFileSync('src/data/recoveredCurriculum.json', 'utf8'));
const output = process.argv[2];
if (!output) throw new Error('Supply an output SQL path; review before applying.');
const literal = value => "'" + JSON.stringify(value).replaceAll("'", "''") + "'::jsonb";
writeFileSync(output, `begin;
create temporary table original_books on commit drop as select * from public.books;
create temporary table original_tests on commit drop as select * from public.tests;
do $$
declare teacher uuid; payload jsonb := ${literal(curriculum)}; entry jsonb; subject uuid;
begin
 select id into strict teacher from public.profiles where role='teacher';
 perform pg_advisory_xact_lock(hashtext('legacy-curriculum-recovery'));
 insert into public.legacy_recovery_snapshots(teacher_id,source,payload,fingerprint)
 values(teacher,'legacy_books_and_timetable',payload,md5(payload::text)) on conflict do nothing;
 for entry in select value from jsonb_array_elements(payload->'books') loop
  select target_id into strict subject from public.legacy_syllabus_map where teacher_id=teacher and kind='subject' and source_id=entry->>'subjectId';
  insert into public.books(id,title,description,subject_id,category,file_name,file_url,file_size,file_type,uploaded_by)
  values((entry->>'id')::uuid,entry->>'title',entry->>'description',subject,entry->>'category',entry->>'fileName',entry->>'fileUrl',round((entry->>'bytes')::numeric/1048576,1)||' MB','pdf',teacher)
  on conflict(id) do nothing;
 end loop;
 for entry in select value from jsonb_array_elements(payload->'tests') loop
  select target_id into strict subject from public.legacy_syllabus_map where teacher_id=teacher and kind='subject' and source_id=entry->>'subjectId';
  insert into public.tests(id,subject_id,title,date,time,duration_minutes,total_marks,passing_marks,type,syllabus_coverage,instructions,status,created_by)
  values((entry->>'id')::uuid,subject,entry->>'title',(entry->>'date')::date,entry->>'time',(entry->>'durationMinutes')::int,(entry->>'totalMarks')::int,(entry->>'passingMarks')::int,(entry->>'type')::public.test_type,entry->>'syllabusCoverage',entry->>'instructions','scheduled',teacher)
  on conflict(id) do nothing;
 end loop;
 if exists(select * from original_books except select * from public.books) or exists(select * from original_tests except select * from public.tests) then raise exception 'Existing records changed'; end if;
 if (select count(*) from public.books where id in(select (value->>'id')::uuid from jsonb_array_elements(payload->'books')))<>jsonb_array_length(payload->'books') then raise exception 'Incomplete book recovery';end if;
 if (select count(*) from public.tests where id in(select (value->>'id')::uuid from jsonb_array_elements(payload->'tests')))<>jsonb_array_length(payload->'tests') then raise exception 'Incomplete timetable recovery';end if;
end $$;
commit;
select 'PASS: curriculum recovered; pre-existing books and tests unchanged' as verification;
`);
