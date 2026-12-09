# StudyHub — Supabase Setup & Deployment Guide

## Live verification status — December 8, 2026

Production uses Supabase project `xobngxwmlmkmicpkloxd`. Vercel Production
now has the public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` values.
The build also supports the integration's public `SUPABASE_*` variables via
an explicit allowlist; privileged keys fail validation and are never exposed.

Migrations `20261207000001`, `20261207000003`, `20261207000004`,
`20261208000001`, and `20261208000002` are applied and recorded in remote
migration history. Earlier schema was installed outside CLI history: do not
blindly push all historical migrations or the optional demo seed.

### Verified fresh registration and marking flow

Run `npx.cmd --yes supabase db query --remote --file supabase/tests/teacher_student_flow.sql --yes`.
The test passed after applying migration 20261208000002. It uses authenticated
and anonymous database roles with RLS, not privileged reads for the workflow:

- The existing teacher issues an invitation; an anonymous student can verify
  that token but cannot enumerate all invitations.
- The signup trigger links both temporary student profiles to the issuing
  teacher. Invalid invitations are rejected and redeemed tokens cannot be reused.
- The linked teacher sees both students. Students cannot see each other's
  profiles, submissions, marks or result notifications.
- Paper and online test submissions create teacher notifications.
- Grading a paper at 42/50 saves an 84% result and a private student alert.
  Marks above the test total are rejected.
- Atomic online grading updates answers, attempt, official result and alert
  together. Changing marks refreshes the notification; read state persists.
- Every fixture is rolled back. No real student account is deleted or modified.

The frontend build and three public configuration tests pass. The roster,
submissions and results subscribe to database updates with a polling fallback.
These are database integration checks, not a claim that Henza and Yasir have
already completed their fresh signups or signed in on their own devices.

### Register the two students again

The teacher uses **Student Access → Add / Invite Student**, enters each
student's full email, and shares the generated link. Each student completes
registration using their matching email and a personal password. The database
sets `teacher_id` from the invitation automatically; no manual SQL is needed.
If Supabase email confirmation is enabled, confirm the email before login.
The student then signs in through Student Portal and completes MFA.

Historical authentication accepted browser-local registrations without creating
Supabase Auth users. The user chose fresh registration instead of reconstructing
those identities. Local registration metadata is no longer cleared on startup;
it is never accepted as authentication. Other legacy local-only features and
the AI Edge Function deployment are outside this flow verification.

This guide walks you through provisioning, configuring, and verifying the production-grade Supabase backend for **StudyHub**.

---

## Prerequisites
- A free or paid account at [Supabase.com](https://supabase.com).
- Node.js 18+ and npm installed on your development machine.
- Web browser with access to the Supabase Dashboard.

---

## Step 1: Create a Free Supabase Project

1. Log in to [Supabase Dashboard](https://app.supabase.com).
2. Click **New Project**.
3. Choose your organization and fill in project details:
   - **Name**: `StudyHub-LMS` (or your preferred name)
   - **Database Password**: Generate and securely store a strong database password.
   - **Region**: Select the region closest to your users.
   - **Pricing Plan**: Free tier is completely sufficient.
4. Click **Create new project** and wait 1–2 minutes while Supabase provisions the PostgreSQL cluster, Auth service, and Storage engine.

---

## Step 2: Configure Environment Variables

1. In your Supabase project dashboard, navigate to **Project Settings** (gear icon in sidebar) -> **API**.
2. Locate the following two frontend-safe values:
   - **Project URL**: (e.g., `https://abcdefghijklm.supabase.co`)
   - **Project API Keys** -> `anon` / `public`: (a long JWT string)
   > The anon/publishable key is public by design and relies on strict RLS. Never put the `service_role` key or an AI provider key in a `VITE_*` variable.

