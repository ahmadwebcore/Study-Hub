import { watchTables } from '../../lib/watchTables';
import { requestError } from '../../lib/requestError';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Clock,
  FileText,
  Search,
  CheckCircle,
  Download,
  Eye,
  Camera,
  AlertCircle,
  FileCheck2,
  Maximize2,
  GraduationCap,
  ClipboardList,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { Submission } from '../../types';
import { TestItem } from '../../types';
import { useRole } from '../../hooks/useRole';
import { submissionService } from '../../services/submissionService';
import { extractDayAndCleanTitle, testService, TeacherTestAttempt } from '../../services/testService';
import { TestSubmissionPage } from '../tests/TestSubmissionPage';

export const SubmissionsPage: React.FC = () => {
  const { role, user } = useRole();
  const [searchParams, setSearchParams] = useSearchParams();
  const assignmentFilter = searchParams.get('assignmentId');
  const testFilter = searchParams.get('testId');
  const [viewMode, setViewMode] = useState<'submit_desk' | 'records'>(() => {
    return role === 'teacher' ? 'records' : 'submit_desk';
  });

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [testAttempts, setTestAttempts] = useState<TeacherTestAttempt[]>([]);
  const [onlineTests, setOnlineTests] = useState<TestItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'submitted' | 'under-review' | 'graded'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals state
  const [gradingSubmission, setGradingSubmission] = useState<Submission | null>(null);
  const [previewSubmission, setPreviewSubmission] = useState<Submission | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [gradeInput, setGradeInput] = useState<string>('');
  const [feedbackInput, setFeedbackInput] = useState<string>('');
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [isGradingSaving, setIsGradingSaving] = useState(false);
  const [selectedSubmissionIds, setSelectedSubmissionIds] = useState<string[]>([]);
  const [isBulkGradeOpen, setIsBulkGradeOpen] = useState(false);
  const [bulkGrades, setBulkGrades] = useState<Record<string, { score: string; feedback: string }>>({});
  const [onlineGradingAttempt, setOnlineGradingAttempt] = useState<TeacherTestAttempt | null>(null);
  const [onlineAnswerMarks, setOnlineAnswerMarks] = useState<Record<string, string>>({});

  // Load Submissions
  const [syncError, setSyncError] = useState('');
  const sequence = React.useRef(0);
  const loadSubmissions = async () => {
    const version = ++sequence.current;
    try {
      const [papers,attempts] = await Promise.all([submissionService.fetchSubmissions(true),testService.fetchTeacherTestAttempts(user.id)]);
      if (version !== sequence.current) return;
      setSubmissions(papers);
      setTestAttempts(attempts);
      const tests = await Promise.all([...new Set(attempts.map(attempt => attempt.testId))].map(id => testService.fetchTestById(id)));
      if (version !== sequence.current) return;
      setOnlineTests(tests.filter((test): test is TestItem => !!test));
      setSyncError(tests.includes(null) ? 'Some test details are unavailable.' : '');
    } catch (error) {
      if (version === sequence.current) setSyncError(requestError(error,'Could not load the latest submissions.'));
    }
  };
  useEffect(() => {
    void loadSubmissions();
    const handleSync = () => loadSubmissions();
    window.addEventListener('studyhub_submissions_updated', handleSync);
    window.addEventListener('studyhub_tests_updated', handleSync);
    const stop = watchTables(['test_paper_submissions','test_attempts','results'],handleSync,15000);
    return () => {
      ++sequence.current;
      stop();
      window.removeEventListener('studyhub_submissions_updated', handleSync);
      window.removeEventListener('studyhub_tests_updated', handleSync);
    };
  }, [user.id]);

  const paperId = searchParams.get('paperId');
  const attemptId = searchParams.get('attemptId');
  const visibleAttempts = testAttempts.filter(attempt =>
    !paperId && (!attemptId || attempt.id === attemptId) && (!testFilter || attempt.testId === testFilter)
  );
  useEffect(() => {
    if (paperId || attemptId) {
      setViewMode('records');
      setFilter('all');
      setSearchTerm('');
      setSelectedSubmissionIds([]);
    }
  }, [paperId, attemptId]);

  // Filter Submissions
  const filtered = submissions.filter((s) => {
    if (attemptId || (paperId && s.id !== paperId)) return false;
    const submissionFilterId = assignmentFilter || testFilter;
    if (submissionFilterId && s.assignmentId !== submissionFilterId) return false;
    const matchesFilter = filter === 'all' ? true : s.status === filter;
    const matchesSearch =
      s.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.assignmentTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.subjectName && s.subjectName.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesFilter && matchesSearch;
  });

  // Sort Submissions: Newest / Latest at the VERY TOP
  const sortedSubmissions = [...filtered].sort((a, b) => {
    const timeA = a.id?.startsWith('sub_') ? parseInt(a.id.replace('sub_', ''), 10) : 0;
    const timeB = b.id?.startsWith('sub_') ? parseInt(b.id.replace('sub_', ''), 10) : 0;
    return timeB - timeA;
  });

  const [actionError,setActionError] = useState('');
  useEffect(() => { setActionError(''); }, [gradingSubmission, previewSubmission, onlineGradingAttempt, isBulkGradeOpen]);
  const errorBanner = actionError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{actionError}</p>;

  const handleOpenGradeModal = (sub: Submission) => {
    setGradingSubmission(sub);
    setGradeInput(sub.score?.toString() ?? '');
    setFeedbackInput(sub.feedback || sub.comment || '');
  };

  const openBulkGradeModal = () => {
    const ids = selectedSubmissionIds.filter(id=>submissions.some(row=>row.id===id));
    setSelectedSubmissionIds(ids);
    if (!ids.length) return;
    setBulkGrades(Object.fromEntries(ids.map((id) => {
      const submission = submissions.find((item) => item.id === id)!;
      return [id, { score: submission.score?.toString() || '', feedback: submission.feedback || '' }];
    })));
    setIsBulkGradeOpen(true);
  };

  const handleBulkGrade = async () => {
    setIsGradingSaving(true);
    let completed = 0;
    const failures: string[] = [];
    const retry: string[] = [];
    for (const id of selectedSubmissionIds) {
      const submission = submissions.find((item) => item.id === id);
      const grade = bulkGrades[id];
      if (!submission || !grade || grade.score.trim() === '') { retry.push(id); failures.push(submission?.studentName || id); continue; }
      const maxMarks = submission.maxScore || 30;
      const score = Number(grade.score);
      if (!Number.isFinite(score) || score < 0 || score > maxMarks) { retry.push(id); failures.push(submission.studentName); continue; }
      const result = await submissionService.gradeSubmission(id, score, grade.feedback, user.id);
      if (!result.success) { retry.push(id); failures.push(submission.studentName); continue; }
      setSubmissions((previous) => previous.map((item) => item.id === id ? { ...item, status: 'graded', score, feedback: grade.feedback } : item));
      completed += 1;
    }
    setIsGradingSaving(false);
    setSelectedSubmissionIds(retry);
    if (failures.length) setActionError(completed + ' saved. Check marks or retry for ' + failures.join(', ') + '.');
    else {
      setIsBulkGradeOpen(false);
      setSuccessToast(completed + ' submissions marked.');
    }
    loadSubmissions();
  };

  const openOnlineGrade = (attempt: TeacherTestAttempt) => {
    setFeedbackInput(attempt.feedback || '');
    setOnlineAnswerMarks(Object.fromEntries((attempt.answers || []).map((answer) => [answer.questionId, answer.marksAwarded?.toString() || '0'])));
    setOnlineGradingAttempt(attempt);
  };

  const handleGradeOnlineAttempt = async () => {
    if (!onlineGradingAttempt) return;
    const test = onlineTests.find((item) => item.id === onlineGradingAttempt.testId);
    if (!test) { setActionError('This test could not be loaded. Refresh the page and try again.'); return; }
    for (const answer of onlineGradingAttempt.answers || []) {
      const value = onlineAnswerMarks[answer.questionId];
      const limit = test.questions?.find(q=>q.id === answer.questionId)?.marks;
      if (!value?.trim() || limit == null || !Number.isFinite(Number(value)) || Number(value)<0 || Number(value)>limit) {
        setActionError('Check each question. Marks must be between zero and the displayed maximum.');
        return;
      }
    }
    setIsGradingSaving(true);
    const result = await testService.gradeAttempt({
      attemptId: onlineGradingAttempt.id,
      test,
      studentId: onlineGradingAttempt.studentId,
      studentName: onlineGradingAttempt.studentName,
      gradedQuestions: (onlineGradingAttempt.answers || []).map((answer) => ({ questionId: answer.questionId, marksAwarded: Number(onlineAnswerMarks[answer.questionId]) || 0 })),
      overallFeedback: feedbackInput,
      teacherId: user.id,
    });
    setIsGradingSaving(false);
    if (!result.success) { setActionError(requestError(result.error,'Could not save marks. Check the values and try again.')); return; }
    setOnlineGradingAttempt(null);
    setFeedbackInput('');
    setSuccessToast(`Marks saved. ${onlineGradingAttempt.studentName}'s dashboard will refresh with the result.`);
    loadSubmissions();
  };

  const openAttachment = async (path?: string) => {
    setActionError('');
    if (!path) { setActionError('This submission has no attached file.'); return; }
    const tab = window.open('about:blank','_blank');
    if (!tab) { setActionError('Allow pop-ups to open the attachment.'); return; }
    tab.opener = null;
    const url = await submissionService.getSubmissionDownloadUrl(path);
    if (!url) { tab.close(); setActionError('Could not open this file. Check your connection and access.'); return; }
    tab.location.replace(url);
  };
  const handleDownloadFile = (sub: Submission) => openAttachment(sub.fileUrl);

  const handleSaveGrade = async () => {
    if (!gradingSubmission) return;
    const maxMarks = gradingSubmission.maxScore;
    const scoreVal = Number(gradeInput);
    if (!maxMarks || !gradeInput.trim() || !Number.isFinite(scoreVal) || scoreVal < 0 || scoreVal > maxMarks) {
      setActionError(maxMarks ? 'Enter marks from 0 to ' + maxMarks + '.' : 'Marking limit unavailable. Refresh and try again.');
      return;
    }
    setIsGradingSaving(true);
    const result = await submissionService.gradeSubmission(
      gradingSubmission.id,
      scoreVal,
      feedbackInput,
      user?.id
    );
    if (!result.success) {
      setIsGradingSaving(false);
      setActionError(requestError(result.error,'Could not save marks. Check the values and try again.'));
      return;
    }

    setSubmissions((prev) =>
      prev.map((s) =>
        s.id === gradingSubmission.id
          ? {
              ...s,
              status: 'graded',
              score: scoreVal,
              feedback: feedbackInput,
            }
          : s
      )
    );

    setIsGradingSaving(false);
    setGradingSubmission(null);
    setSuccessToast('Marks saved (' + scoreVal + '/' + maxMarks + ').');
    setTimeout(() => setSuccessToast(null), 5000);
  };

  return (
    <div className="space-y-6 font-sans pb-16">
      {syncError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900">{syncError} Data may be out of date. Retrying automatically.</p>}
      {/* Toast Notification */}
      {successToast && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-[#142D27] flex items-center justify-between text-xs font-semibold shadow-md animate-in slide-in-from-top duration-200">
          <span className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            {successToast}
          </span>
          <button
            onClick={() => setSuccessToast(null)}
            className="text-zinc-400 hover:text-zinc-700 text-base font-bold ml-2"
          >
            &times;
          </button>
        </div>
      )}

      {/* Dynamic View Mode Switcher: Submit Desk vs Marking Records */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-2xl bg-zinc-900 border border-white/10 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('submit_desk')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              viewMode === 'submit_desk'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <GraduationCap className="w-4 h-4 text-emerald-300" />
            <span>Submit Daily Tests (By Days &amp; Past Schedule)</span>
            <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-mono font-bold">
              30M Desk
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('records')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              viewMode === 'records'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ClipboardList className="w-4 h-4 text-emerald-300" />
            <span>Submitted Papers &amp; Marking Console</span>
            <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-mono font-bold">
              {submissions.length + testAttempts.length}
            </span>
          </button>
        </div>

        <span className="text-[11px] text-zinc-400 font-medium px-2">
          {viewMode === 'submit_desk'
            ? '📷 Photo capture & answer sheet submission active'
            : '📝 Faculty grading & evaluation ledger'}
        </span>
      </div>

      {viewMode === 'submit_desk' ? (
        <TestSubmissionPage />
      ) : (
        <>
          {(paperId || attemptId || testFilter || assignmentFilter) && (
            <button type="button" className="text-sm font-semibold text-emerald-700 underline" onClick={() => setSearchParams({})}>
              View all submissions
            </button>
          )}
          {!paperId && <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div><h2 className="text-lg font-bold text-[#142D27]">Online Test Submissions</h2><p className="text-xs text-[#557067]">Student dashboard test attempts received for teacher review.</p></div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">{visibleAttempts.filter((attempt) => attempt.status === 'submitted').length} awaiting review</span>
            </div>
            {visibleAttempts.length ? <div className="space-y-3">{visibleAttempts.map((attempt) => <article key={attempt.id} className="rounded-xl border border-[#e1ede7] bg-[#fbfdfc] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-bold text-[#142D27]">{attempt.testTitle}</p><p className="mt-1 text-xs text-[#557067]">{attempt.studentName} · {attempt.subjectName} · submitted {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString() : 'date unavailable'}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${attempt.status === 'graded' ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-800'}`}>{attempt.status === 'graded' ? 'Graded' : 'Submitted'}</span></div>
              <p className="mt-2 text-xs text-[#557067]">{attempt.answers?.length || 0} answers · {attempt.totalScore ?? 'Pending'} marks{attempt.percentage !== undefined ? ` (${attempt.percentage}%)` : ''}</p>
              {attempt.answers?.length ? <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-emerald-800">View student answers</summary><div className="mt-2 space-y-2">{attempt.answers.map((answer, index) => <div key={answer.id || answer.questionId} className="rounded-lg bg-white p-2 text-xs"><span className="font-semibold">Answer {index + 1}:</span> {answer.textAnswer || (answer.selectedOptionId ? `Selected option ${answer.selectedOptionId}` : answer.fileUrl ? 'File attached' : 'No response recorded')}</div>)}</div></details> : null}
              {attempt.status === 'submitted' && <div className="mt-3 flex justify-end"><Button variant="primary" size="sm" onClick={() => { setFeedbackInput(''); openOnlineGrade(attempt); }}>Review answers &amp; give marks</Button></div>}
            </article>)}</div> : <p className="rounded-xl bg-[#F7F9F8] p-4 text-sm text-[#557067]">No online test submissions have been received yet.</p>}
          </section>}
          {!attemptId && <>
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-bold text-white font-serif">
                  Submission Center &amp; Marking Console
                </h1>
                <Badge variant="primary" size="sm" dot>
                  {filtered.filter((s) => s.status !== 'graded').length} Pending Marking
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                Review handwritten problem sets, preview student scripts in-browser, enter rubric scores, and approve finalized marks.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-500/30">
                {sortedSubmissions.length} Total Submissions
              </span>
            </div>
          </div>

      {/* Search and Filters Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white p-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-[#142D27]">
          <input type="checkbox" checked={sortedSubmissions.length > 0 && sortedSubmissions.every((item) => selectedSubmissionIds.includes(item.id))} onChange={(event) => setSelectedSubmissionIds(event.target.checked ? sortedSubmissions.map((item) => item.id) : [])} />
          Select visible submissions ({selectedSubmissionIds.length} selected)
        </label>
        <Button variant="primary" size="sm" disabled={selectedSubmissionIds.length === 0} onClick={openBulkGradeModal}>Grade selected students</Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7d9990]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by student name, Urdu title, or course..."
            className="w-full h-11 pl-10 pr-4 rounded-2xl border border-[#e1ede7] bg-white text-xs sm:text-sm text-[#263B35] focus:outline-none focus:border-emerald-500 shadow-2xs"
          />
        </div>

        {/* Filter Dropdown */}
        <div className="relative min-w-[170px]">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as any)}
            className="w-full h-11 px-3.5 pr-8 rounded-2xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 focus:outline-none focus:border-emerald-600 shadow-2xs appearance-none cursor-pointer"
          >
            <option value="all">All Submissions</option>
            <option value="submitted">Submitted</option>
            <option value="under-review">Under Review</option>
            <option value="graded">Graded &amp; Certified</option>
          </select>
          <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 text-xs">
            ▼
          </div>
        </div>
      </div>

      {/* SUBMISSIONS SERIES CARDS BENTO GRID: 1-col on mobile, 2-col on md, 3-col on lg */}
      {sortedSubmissions.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedSubmissions.map((item) => {
            const { day, cleanTitle, isUrdu } = extractDayAndCleanTitle(item.assignmentTitle);
            const maxMarks = item.maxScore || 30;
            const isGraded = item.status === 'graded';
            const isPassed = item.passingMarks == null || item.score == null ? null : item.score >= item.passingMarks;

            return (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-white border border-zinc-200 transition-none flex flex-col justify-between shadow-xs select-none min-h-[220px]"
              >
                <div>
                  <label className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-[#557067]">
                    <input type="checkbox" checked={selectedSubmissionIds.includes(item.id)} onChange={(event) => setSelectedSubmissionIds((previous) => event.target.checked ? [...new Set([...previous, item.id])] : previous.filter((id) => id !== item.id))} />
                    Select for batch grading
                  </label>
                  {/* Top Metadata Row: Subject Code, Day & Page Count */}
                  <div className="flex items-center justify-between gap-1 pb-2.5 border-b border-[#e1ede7]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-urdu-compact">
                        {day}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200">
                        {item.subjectName || 'FAIT-EXAM-11'}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700">
                      <Camera className="w-3 h-3 text-emerald-600" />
                      {item.pageCount || 1} {item.pageCount === 1 ? 'Page' : 'Pages'}
                    </span>
                  </div>

                  {/* Student Identity Row */}
                  <div className="flex items-center gap-3 mt-3">
                    <img
                      src={item.studentAvatar}
                      alt={item.studentName}
                      className="w-9 h-9 rounded-xl object-cover ring-1 ring-emerald-300 shadow-2xs"
                    />
                    <div>
                      <h3 className="text-xs font-bold text-[#142D27]">{item.studentName}</h3>
                      <span className="text-[10px] text-[#7d9990] flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#14B866]" />
                        {item.submittedAt}
                      </span>
                    </div>
                  </div>

                  {/* Title in Authentic Urdu Font */}
                  <div className="mt-3">
                    <h4
                      className={`group-hover:text-emerald-700 transition-colors ${
                        isUrdu
                          ? 'font-urdu text-[15px] font-bold text-[#142D27] text-right dir-rtl leading-loose'
                          : 'text-sm font-bold text-[#142D27]'
                      }`}
                    >
                      <bdi>{cleanTitle}</bdi>
                    </h4>
                  </div>

                  {/* Uploaded Thumbnails Preview Gallery */}
                  {item.pageThumbnails && item.pageThumbnails.length > 0 && (
                    <div className="mt-3">
                      <span className="text-[10px] font-bold text-[#557067] block mb-1">
                        Attached Solution Pages:
                      </span>
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                        {item.pageThumbnails.slice(0, 4).map((thumb, idx) => (
                          <div
                            key={idx}
                            onClick={() => setZoomImageUrl(thumb)}
                            className="relative w-14 h-18 rounded-lg overflow-hidden border border-[#e1ede7] bg-zinc-100 shrink-0 cursor-pointer group/thumb shadow-2xs hover:border-emerald-400"
                            title={`Click to zoom Page ${idx + 1}`}
                          >
                            <img src={thumb} alt={`Page ${idx + 1}`} className="w-full h-full object-cover" />
                            <span className="absolute bottom-0 inset-x-0 bg-zinc-900/75 text-white text-[8px] font-bold text-center py-0.5">
                              P.{idx + 1}
                            </span>
                            <div className="absolute inset-0 bg-zinc-900/35 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center">
                              <Eye className="w-3.5 h-3.5 text-white" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Student Comment Note */}
                  {item.comment && (
                    <div className="mt-3 p-2.5 rounded-xl bg-[#F7F9F8] border border-[#e1ede7] text-xs text-[#557067] italic line-clamp-2">
                      &quot;{item.comment}&quot;
                    </div>
                  )}

                  {/* Grade Status Pill */}
                  <div className="mt-3">
                    {isGraded && item.score != null ? (
                      <div className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                        isPassed !== false
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}>
                        <span className="font-bold flex items-center gap-1.5">
                          {isPassed !== false ? <CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> : <AlertCircle className="w-3.5 h-3.5 text-rose-600" />}
                          Score: {item.score} / {maxMarks} Marks ({Math.round(((item.score || 0) / maxMarks) * 100)}%)
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border">
                          {isPassed == null ? 'GRADED' : isPassed ? 'PASSED ✅' : 'RETEST ⚠️'}
                        </span>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs flex items-center justify-between text-blue-900">
                        <span className="font-bold flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-blue-600" />
                          Pending Teacher Evaluation
                        </span>
                        <span className="text-[10px] font-bold text-blue-700">Max {maxMarks}M</span>
                      </div>
                    )}
                  </div>

                  {/* Teacher Feedback snippet if available */}
                  {item.feedback && isGraded && (
                    <div className="mt-2.5 p-2 rounded-lg bg-emerald-50/50 border border-emerald-100 text-[11px] text-emerald-900 italic">
                      <strong>Remarks:</strong> &quot;{item.feedback}&quot;
                    </div>
                  )}
                </div>

                {/* Bottom Action Footer */}
                <div className="pt-3.5 mt-4 border-t border-[#e1ede7] flex items-center justify-between gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Eye className="w-3.5 h-3.5 text-emerald-600" />}
                    onClick={() => setPreviewSubmission(item)}
                    className="text-xs"
                  >
                    Preview
                  </Button>

                  {role === 'teacher' && (
                    <Button
                      variant={isGraded ? 'outline' : 'primary'}
                      size="sm"
                      onClick={() => handleOpenGradeModal(item)}
                      icon={<FileCheck2 className="w-3.5 h-3.5" />}
                      className="text-xs font-bold"
                    >
                      {isGraded ? 'Edit Marks' : 'Grade Submission'}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={<FileText className="w-8 h-8 text-[#14B866]" />}
          title="No Submissions Found"
          description="No student coursework matches your search or filter parameter."
          actionLabel="Reset Search & Filters"
          onAction={() => {
            setSearchParams({});
            setSearchTerm('');
            setFilter('all');
          }}
        />
      )}
          </>}
      </>
      )}

      {/* TEACHER MARKING MODAL */}
      <Modal
        isOpen={!!gradingSubmission}
        onClose={() => setGradingSubmission(null)}
        title="Grade Student Coursework"
        description={`Evaluating submission by ${gradingSubmission?.studentName} for "${gradingSubmission?.assignmentTitle}".`}
      >
        {errorBanner}
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[#F7F9F8] border border-[#e1ede7] flex items-center justify-between text-xs">
            <span className="text-[#557067]">Attached Solution Script:</span>
            <button
              type="button"
              onClick={() => gradingSubmission && handleDownloadFile(gradingSubmission)}
              className="font-bold text-[#142D27] hover:text-[#14B866] flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-4 h-4 text-[#14B866]" />
              {gradingSubmission?.fileName || 'solution.pdf'}
              <Download className="w-3.5 h-3.5 text-zinc-400" />
            </button>
          </div>

          {/* Solution Sheet Visual Preview Box */}
          {gradingSubmission?.pageThumbnails && gradingSubmission.pageThumbnails.length > 0 ? (
            <div className="p-3 rounded-2xl bg-[#F7F9F8] border border-[#e1ede7] space-y-2">
              <span className="text-xs font-bold text-[#142D27] block">
                📸 Attached Handwritten Sheets ({gradingSubmission.pageThumbnails.length} Pages):
              </span>
              <div className="grid grid-cols-3 gap-2">
                {gradingSubmission.pageThumbnails.map((thumb, idx) => (
                  <div
                    key={idx}
                    onClick={() => setZoomImageUrl(thumb)}
                    className="relative aspect-[3/4] rounded-xl overflow-hidden border border-[#e1ede7] bg-white cursor-pointer hover:border-emerald-400"
                  >
                    <img src={thumb} alt={`Page ${idx + 1}`} className="w-full h-full object-cover" />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-zinc-900/75 text-white text-[9px] font-bold">
                      Page {idx + 1}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-[#F7F9F8] border border-[#e1ede7] text-[#142D27] space-y-1 text-xs">
              <span className="font-semibold text-emerald-700 flex items-center gap-1.5">
                📄 Student Solution Document
              </span>
              <p className="text-[#557067] italic">
                {gradingSubmission?.comment || 'Solution uploaded by student.'}
              </p>
            </div>
          )}

          {/* Marks Awarded & Live Progress Bar */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#142D27]">
                Award Marks (out of {gradingSubmission?.maxScore || 30}):
              </label>
              <span className="text-xs font-bold text-emerald-700">
                {gradeInput ? `${gradeInput} / ${gradingSubmission?.maxScore || 30}` : 'Enter score'}
              </span>
            </div>
            <input
              type="number"
              min={0}
              max={gradingSubmission?.maxScore || 30}
              value={gradeInput}
              onChange={(e) => setGradeInput(e.target.value)}
              placeholder="e.g. 27"
              className="w-full px-3.5 py-2.5 text-sm font-bold rounded-xl border border-zinc-300 focus:outline-none focus:border-emerald-600 bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-800 mb-1">
              Teacher Evaluation &amp; Feedback
            </label>
            <textarea
              rows={2}
              value={feedbackInput}
              onChange={(e) => setFeedbackInput(e.target.value)}
              placeholder="Good step-by-step working. Verified by Ahmad Sir..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-200 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="pt-3 border-t border-[#e1ede7] flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setGradingSubmission(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isGradingSaving}
              loadingText="Certifying Grade..."
              onClick={handleSaveGrade}
            >
              Certify &amp; Release Grade
            </Button>
          </div>
        </div>
      </Modal>

      {/* DOCUMENT PREVIEW MODAL */}
      <Modal
        isOpen={!!previewSubmission}
        onClose={() => setPreviewSubmission(null)}
        title={previewSubmission ? `Preview: ${previewSubmission.fileName}` : 'Preview Document'}
        description={`Submitted by ${previewSubmission?.studentName} &bull; ${previewSubmission?.assignmentTitle}`}
      >
        {errorBanner}
        <div className="space-y-4">
          {previewSubmission?.pageThumbnails && previewSubmission.pageThumbnails.length > 0 ? (
            <div className="space-y-3">
              <span className="text-xs font-bold text-[#142D27]">
                Captured Answer Sheets ({previewSubmission.pageThumbnails.length} Pages):
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[50vh] overflow-y-auto p-1">
                {previewSubmission.pageThumbnails.map((thumb, idx) => (
                  <div
                    key={idx}
                    onClick={() => setZoomImageUrl(thumb)}
                    className="relative aspect-[3/4] rounded-xl overflow-hidden border border-[#e1ede7] bg-white cursor-pointer hover:border-emerald-400 group/item"
                  >
                    <img src={thumb} alt={`Page ${idx + 1}`} className="w-full h-full object-cover" />
                    <span className="absolute bottom-1 left-1 px-2 py-0.5 rounded bg-zinc-900/75 text-white text-[10px] font-bold">
                      Page {idx + 1}
                    </span>
                    <div className="absolute inset-0 bg-zinc-900/35 opacity-0 group-hover/item:opacity-100 transition-opacity flex items-center justify-center">
                      <Maximize2 className="w-4 h-4 text-white" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="min-h-[200px] p-4 rounded-2xl bg-[#F7F9F8] border border-[#e1ede7] flex flex-col items-center justify-center text-center">
              <FileText className="w-12 h-12 text-[#14B866] mb-3" />
              <h4 className="text-sm font-bold text-[#142D27]">{previewSubmission?.fileName}</h4>
              <p className="text-xs text-[#557067] mt-1 max-w-sm">
                Document verified on private storage.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button
              variant="outline"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={() => previewSubmission && handleDownloadFile(previewSubmission)}
            >
              Download Solution Script
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                const sub = previewSubmission;
                setPreviewSubmission(null);
                if (sub) handleOpenGradeModal(sub);
              }}
            >
              Proceed to Grade
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={!!onlineGradingAttempt}
        onClose={() => setOnlineGradingAttempt(null)}
        title={`Mark test: ${onlineGradingAttempt?.studentName || ''}`}
        description={onlineGradingAttempt?.testTitle}
      >
        {errorBanner}
        {onlineGradingAttempt && (() => {
          const test = onlineTests.find((item) => item.id === onlineGradingAttempt.testId);
          return <div className="space-y-3">
            <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
              {(onlineGradingAttempt.answers || []).map((answer, index) => {
                const question = test?.questions?.find((item) => item.id === answer.questionId);
                const answerText = answer.textAnswer || question?.options?.find((option) => option.id === answer.selectedOptionId)?.optionText || (answer.fileUrl ? 'File answer submitted' : 'No answer');
                return <div key={answer.questionId} className="rounded-xl border border-[#e1ede7] p-3">
                  <p className="text-xs font-bold text-[#142D27]">{index + 1}. {question?.questionText || 'Test question'}</p>
                  <p className="mt-2 whitespace-pre-wrap text-xs text-[#557067]">Student answer: {answerText}</p>
                  {answer.fileUrl?.split(';').filter(Boolean).map((path,i) =>
                    <button type="button" key={path} onClick={()=>openAttachment(path)} className="mr-3 py-2 text-sm text-emerald-800 underline">Open sheet {i+1}</button>
                  )}
                  <label className="mt-3 block text-xs font-semibold text-zinc-700">Marks (out of {question?.marks || 0})</label>
                  <input type="number" min="0" max={question?.marks || 0} value={onlineAnswerMarks[answer.questionId] ?? '0'} onChange={(event) => setOnlineAnswerMarks((current) => ({ ...current, [answer.questionId]: event.target.value }))} className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm" />
                </div>;
              })}
            </div>
            <label className="block text-xs font-semibold text-zinc-700">Overall feedback</label>
            <textarea rows={2} value={feedbackInput} onChange={(event) => setFeedbackInput(event.target.value)} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs" placeholder="Feedback for the student" />
            <div className="flex justify-end gap-2 border-t border-[#e1ede7] pt-3">
              <Button variant="outline" size="sm" onClick={() => setOnlineGradingAttempt(null)}>Cancel</Button>
              <Button variant="primary" size="sm" isLoading={isGradingSaving} loadingText="Saving marks..." onClick={handleGradeOnlineAttempt}>Save marks &amp; notify student</Button>
            </div>
          </div>;
        })()}
      </Modal>

      <Modal
        isOpen={isBulkGradeOpen}
        onClose={() => setIsBulkGradeOpen(false)}
        title="Grade Multiple Student Submissions"
        description="Enter a separate mark and optional feedback for each selected student."
      >
        {errorBanner}
        <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          {selectedSubmissionIds.map((id) => {
            const submission = submissions.find((item) => item.id === id);
            if (!submission) return null;
            const grade = bulkGrades[id] || { score: '', feedback: '' };
            return <div key={id} className="rounded-xl border border-[#e1ede7] p-3">
              <div className="mb-2 flex flex-wrap justify-between gap-1"><span className="text-sm font-bold text-[#142D27]">{submission.studentName}</span><span className="text-xs text-[#557067]">{submission.assignmentTitle} · /{submission.maxScore || 30}</span></div>
              {submission.studentEmail && <p className="mb-2 text-xs text-[#557067]">Result notice for {submission.studentEmail}</p>}
              <label className="mb-2 block text-xs font-semibold text-zinc-700">Marks</label>
              <input type="number" min="0" max={submission.maxScore || 30} value={grade.score} onChange={(event) => setBulkGrades((current) => ({ ...current, [id]: { ...grade, score: event.target.value } }))} className="mb-3 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm" />
              <label className="mb-2 block text-xs font-semibold text-zinc-700">Feedback</label>
              <textarea rows={2} value={grade.feedback} onChange={(event) => setBulkGrades((current) => ({ ...current, [id]: { ...grade, feedback: event.target.value } }))} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs" placeholder="Optional note for the student" />
            </div>;
          })}
        </div>
        <div className="mt-4 flex justify-end gap-2 border-t border-[#e1ede7] pt-3">
          <Button variant="outline" size="sm" onClick={() => setIsBulkGradeOpen(false)}>Cancel</Button>
          <Button variant="primary" size="sm" isLoading={isGradingSaving} loadingText="Grading submissions..." onClick={handleBulkGrade}>Save all marks &amp; notify students</Button>
        </div>
      </Modal>

      {/* FULL-IMAGE ZOOM MODAL */}
      {zoomImageUrl && (
        <Modal
          isOpen={!!zoomImageUrl}
          onClose={() => setZoomImageUrl(null)}
          title="Zoom Handwritten Answer Page"
        >
          <div className="p-2 text-center">
            <div className="max-h-[70vh] overflow-auto rounded-2xl bg-zinc-950 flex items-center justify-center p-2">
              <img
                src={zoomImageUrl}
                alt="Zoomed handwritten answer page"
                className="max-h-[65vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
