import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CheckCircle,
  Plus,
  Check,
  Search,
  UserPlus,
  Upload,
  GraduationCap,
  ArrowRight,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ChangePasswordModal } from '../../components/auth/ChangePasswordModal';
import { useRole } from '../../hooks/useRole';
import { testService, extractDayAndCleanTitle, TeacherTestAttempt } from '../../services/testService';
import { taskService, DailyTask } from '../../services/taskService';
import { studentService } from '../../services/studentService';
import { subjectService } from '../../services/subjectService';
import { submissionService } from '../../services/submissionService';
import { FebruarySprintTracker } from '../../components/planner/FebruarySprintTracker';
import { BISEDGKhanBoardWidget } from '../../components/board/BISEDGKhanBoardWidget';
import { MonthlyAttendanceReport } from '../../components/attendance/MonthlyAttendanceReport';
import { DailyTestSeriesGrid } from '../../components/tests/DailyTestSeriesGrid';
import { Submission, Subject, TestItem, Student } from '../../types';

const testSchema = z.object({
  title: z.string().min(3, 'Test title must be at least 3 characters'),
  subjectId: z.string().min(1, 'Please select a subject'),
  date: z.string().min(1, 'Date is required'),
  durationMinutes: z.number().min(15, 'Minimum 15 minutes').max(180, 'Maximum 180 minutes'),
});

type TestFormData = z.infer<typeof testSchema>;