3. In the root directory of the StudyHub project, create a `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```
4. Update `.env` with your actual project keys:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...your-anon-key-here
   ```
5. Restart the development server so Vite loads the new environment variables:
   ```bash
   npm.cmd run dev
   ```

---

## Step 3: Run Database Migrations

StudyHub includes version-controlled SQL migrations located in `supabase/migrations/`.

1. In your Supabase Dashboard, click on **SQL Editor** in the left sidebar.
2. Click **New query**.
3. Run the migrations **in numerical order**:

If SQL Editor reports `relation "public.profiles" does not exist`, first run migration 1 against this same Supabase project. It creates the core `profiles` table used by the later migrations.

### Migration 1: Core Schema & Enums
- Copy the entire contents of [`supabase/migrations/20261112000001_initial_schema.sql`](file:///c:/Users/Bilal%20Ahmad/Desktop/Study%20Hub/supabase/migrations/20261112000001_initial_schema.sql).
- Paste into SQL Editor and click **Run**.
- *Creates tables*: `profiles`, `invitations`, `subjects`, `syllabus_units`, `syllabus_topics`, `study_schedules`, `assignments`, `submissions`, `tests`, `results`.

### Migration 2: Security & Row Level Security (RLS)
- Copy the entire contents of [`supabase/migrations/20261112000002_rls_and_security.sql`](file:///c:/Users/Bilal%20Ahmad/Desktop/Study%20Hub/supabase/migrations/20261112000002_rls_and_security.sql).
- Paste into SQL Editor and click **Run**.
- *Configures*: `get_auth_role()`, `is_teacher()`, `protect_role_escalation` trigger, `handle_new_user` auth trigger, and RLS policies on all tables.

### Migration 3: Storage Buckets & Policies
- Copy the entire contents of [`supabase/migrations/20261112000003_storage_buckets.sql`](file:///c:/Users/Bilal%20Ahmad/Desktop/Study%20Hub/supabase/migrations/20261112000003_storage_buckets.sql).
- Paste into SQL Editor and click **Run**.
- *Configures*: Private buckets `student-submissions` and `syllabus-materials` with strict storage RLS policies.

### Migration 4: Demo Curriculum Seed Data (Optional)
- Copy the entire contents of [`supabase/migrations/20261112000004_seed_data.sql`](file:///c:/Users/Bilal%20Ahmad/Desktop/Study%20Hub/supabase/migrations/20261112000004_seed_data.sql).
- Paste into SQL Editor and click **Run**.
- This is demonstration data, not your real students or Study Hub curriculum. Skip it in production.

### Required application migrations: 5–12

Run these files in order after the core schema and RLS migrations. Paste one file at a time into SQL Editor and click **Run**. For a production database with real student accounts, **skip the demo seed migration above**.

5. [`20261112000005_phase3_academic_management.sql`](supabase/migrations/20261112000005_phase3_academic_management.sql) — academic management tables and fields.
6. [`20261112000006_phase4_planner_assignments.sql`](supabase/migrations/20261112000006_phase4_planner_assignments.sql) — planner and assignment schema.
7. [`20261112000007_phase5_test_center_marking.sql`](supabase/migrations/20261112000007_phase5_test_center_marking.sql) — online tests, attempts, answers, and marking columns.
8. [`20261113000008_teacher_two_factor.sql`](supabase/migrations/20261113000008_teacher_two_factor.sql) — teacher MFA data and policies.
9. [`20261207000001_teacher_student_relationship.sql`](supabase/migrations/20261207000001_teacher_student_relationship.sql) — links students to the inviting teacher and scopes reads by that link.
10. [`20261207000002_backfill_first_teacher_profile.sql`](supabase/migrations/20261207000002_backfill_first_teacher_profile.sql) — repairs a missing first teacher profile only when there is exactly one Auth user and no profile rows.
11. [`20261207000003_test_paper_submissions.sql`](supabase/migrations/20261207000003_test_paper_submissions.sql) — private handwritten test uploads, teacher marking, and published student results.
12. [`20261207000004_persistent_dashboard_notifications.sql`](supabase/migrations/20261207000004_persistent_dashboard_notifications.sql) — saved, per-user alerts for invites, test submissions, and graded results.

If migrations 1–8 are already applied, run only migrations 9–12. These files add tables, policies, triggers, and relationship columns; they do not delete student profile rows. Do not run the optional seed migration against real student data.

---

## Step 4: Create the Initial Teacher Account

The teacher serves as the administrator of the LMS.

### Method A: Through StudyHub Web UI (Recommended)
1. Open StudyHub at `http://localhost:5173/login`.
2. Select the **Teacher Portal** tab.
3. Enter the teacher's real Supabase Auth email and private password. The app no longer accepts sample credentials.
4. If this is a fresh setup with email verification enabled, check your email inbox to confirm your account.
5. The auth trigger creates the teacher profile in `public.profiles`; confirm its actual role before inviting students.

### Method B: Through Supabase Dashboard
1. Go to **Authentication** -> **Users** -> **Add user** -> **Create user**.
2. Enter the teacher's real account details. Avoid sample identities and verify the profile row created by the auth trigger.

---

## Step 5: Invite the First Student

StudyHub enforces an invitation-only onboarding flow for students.

1. Log in as the **Teacher**.
2. Navigate to the **Students** page from the sidebar (`/students`).
3. Click the **Invite Student** button.
4. Fill out the student's details:
   - Full Name: `Ryan Patel`
   - Email: `ryan.patel@student.studyhub.edu`
   - Academic Class: `Grade 12`
   - Course: `Advanced STEM Honors`
   - Board: `Cambridge International (CIE / A-Levels)`
   - Academic Session: `2026–2027`
5. Click **Create Invitation**.
6. Copy the secure invitation link shown in the modal and share it with the student:
   ```
   http://localhost:5173/accept-invite?token=inv_sec_...
   ```
7. The student opens the link, creates their account, confirms it through Supabase Auth if email confirmation is enabled, and then accesses their own student dashboard.

---

## Step 6: Configure Private Storage Verification

1. In the Supabase Dashboard, click on **Storage** in the left sidebar.
2. Verify that two buckets are listed:
   - `student-submissions` (Private, 25MB limit)
   - `syllabus-materials` (Private, 50MB limit)
3. Ensure **Public bucket** is toggled **OFF** for both.
4. All file downloads in StudyHub use 60-minute signed temporary URLs (`storageService.createSignedDownloadUrl`), guaranteeing academic privacy.

---

## Step 7: Configure Authentication & Security Settings

In Supabase Dashboard under **Authentication** -> **URL Configuration**:
- **Site URL**: `http://localhost:5173` (or your production domain when deployed)
- **Redirect URLs**: Add `http://localhost:5173/**` and `http://localhost:5173/reset-password`

Under **Authentication** -> **Email Templates**:
- Customize the Confirmation, Invite, and Reset Password email templates with the StudyHub branding colors (`#14B866` and `#142D27`).

### Protected Gemini assistant (optional)

The browser calls the `study-hub-ai` Supabase Edge Function. Store the Gemini key in Supabase Function Secrets, never in a `VITE_*` variable or browser storage:

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase secrets set GEMINI_API_KEY=YOUR_GEMINI_KEY
npx supabase functions deploy study-hub-ai
```

Remove any existing `VITE_GEMINI_API_KEY` from Vercel and rotate that key, since earlier builds could have embedded it in browser JavaScript. The Supabase URL and anon key remain browser-visible by design; RLS controls data access.

---

## Step 8: Verification Checklist

| Test Item | Expected Result | Verified |
|---|---|---|
| Teacher Login | Real Supabase Auth account with teacher role and Supabase MFA | Not verified in this workspace |
| Student Login | Redeemed invite, confirmed email, and Supabase MFA | Not verified in this workspace |
| Student roster | Reads linked student profiles from Supabase | Requires teacher sign-in and migration 9; roster contents not verified here |
| Test submissions | Reads linked `test_attempts` and handwritten test papers; grading writes `results` | Requires migrations 9–11; end-to-end submit/grade not verified here |
| Dashboard notifications | Stored per account, marked read in Supabase, and sent by database triggers | Requires migration 12; end-to-end notification not verified here |
| AI key protection | Server-only Edge Function secret | Code ready; function secret/deploy requires Supabase CLI setup |

---

## Troubleshooting

- **"Invalid API key" error**: Verify that `VITE_SUPABASE_ANON_KEY` in `.env` contains the full public JWT and no surrounding quotes or whitespace.
- **"Network error / Failed to fetch"**: Check that `VITE_SUPABASE_URL` begins with `https://` and does not include trailing slashes.
- **Vite not reloading `.env`**: Stop the dev server (`Ctrl+C`), and re-run `npm.cmd run dev`.
- **Operating in Demo Mode**: The app does not fabricate teacher/student sessions, credentials, roster entries, tests, or results when Supabase is unavailable.