export const TeacherDashboard: React.FC = () => {
  const { user, canSwitchRole } = useRole();
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [tests, setTests] = useState<TestItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [recentAttempts, setRecentAttempts] = useState<TeacherTestAttempt[]>([]);
  const [recentPaperSubmissions, setRecentPaperSubmissions] = useState<Submission[]>([]);
  const [taskFilter, setTaskFilter] = useState<'all' | 'today' | 'awaiting' | 'approved'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isScheduleTestOpen, setIsScheduleTestOpen] = useState(false);
  const [isInviteStudentOpen, setIsInviteStudentOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [newStudentEmail, setNewStudentEmail] = useState('');
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [approvingTask, setApprovingTask] = useState<DailyTask | null>(null);
  const [approvalFeedback, setApprovalFeedback] = useState('Work verified and approved.');
  const [taskMarks, setTaskMarks] = useState<number>(27);
  const [taskMaxMarks, setTaskMaxMarks] = useState<number>(30);

  const loadTasks = () => {
    setTasks(taskService.getTasks());
  };

  useEffect(() => {
    loadTasks();
    testService.fetchTests().then((t) => setTests(t || []));
    studentService.fetchStudents(user.id).then(setStudents);
    subjectService.fetchSubjects().then(setSubjects);
    const loadPaperSubmissions = () => submissionService.fetchSubmissions()
      .then((submissions) => setRecentPaperSubmissions(submissions.filter((submission) => submission.recordType === 'test_paper')));
    loadPaperSubmissions();
    const loadAttempts = () => testService.fetchTeacherTestAttempts(user.id).then(setRecentAttempts).catch(() => setRecentAttempts([]));
    loadAttempts();
    const handleUpdate = () => {
      loadTasks();
      testService.fetchTests().then((t) => setTests(t || []));
      studentService.fetchStudents(user.id).then(setStudents);
      subjectService.fetchSubjects().then(setSubjects);
      loadPaperSubmissions();
      loadAttempts();
    };
    window.addEventListener('studyhub_tests_updated', handleUpdate);
    window.addEventListener('studyhub_tasks_updated', handleUpdate);
    window.addEventListener('studyhub_submissions_updated', handleUpdate);
    window.addEventListener('studyhub_notification_update', handleUpdate);
    const refreshTimer = window.setInterval(handleUpdate, 15000);
    return () => {
      window.clearInterval(refreshTimer);
      window.removeEventListener('studyhub_tests_updated', handleUpdate);
      window.removeEventListener('studyhub_tasks_updated', handleUpdate);
      window.removeEventListener('studyhub_submissions_updated', handleUpdate);
      window.removeEventListener('studyhub_notification_update', handleUpdate);
    };
  }, [user.id]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TestFormData>({
    resolver: zodResolver(testSchema),
    defaultValues: {
      title: '',
      subjectId: '',
      date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      durationMinutes: 45,
    },
  });

  const onScheduleTest = async (data: TestFormData) => {
    const subject = subjects.find((item) => item.id === data.subjectId);
    if (!subject) {
      setSuccessToast('Choose a subject loaded from the database.');
      return;
    }
    const { test, error } = await testService.scheduleTest({
      title: data.title,
      subjectId: subject.id,
      subjectName: subject.name,
      subjectCode: subject.code,
      date: data.date,
      time: '09:00',
      durationMinutes: data.durationMinutes,
      totalMarks: 30,
      syllabusCoverage: subject.description || subject.name,
      createdBy: user.id,
    });
    if (error || !test) {
      setSuccessToast(error?.message || 'Test was not saved.');
      return;
    }

    setTests((previous) => [test, ...previous]);
    setIsScheduleTestOpen(false);
    reset();
    setSuccessToast(`Test "${data.title}" saved to the database.`);
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const handleSendInvite = async () => {
    if (!newStudentEmail || !newStudentEmail.includes('@')) return;
    if (!user.id) {
      setSuccessToast('Sign in with your teacher account before creating an invitation.');
      return;
    }

    const { invitation, error } = await studentService.createInvitation(
      newStudentEmail,
      user.id,
      '1st Year Intermediate',
      '1st Year FA-IT (Intermediate Part 1)',
      'BISE D.G. Khan (Dera Ghazi Khan Board)',
      '2026-2027'
    );
    if (error || !invitation) {
      setSuccessToast(`Invitation could not be created: ${error?.message || 'No invitation token was returned.'}`);
      setTimeout(() => setSuccessToast(null), 5000);
      return;
    }

    const invitationLink = `${window.location.origin}/accept-invite?token=${encodeURIComponent(invitation.token)}`;
    setIsInviteStudentOpen(false);
    setNewStudentEmail('');
    setSuccessToast(`Invitation created for ${newStudentEmail}. Share this link: ${invitationLink}`);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handleConfirmApproval = async () => {
    if (!approvingTask) return;

    const taskPercentage = taskMaxMarks > 0 ? Math.round((taskMarks / taskMaxMarks) * 100) : 0;
    const finalNote = `${approvalFeedback || 'Reviewed'} [Marks: ${taskMarks}/${taskMaxMarks} (${taskPercentage}%)]`;
    await taskService.approveTask(approvingTask.id, user?.name || 'Teacher', finalNote);

    loadTasks();
    setApprovingTask(null);
    setSuccessToast(`Task "${approvingTask.title}" marked complete with ${taskMarks}/${taskMaxMarks} marks.`);
    setTimeout(() => setSuccessToast(null), 3500);
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const filteredTasks = tasks.filter((t) => {
    if (searchTerm) {
      const match =
        t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.subjectName.toLowerCase().includes(searchTerm.toLowerCase());
      if (!match) return false;
    }
    if (taskFilter === 'today') return t.dueDate === todayStr;
    if (taskFilter === 'awaiting') return t.status === 'submitted_for_approval';
    if (taskFilter === 'approved') return t.status === 'approved';
    return true;
  });

  const awaitingCount = tasks.filter((t) => t.status === 'submitted_for_approval').length;
  const approvedCount = tasks.filter((t) => t.status === 'approved').length;
  const todayCount = tasks.filter((t) => t.dueDate === todayStr).length;

  return (
    <div className="space-y-6 font-sans max-w-6xl mx-auto">
      {/* Toast Notification */}
      {successToast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between text-xs font-semibold shadow-xs">
          <span className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600" />
            {successToast}
          </span>
          <button onClick={() => setSuccessToast(null)} className="text-emerald-700 hover:text-emerald-950 text-base font-bold">
            &times;
          </button>
        </div>
      )}

      {/* Top Level Plain Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold mb-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Academic Direction &bull; 1st Year FA-IT Program</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight font-serif">
            Faculty Overview
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Faculty Director: <strong className="text-zinc-200">{user.name || 'Teacher'}</strong> &bull; Manage student milestones, review assessments, and assign curriculum targets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/tests"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 rounded-xl hover:bg-emerald-900/60 transition-colors shadow-2xs"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            Upload Syllabus &amp; Break Tasks
          </Link>
          <button
            onClick={() => setIsInviteStudentOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Invite Student
          </button>
          <button
            onClick={() => setIsScheduleTestOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-zinc-200 bg-[#2e3533] border border-white/10 rounded-xl hover:bg-white/10 hover:text-white transition-colors shadow-2xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-zinc-400" />
            Schedule 30M Test
          </button>
        </div>
      </div>

      {/* Faculty Perspective / Quick Student View Preview Switcher */}
      {canSwitchRole && (
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-950 via-teal-950 to-emerald-900 border border-emerald-500/40 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider bg-emerald-900/80 px-2 py-0.5 rounded-full border border-emerald-400/30">
                  Faculty Authority Active
                </span>
                <span className="text-xs text-zinc-300">Signed in as <strong>{user.name || 'Teacher'}</strong></span>
              </div>
              <p className="text-xs text-zinc-300 mt-0.5">
                Student accounts use their own linked dashboard and results.
              </p>
            </div>
          </div>

          <Link
            to="/students"
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-bold text-xs shadow-xs transition-all shrink-0 active:scale-95 flex items-center justify-center gap-1.5"
          >
            <span>Open Connected Students</span>
            <ArrowRight className="w-4 h-4 text-emerald-950" />
          </Link>
        </div>
      )}

      {/* Scheduled Daily Test Series Grid (15-Week Timetable • 30-Mark Tests) */}
      <section className="rounded-2xl border border-[#e1ede7] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#142D27]"><Users className="h-5 w-5 text-emerald-700" /> Students with Dashboard Access</h2>
            <p className="mt-1 text-xs text-[#557067]">Enrolled student accounts and their access status.</p>
          </div>
          <Link to="/students" className="text-xs font-semibold text-emerald-700 hover:underline">Manage students →</Link>
        </div>
        {students.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {students.map((student) => <div key={student.id} className="flex items-center gap-3 rounded-xl border border-[#e1ede7] p-3">
            {student.avatar ? <img src={student.avatar} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="h-10 w-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center text-sm font-bold">{student.name?.slice(0,1) || 'S'}</div>}
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[#142D27]">{student.name}</p><p className="truncate text-xs text-[#7d9990]">{student.email}</p></div>
            <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${student.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500'}`}>{student.status === 'active' ? 'Active' : 'Inactive'}</span>
          </div>)}
        </div> : <p className="rounded-xl bg-[#F7F9F8] p-4 text-sm text-[#557067]">No enrolled student accounts found.</p>}
      </section>

      <section className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold text-[#142D27]">Student Test Submissions</h2><p className="text-xs text-[#557067]">Live submissions from students connected to your account.</p></div>
          <Link to="/submissions" className="text-xs font-semibold text-emerald-700 hover:underline">Review and mark →</Link>
        </div>
        {recentAttempts.length || recentPaperSubmissions.length ? <div className="space-y-2">
          {recentPaperSubmissions.slice(0, 5).map((submission) => <div key={submission.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e1ede7] p-3"><div><p className="text-sm font-bold text-[#142D27]">{submission.studentName} · {submission.assignmentTitle}</p><p className="text-xs text-[#557067]">{submission.subjectName || 'Test'} · {submission.pageCount || 0} answer pages · {submission.submittedAt}</p></div><Link to={`/submissions?assignmentId=${encodeURIComponent(submission.assignmentId)}`} className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800">{submission.status === 'graded' ? `${submission.score ?? 0} marks` : 'Needs marking'}</Link></div>)}
          {recentAttempts.slice(0, 5).map((attempt) => <div key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e1ede7] p-3"><div><p className="text-sm font-bold text-[#142D27]">{attempt.studentName} · {attempt.testTitle}</p><p className="text-xs text-[#557067]">{attempt.subjectName} · {attempt.answers?.length || 0} answers · {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString() : 'Submitted'}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${attempt.status === 'graded' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>{attempt.status === 'graded' ? `${attempt.totalScore ?? 0} marks` : 'Needs marking'}</span></div>)}
        </div> : <p className="rounded-xl bg-[#F7F9F8] p-4 text-sm text-[#557067]">No submitted tests yet.</p>}
      </section>

      {/* Scheduled Daily Test Series Grid (15-Week Timetable • 30-Mark Tests) */}
      <div className="space-y-2">
        <DailyTestSeriesGrid tests={tests} />
      </div>

      {/* 3-Month Target Sprint & Daily Book Quota Engine */}
      <FebruarySprintTracker />

      {/* BISE DG Khan Official Board Widget */}
      <BISEDGKhanBoardWidget />

      {/* Metrics Row: 1-col on mobile, 2-col on sm, 4-col on lg */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-[#e1ede7] text-[#142D27] shadow-sm hover:shadow-md transition-all">
          <span className="text-[11px] font-bold text-[#557067] uppercase tracking-wider block">
            Total Targets
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold text-[#142D27] font-serif mt-1 block tracking-tight">
            {tasks.length}
          </span>
          <p className="text-[11px] text-[#7d9990] mt-0.5">Syllabus breakdown milestones</p>
        </div>
        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-[#e1ede7] text-[#142D27] shadow-sm hover:shadow-md transition-all">
          <span className="text-[11px] font-bold text-[#557067] uppercase tracking-wider block">
            Due Today
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700 font-serif mt-1 block tracking-tight">
            {todayCount}
          </span>
          <p className="text-[11px] text-[#7d9990] mt-0.5">Active reading targets</p>
        </div>
        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-[#e1ede7] text-[#142D27] shadow-sm hover:shadow-md transition-all">
          <span className="text-[11px] font-bold text-[#557067] uppercase tracking-wider block">
            Awaiting Review
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold text-amber-600 font-serif mt-1 block tracking-tight">
            {awaitingCount}
          </span>
          <p className="text-[11px] text-amber-700 mt-0.5 font-semibold">Requires faculty check</p>
        </div>
        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-[#e1ede7] text-[#142D27] shadow-sm hover:shadow-md transition-all">
          <span className="text-[11px] font-bold text-[#557067] uppercase tracking-wider block">
            Verified Complete
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600 font-serif mt-1 block tracking-tight">
            {approvedCount}
          </span>
          <p className="text-[11px] text-emerald-700 mt-0.5 font-semibold">Approved by {user.name || 'Teacher'}</p>
        </div>
      </div>

      {/* Persistent Monthly Attendance & Student Presence Report */}
      <MonthlyAttendanceReport />

      {/* Task Milestones Series Bento Desk */}
      <div className="space-y-4">
        {/* Filter Bar */}
        <div className="p-3.5 rounded-2xl border border-[#e1ede7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white shadow-2xs">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'All', count: tasks.length },
              { id: 'today', label: 'Due Today', count: todayCount },
              { id: 'awaiting', label: 'Awaiting Review', count: awaitingCount },
              { id: 'approved', label: 'Verified', count: approvedCount },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setTaskFilter(tab.id as any)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap ${
                  taskFilter === tab.id
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-[#557067] hover:text-[#142D27] hover:bg-[#F7F9F8]'
                }`}
              >
                {tab.label} <span className="opacity-70 text-[11px]">({tab.count})</span>
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#e1ede7] rounded-xl text-[#142D27] focus:outline-none focus:border-emerald-500 shadow-2xs"
            />
          </div>
        </div>

        {/* Task Cards Grid: 1-col on mobile, 2-col on sm, 3-col on lg, Latest on top */}
        {filteredTasks.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#557067] bg-white rounded-3xl border border-[#e1ede7]">
            No tasks found under this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTasks
              .slice()
              .sort((a, b) => {
                if (a.status === 'submitted_for_approval' && b.status !== 'submitted_for_approval') return -1;
                if (b.status === 'submitted_for_approval' && a.status !== 'submitted_for_approval') return 1;
                if (a.dueDate === todayStr && b.dueDate !== todayStr) return -1;
                if (b.dueDate === todayStr && a.dueDate !== todayStr) return 1;
                return new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime();
              })
              .map((task) => {
                const { day, cleanTitle, isUrdu } = extractDayAndCleanTitle(task.title);

                return (
                  <div
                    key={task.id}
                    className="p-5 rounded-3xl bg-white border border-[#e1ede7] hover:border-emerald-400 hover:shadow-md transition-all flex flex-col justify-between shadow-sm group"
                  >
                    <div>
                      {/* Top Pill Row */}
                      <div className="flex items-center justify-between gap-1 pb-2 border-b border-[#e1ede7]">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-urdu-compact">
                            {day || task.dayOfWeek}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200">
                            {task.subjectCode}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#7d9990] font-medium">
                          {task.dueDate}
                        </span>
                      </div>

                      {/* Subject & Title */}
                      <div className="mt-2.5">
                        <span className="text-[10px] font-bold text-[#557067] uppercase tracking-wider block">
                          {task.subjectName}
                        </span>
                        <h4
                          className={`mt-1 group-hover:text-emerald-700 transition-colors ${
                            isUrdu
                              ? 'font-urdu text-[15px] font-bold text-[#142D27] text-right dir-rtl leading-loose'
                              : 'text-sm font-bold text-[#142D27]'
                          }`}
                        >
                          <bdi>{cleanTitle}</bdi>
                        </h4>
                      </div>

                      {/* Description Snippet */}
                      {task.description && (
                        <div className="mt-2.5 p-2 rounded-xl bg-[#F7F9F8] border border-[#e1ede7] text-xs text-[#557067] line-clamp-2 leading-relaxed">
                          {task.description}
                        </div>
                      )}
                    </div>

                    {/* Bottom Status / Action Footer */}
                    <div className="pt-3 mt-3.5 border-t border-[#e1ede7] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#7d9990] font-medium">
                        {task.estimatedMinutes || 45} Mins Quota
                      </span>

                      {task.status === 'submitted_for_approval' ? (
                        <button
                          onClick={() => setApprovingTask(task)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 rounded-xl hover:bg-emerald-500 transition-all shadow-xs cursor-pointer active:scale-95"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve &amp; Mark</span>
                        </button>
                      ) : task.status === 'approved' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200">
                          <CheckCircle className="w-3 h-3 text-emerald-600" />
                          Verified
                        </span>
                      ) : task.isSundayOff || task.isPakistanHoliday ? (
                        <span className="text-[10px] font-semibold text-sky-800 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200">
                          🇵🇰 Rest Day
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-zinc-600 px-2.5 py-1 rounded-full bg-zinc-100 border border-zinc-200">
                          Pending
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Modal: Create Student Invitation */}
      <Modal
        isOpen={isInviteStudentOpen}
        onClose={() => setIsInviteStudentOpen(false)}
        title="Create Student Invitation"
      >
        <div className="space-y-3.5">
          <p className="text-xs text-zinc-600">
            Create an invitation for the student's registered email. The next step will give you a shareable signup link.
          </p>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Student Email Address</label>
            <input
              type="email"
              value={newStudentEmail}
              onChange={(e) => setNewStudentEmail(e.target.value)}
              placeholder="student@example.com"
              className="w-full h-9 px-3 text-xs rounded-lg border border-zinc-200 text-zinc-900 focus:outline-none focus:border-zinc-400"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsInviteStudentOpen(false)}
              className="px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSendInvite}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 shadow-xs"
            >
              Create Invitation
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Schedule Test */}
      <Modal
        isOpen={isScheduleTestOpen}
        onClose={() => setIsScheduleTestOpen(false)}
        title="Schedule Assessment"
      >
        <form onSubmit={handleSubmit(onScheduleTest)} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Title</label>
            <input
              type="text"
              {...register('title')}
              className="w-full h-9 px-3 text-xs rounded-lg border border-zinc-200 text-zinc-900 focus:outline-none focus:border-zinc-400"
            />
            {errors.title && <p className="text-xs text-rose-600 mt-1">{errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Subject</label>
              <select
                {...register('subjectId')}
                className="w-full h-9 px-3 text-xs rounded-lg border border-zinc-200 text-zinc-900 focus:outline-none focus:border-zinc-400"
              >
                <option value="">Select a saved subject</option>
                {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>)}
              </select>
              {errors.subjectId && <p className="text-xs text-rose-600 mt-1">{errors.subjectId.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Date</label>
              <input
                type="date"
                {...register('date')}
                className="w-full h-9 px-3 text-xs rounded-lg border border-zinc-200 text-zinc-900 focus:outline-none focus:border-zinc-400"
              />
              {errors.date && <p className="text-xs text-rose-600 mt-1">{errors.date.message}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Duration (Minutes)</label>
            <input
              type="number"
              {...register('durationMinutes', { valueAsNumber: true })}
              className="w-full h-9 px-3 text-xs rounded-lg border border-zinc-200 text-zinc-900 focus:outline-none focus:border-zinc-400"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsScheduleTestOpen(false)}
              className="px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50"
            >
              Cancel
            </button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
              Schedule
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Check Work & Award Marks */}
      <Modal
        isOpen={!!approvingTask}
        onClose={() => setApprovingTask(null)}
        title="Check & Grade Student Submission"
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-2xl bg-[#F7F9F8] border border-[#e1ede7]">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] uppercase font-bold text-[#7d9990] block">Task Assignment</span>
              {approvingTask && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold font-urdu-compact">
                  {extractDayAndCleanTitle(approvingTask.title).day}
                </span>
              )}
            </div>
            {(() => {
              const meta = approvingTask ? extractDayAndCleanTitle(approvingTask.title) : null;
              return (
                <p className={`font-bold text-[#142D27] ${meta?.isUrdu ? 'font-urdu text-[15px] leading-loose text-right dir-rtl' : 'text-xs'}`}>
                  <bdi>{meta ? meta.cleanTitle : ''}</bdi>
                </p>
              );
            })()}
            <p className="text-[11px] text-[#557067] mt-1">{approvingTask?.subjectName} &bull; Due: {approvingTask?.dueDate}</p>
          </div>

          {/* Solution Sheet Preview */}
          <div className="p-3.5 rounded-xl bg-[#F7F9F8] border border-[#e1ede7] text-[#142D27] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-emerald-800 flex items-center gap-1.5">
                📄 Student Solution Sheet
              </span>
              <span className="text-[10px] text-[#7d9990]">PDF / Image Preview</span>
            </div>
            <div className="p-3 rounded-lg bg-white border border-[#e1ede7] font-mono text-[11px] text-[#2e473f] space-y-1 shadow-2xs">
              <p className="text-emerald-700 font-bold">&bull; Worked Solution Problem Set (FA-IT 1st Year):</p>
              <p className="text-[#557067] italic">&quot;Student handwritten coursework submitted for BISE DG Khan examination standards. Key definitions, diagrams, and exercises completed.&quot;</p>
              <div className="pt-1 text-[10px] text-[#7d9990]">File: {approvingTask?.studentSubmission?.attachmentName || 'student_solution_notes.pdf'}</div>
            </div>
          </div>

          {/* Marks Input & Cool Progress Bar */}
          <div className="p-3 rounded-xl bg-white border border-zinc-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-zinc-900">Total Marks Awarded</label>
              <span className="text-xs font-mono font-bold text-emerald-600">
                {taskMarks} / {taskMaxMarks}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[10px] text-zinc-500 block mb-1">Obtained Marks</span>
                <input
                  type="number"
                  min={0}
                  max={taskMaxMarks}
                  value={taskMarks}
                  onChange={(e) => setTaskMarks(Math.min(taskMaxMarks, Math.max(0, Number(e.target.value))))}
                  className="w-full h-9 px-3 text-xs font-bold rounded-lg border border-zinc-200 text-zinc-900 focus:outline-none focus:border-zinc-500"
                />
              </div>
              <div>
                <span className="text-[10px] text-zinc-500 block mb-1">Total Max Marks</span>
                <input
                  type="number"
                  min={1}
                  value={taskMaxMarks}
                  onChange={(e) => setTaskMaxMarks(Math.max(1, Number(e.target.value)))}
                  className="w-full h-9 px-3 text-xs font-bold rounded-lg border border-zinc-200 text-zinc-900 focus:outline-none focus:border-zinc-500"
                />
              </div>
            </div>

            {/* Cool Mini Progress Bar Underneath */}
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-500">Score Percentage</span>
                <span className="font-bold text-zinc-900">
                  {taskMaxMarks > 0 ? Math.round((taskMarks / taskMaxMarks) * 100) : 100}%
                  <span className="ml-1 text-emerald-600 font-semibold">
                    ({(taskMarks / taskMaxMarks) >= 0.5 ? 'Passed' : 'Needs Work'})
                  </span>
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden border border-zinc-200">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
                  style={{
                    width: `${taskMaxMarks > 0 ? Math.min(100, Math.round((taskMarks / taskMaxMarks) * 100)) : 100}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Teacher Remarks / Notes</label>
            <textarea
              value={approvalFeedback}
              onChange={(e) => setApprovalFeedback(e.target.value)}
              rows={2}
              className="w-full p-2.5 text-xs rounded-lg border border-zinc-200 text-zinc-900 focus:outline-none focus:border-zinc-400"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => setApprovingTask(null)}
              className="px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmApproval}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs"
            >
              Save Marks & Sign Off
            </button>
          </div>
        </div>
      </Modal>

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
        onSuccess={() => {
          setSuccessToast('Account password updated successfully.');
          setTimeout(() => setSuccessToast(null), 3500);
        }}
      />
    </div>
  );
};