## Durable workspace and assistant (8 December 2026)

Migration `20261208000003_durable_workspace.sql` is applied to `xobngxwmlmkmicpkloxd` and recorded in migration history. It adds account-scoped tasks, reading progress, attendance, private chat/settings, media metadata and activity records. Writes use validated RPCs; linked teachers can review student work. Task changes generate private notifications atomically. The private `workspace-media` bucket allows actual uploads and authorized signed downloads. Realtime subscriptions and a 15-second refresh keep screens updated.

The teacher sidebar now has **Study Tasks** at `/tasks`. Book uploads no longer invent page counts or generate dummy examinations. Choose a real page count for reading targets; create actual assessments in Tests. Attendance uses the server's Asia/Karachi date and never invents absent days or historical scores.

`study-hub-ai` and `study-hub-sheets` are deployed. Both validate the bearer token with `auth.getUser`; gateway JWT verification is disabled only because validation is performed in each function. Provider keys live in Supabase secrets, never frontend configuration. Requests are limited per authenticated account. Conversations are private to their owner.

**External requirements:** the configured Gemini project returns HTTP 403 requiring billing/API access. The assistant therefore labels responses as limited live-dashboard mode; cloud connection testing correctly reports failure. Enable the project's Gemini access in Google AI Studio to restore academic AI explanations. Sheets export requires a user-supplied Apps Script `/macros/s/.../exec` endpoint that accepts `{rows:[...]}`, deduplicates stable row IDs, and returns `{success:true}` after saving. A sheet URL alone is not a connection. CSV export works without that endpoint; automatic background Sheets sync is not enabled.

**Teacher login:** the existing teacher Auth account was confirmed but had no password set. Its account and relationships were preserved. Use `/forgot-password`, then the emailed recovery link to `/reset-password` to choose a password. The live Auth site URL and recovery/login allowlist now include the current production domain (the previous configuration redirected to an older deployment root). The reset page now preserves the recovery session; dashboard routing no longer requires legacy browser identity flags. Login requires the server-verified MFA session, with enrollment offered when no authenticator exists. No password is stored in app browser settings.

Validation performed: TypeScript/build; transactional `supabase/tests/durable_workspace.sql` and existing `teacher_student_flow.sql`; authenticated deployed-function calls; actual private upload/signed download; disposable-account password login, recovery and password update. Fixtures were removed or rolled back. Browser end-to-end login with the real teacher's chosen password remains a user step. Provider success and a real external Google Sheet delivery cannot be claimed until the external requirements are configured.

To rerun deliberate live API checks: `node scripts/verify-dynamic-flows.mjs --live` (requires linked Supabase CLI and management access; reads keys in memory and never prints them). SQL tests run with `npx.cmd --yes supabase db query --remote --file supabase/tests/durable_workspace.sql --yes`.


## Legacy syllabus and roster recovery

Migration `20261208000004_legacy_recovery.sql` provides teacher-scoped recovery snapshots and idempotent syllabus mappings. The existing teacher's former curriculum was restored from `src/data/sampleData.ts`: **7 subjects, 20 units, 63 topics**. Original database rows were compared before/after and remained identical (subjects 4→11; units 2→22; topics 6→69; profiles 1→1). Source completion percentages and sample marks were not converted into official progress/results. One source subject has no saved chapters; none were invented.

Student Access displays preserved roster entries separately from real registered profiles. Source-code identity details are explicitly labelled; a name supplied in the recovery request is not misrepresented as a recovered browser registration. No Auth account/password was manufactured. The page imports the original `studyhub_registered_students_list` from the current browser origin using an allowlist of student fields, stores a private snapshot, and leaves the local key untouched. It cannot read another Chrome profile or domain's storage. Unknown emails remain blank. On invite signup, exact email + invitation's teacher links the pending entry and assigns recovered subjects. Existing students receive assignments without overwriting progress.

`node --test scripts/parse-saved-students.test.ts` checks the importer. `supabase/tests/legacy_recovery.sql` checks idempotence, private snapshots/roster, and real signup-to-curriculum linkage in a rolled-back transaction. To generate a repeatable syllabus recovery script: `node scripts/build-legacy-syllabus-recovery.mjs --teacher <teacher UUID> --out scratch/recover.sql`. Review it and execute with the linked CLI. Re-running does not overwrite existing chapters/topics or duplicate mappings.

## Historical books and timetable recovery (2026-12-09)

`src/data/recoveredCurriculum.json` preserves eight existing PDF documents and the 90-test curriculum from commit `de2f3a9`. Actual PDF page counts were checked with pypdf. Original dates (2026-11-20 through 2027-03-04), coverage and instructions are preserved. No attendance, marks, attempts, completed progress, or verified identities are manufactured. The old personal assignment label is not an Auth identity; the recovered curriculum is shared with the teacher's linked cohort.

Generate the additive recovery SQL with `node scripts/build-curriculum-recovery.mjs scratch/recovery/books-timetable.sql`. It requires exactly one teacher and the prior syllabus mappings, snapshots its source, uses stable UUIDs, skips existing IDs, and asserts pre-existing books/tests are unchanged. It does not delete or overwrite records. Production recovery added eight books and 90 tests; the original two tests remain.

Known bundled PDF paths are served directly. Uploaded documents continue to use signed storage URLs. Library preview opens the selected real PDF rather than inferring another textbook from the subject. Restored test UUIDs map back to their original sliced PDFs.

Verification: PDF readability for eight books and 90 slices; TypeScript/Vite build; live rollback SQL checks for invite signup, subject assignment, library/timetable visibility, submissions, notifications and private marks. The original Chrome profile's Student Access page reported no saved student list on this origin. Henza/Yasir remain pending roster records, not connected login accounts; exact identity/account enrollment is still required. Private reading progress and custom browser-only edits have not been recovered.

## Recovery email and reading logs (2026-12-09)

Forgot-password requests normalize email input, handle network/provider errors, and no longer claim confirmed delivery. Successful Auth `/recover` responses do not prove inbox delivery or account existence. Live checks found the two student enrollments still pending and custom SMTP disabled. An authenticated email provider with a verified sender is required before external student email delivery can be confirmed; no SMTP credentials were available in local configuration or Supabase function secrets.

Library page logs now save individual reading events to the authenticated user's `workspace_records` targets. Totals are loaded from database events, with week/month boundaries in Asia/Karachi; linked teachers have read access through the existing RLS policy. Legacy library logs only changed React state and were never persisted, so closed-tab memory is not claimed recovered. The historical 90-test timetable remains restored, while browser-specific edits on the old domain still require its logged-in session.

A saved local preview roster supplied the second student's email; the preserved roster and a teacher-linked invitation were updated without creating a password or claiming an accepted signup. Contact addresses and invitation tokens are not committed here. The live rollback recovery test also verifies student reading-log persistence and linked-teacher visibility.
