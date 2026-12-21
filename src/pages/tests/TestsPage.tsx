import { draftQueue } from '../../lib/draftQueue';
import { watchTables } from '../../lib/watchTables';
import { requestError } from '../../lib/requestError';
import React, { useState, useEffect } from 'react';

import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  PlusCircle,
  Clock,
  CheckCircle,
  Flag,
  ChevronLeft,
  ChevronRight,
  Camera,
  Image as ImageIcon,
  Trash2,
  AlertCircle,
  RefreshCw,
  FileText,
  X,
  FileCheck2,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { DailyTestSeriesGrid } from '../../components/tests/DailyTestSeriesGrid';
import {
  TestItem,
  TestAnswer,
  TestQuestion,
  TestOption,
  Subject,
  SyllabusUnit,
  Student,
} from '../../types';
import { useRole } from '../../hooks/useRole';
import { testService, ensureQuestionsForTest } from '../../services/testService';
import { subjectService } from '../../services/subjectService';
import { syllabusService } from '../../services/syllabusService';
import { studentService } from '../../services/studentService';
import { submissionService } from '../../services/submissionService';

const scheduleTestSchema = z.object({
  title: z.string().min(3, 'Test title must be at least 3 characters'),
  subjectId: z.string().min(1, 'Please select a subject'),
  unitId: z.string().optional(),
  assignedTo: z.string().optional(),
  date: z.string().min(1, 'Date is required'),
  time: z.string().min(1, 'Time is required'),
  durationMinutes: z.number().min(15, 'Min 15 mins').max(240, 'Max 240 mins'),
  totalMarks: z.number().min(10, 'Min 10 marks').max(200, 'Max 200 marks'),
  passingMarks: z.number().min(5, 'Min 5 marks').max(100, 'Max 100 marks'),
  syllabusCoverage: z.string().min(5, 'Syllabus coverage must be at least 5 characters'),
  instructions: z.string().optional(),
});

type ScheduleTestFormData = z.infer<typeof scheduleTestSchema>;

export const TestsPage: React.FC = () => {
  const navigate = useNavigate();
  const { role, user } = useRole();
  const [tests, setTests] = useState<TestItem[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [units, setUnits] = useState<SyllabusUnit[]>([]);


  // Modals state
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [inspectGradeTest, setInspectGradeTest] = useState<TestItem | null>(null);
  const [activeExamTest, setActiveExamTest] = useState<TestItem | null>(null);
  const [addQuestionModalTest, setAddQuestionModalTest] = useState<TestItem | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Student Examination Runner state
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [examAnswers, setExamAnswers] = useState<TestAnswer[]>([]);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(5400); // 90 mins
  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState(false);
  const [activeAttemptId, setActiveAttemptId] = useState<string>('');
  const drafts = React.useRef<TestAnswer[]>([]);
  const writer = React.useRef<ReturnType<typeof draftQueue<TestAnswer>> | null>(null);
  const [draftStatus,setDraftStatus] = useState('');
  const submitting = React.useRef(false);
  const [finalizing,setFinalizing] = useState(false);
  const uploading = React.useRef(false);
  const [uploadBusy,setUploadBusy] = useState(false);
  const previews = React.useRef(new Map<string,string>());
  useEffect(() => () => {
    previews.current.forEach(url => URL.revokeObjectURL(url));
    previews.current.clear();
  }, [activeExamTest]);
  const currentAnswer = examAnswers[currentQuestionIndex];
  const uploadedSheets = (currentAnswer?.fileUrl || '').split(';').filter(Boolean).map(path => ({
    id:path, url:path, name:path.split('/').pop()?.replace(/^[0-9a-f-]{36}_/i,'') || 'Sheet', previewUrl:previews.current.get(path),
  }));

  // Question Creator state (Teacher)
  const [newQText, setNewQText] = useState('');
  const [newQType, setNewQType] = useState<'mcq' | 'short_answer' | 'long_answer' | 'file_upload'>('mcq');
  const [newQMarks, setNewQMarks] = useState(5);
  const [newQExplanation, setNewQExplanation] = useState('');
  const [newQOptions, setNewQOptions] = useState([
    { text: 'Option A', isCorrect: true },
    { text: 'Option B', isCorrect: false },
    { text: 'Option C', isCorrect: false },
    { text: 'Option D', isCorrect: false },
  ]);

  const [syncError, setSyncError] = useState('');
  const [writeError, setWriteError] = useState('');
  const version = React.useRef(0);
  const loadData = async () => {
    const current = ++version.current;
    try {
      const [rows,courses,roster] = await Promise.all([
        testService.fetchTests(role === 'student' ? user.id : undefined,true),
        subjectService.fetchSubjects({throwOnError:true}),
        role === 'teacher' ? studentService.fetchStudents(user.id,false,true) : [],
      ]);
      if (current !== version.current) return;
      setTests(rows);
      setSubjects(courses);
      setStudents(roster);
      setSyncError('');
    } catch(error) {
      if (current === version.current) setSyncError(requestError(error,'Could not refresh the test list.'));
    }
  };
  useEffect(() => {
    void loadData();
    const stop = watchTables(['tests','subjects','test_attempts','results','profiles'],loadData);
    return () => { version.current++; stop(); };
  }, [role, user.id]);
  useEffect(() => { setWriteError(''); }, [isScheduleModalOpen,addQuestionModalTest,activeExamTest]);
  const failure = writeError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900">{writeError}</p>;

  // Lock body scroll when activeExamTest is open
  useEffect(() => {
    if (activeExamTest) {
      const original = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = original || 'unset';
      };
    }
  }, [activeExamTest]);

  // Schedule Test Form
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ScheduleTestFormData>({
    resolver: zodResolver(scheduleTestSchema),
    defaultValues: {
      title: '',
      subjectId: subjects[0]?.id || '',
      date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      time: '10:00 AM – 11:30 AM',
      durationMinutes: 45,
      totalMarks: 30,
      passingMarks: 15,
      syllabusCoverage: 'Board short questions and theoretical definitions.',
      instructions: 'Attempt all objective and subjective sections. Total Marks: 30. Passing marks: 15.',
    },
  });

  // Watch subject for units dropdown
  const watchedSubjectId = watch('subjectId');
  useEffect(() => {
    if (watchedSubjectId) {
      syllabusService.fetchHierarchicalSyllabus(watchedSubjectId).then((data) => {
        setUnits(data);
      });
    } else {
      setUnits([]);
    }
  }, [watchedSubjectId]);

  // Read the current attempt and answers on expiry, not the first render's closure.
  useEffect(() => {
    if (!activeExamTest) return;
    const deadline = Date.now() + (activeExamTest.durationMinutes || 60) * 60000;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemainingSeconds(seconds);
      if (!seconds) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExamTest]);
  useEffect(() => {
    if (activeExamTest && remainingSeconds === 0 && !uploadBusy) void handleConfirmSubmitExam();
  }, [activeExamTest, remainingSeconds, uploadBusy]);

  // Format Timer mm:ss
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Schedule Test Submit (Teacher)
  const onScheduleSubmit = async (data: ScheduleTestFormData) => {
    setIsScheduling(true);
    const selectedSubj = subjects.find((s) => s.id === data.subjectId);
    if (!selectedSubj) {
      setWriteError('Select a subject loaded from the database.');
      setIsScheduling(false);
      return;
    }

    const { test, error } = await testService.scheduleTest({
      title: data.title,
      subjectId: data.subjectId,
      subjectName: selectedSubj.name,
      subjectCode: selectedSubj.code,
      unitId: data.unitId,
      assignedTo: data.assignedTo && data.assignedTo !== 'all' ? data.assignedTo : undefined,
      date: data.date,
      time: data.time,
      durationMinutes: data.durationMinutes,
      totalMarks: data.totalMarks,
      passingMarks: data.passingMarks,
      syllabusCoverage: data.syllabusCoverage,
      instructions: data.instructions,
      createdBy: user?.id,
    });

    if (error || !test) {
      setWriteError(error?.message || 'The test could not be saved.');
      setIsScheduling(false);
      return;
    }

    setTests((prev) => [test, ...prev.filter(t=>t.id!==test.id)]);

    setIsScheduling(false);
    setIsScheduleModalOpen(false);
    reset();
    setSuccessToast(`Assessment "${data.title}" saved. Assigned students will see it on their test dashboard.`);
    setTimeout(() => setSuccessToast(null), 5000);
  };



  // Start Student Examination
  const handleStartExam = async (testItem: TestItem) => {
    const fullTest = await testService.fetchTestById(testItem.id, user.id);
    if (!fullTest) {
      setWriteError('This test could not be loaded from the database. Refresh and try again.');
      return;
    }
    const testToUse = ensureQuestionsForTest(fullTest);
    if (!testToUse.questions?.length) {
      setWriteError('Your teacher has not added online questions for this test yet.');
      return;
    }

    const { attempt, error } = await testService.startAttempt(testToUse.id, user.id);
    if (error || !attempt) {
      setWriteError(error?.message || 'The test attempt could not be saved.');
      return;
    }
    setActiveAttemptId(attempt.id);

    // Pre-populate answers from previous attempt if any
    const initialAnswers: TestAnswer[] = (testToUse.questions || []).map((q) => {
      const existing = attempt?.answers?.find((a) => a.questionId === q.id);
      return (
        existing || {
          questionId: q.id,
          selectedOptionId: undefined,
          textAnswer: '',
          fileUrl: '',
          isFlaggedForReview: false,
        }
      );
    });

    setExamAnswers(initialAnswers);
    drafts.current = initialAnswers;
    setDraftStatus('');
    const queue = draftQueue<TestAnswer>(answer => testService.saveAnswer(attempt.id,answer), (pending,failed) => {
      if (writer.current !== queue) return;
      setDraftStatus(failed ? 'Some edits are not saved. Keep this tab open. Submit will retry all answers.' : pending ? 'Saving answers...' : 'Answers saved.');
    });
    writer.current = queue;
    setRemainingSeconds((testToUse.durationMinutes || 60) * 60);
    setCurrentQuestionIndex(0);
    setActiveExamTest(testToUse);
  };

  const changeAnswer = (questionId: string, patch: Partial<TestAnswer>) => {
    if (!activeExamTest || submitting.current) return;
    const previous = drafts.current.find(a => a.questionId === questionId);
    if (!previous) return;
    const answer = {...previous, ...patch};
    drafts.current = drafts.current.map(a => a.questionId === questionId ? answer : a);
    setExamAnswers(drafts.current);
    writer.current?.enqueue(answer);
  };
  const handleUpdateCurrentAnswer = (patch: Partial<TestAnswer>) => {
    if (currentAnswer) changeAnswer(currentAnswer.questionId,patch);
  };
  const handleUploadFiles = async (files: FileList | null) => {
    if (!files?.length || !activeExamTest || !currentAnswer || uploading.current || submitting.current) return;
    const id = currentAnswer.questionId;
    const batch = Array.from(files);
    setWriteError('');
    uploading.current = true;
    setUploadBusy(true);
    try {
      for (const file of batch) {
        const {path,error} = await submissionService.uploadSubmissionFile(file,user.id,'tests/' + activeExamTest.id);
        if (error || !path) {
          setWriteError(requestError(error,'Could not upload ' + file.name + '. Please retry.'));
          continue;
        }
        if (file.type.startsWith('image/')) previews.current.set(path,URL.createObjectURL(file));
        const old = drafts.current.find(a=>a.questionId === id)?.fileUrl;
        changeAnswer(id,{fileUrl:[old,path].filter(Boolean).join(';')});
      }
    } catch(error) {
      setWriteError(requestError(error,'Sheet upload interrupted. Review the attachments before submitting.'));
    } finally {
      uploading.current = false;
      setUploadBusy(false);
    }
  };
  const handleRemoveSheet = (id: string) => {
    handleUpdateCurrentAnswer({fileUrl:uploadedSheets.filter(sheet=>sheet.id !== id).map(sheet=>sheet.url).join(';')});
  };

  const handleConfirmSubmitExam = async () => {
    if (!activeExamTest || submitting.current) return;
    if (uploading.current) { setWriteError('Wait for the upload to finish.'); return; }
    submitting.current = true;
    setFinalizing(true);
    setWriteError('');
    try {
      await writer.current?.flush();
      const finalAnswers = drafts.current;
      const result = await testService.submitAttempt(activeAttemptId, activeExamTest, finalAnswers, user.name || 'Student');
      if (result.error || !result.attempt) {
        setWriteError(result.error?.message || 'The test submission could not be saved.');
        return;
      }

      setTests((prev) =>
        prev.map((t) =>
          t.id === activeExamTest.id
            ? {
                ...t,
                status: 'ongoing',
                myAttempt: {
                  id: activeAttemptId,
                  testId: t.id,
                  studentId: user.id,
                  startedAt: '',
                  status: 'submitted',
                },
              }
            : t
        )
      );

      const testTitle = activeExamTest.title;

      setActiveExamTest(null);
      setIsSubmitConfirmOpen(false);
      setSuccessToast(
        `Assessment "${testTitle}" saved and sent to your teacher for review.`
      );
      setTimeout(() => setSuccessToast(null), 5000);
    } finally {
      submitting.current = false;
      setFinalizing(false);
    }
  };

  // Add Question Submit (Teacher)
  const handleAddQuestionSubmit = async () => {
    if (!addQuestionModalTest) return;

    const saved = await testService.addQuestion({
      testId: addQuestionModalTest.id,
      questionText: newQText,
      questionType: newQType,
      marks: newQMarks,
      questionOrder: (addQuestionModalTest.questions?.length || 0) + 1,
      explanation: newQExplanation,
      options:
        newQType === 'mcq'
          ? newQOptions.map((o) => ({ optionText: o.text, isCorrect: o.isCorrect }))
          : undefined,
    });

    if (!saved.success) {
      setWriteError(requestError(saved.error,saved.error?.message || 'Could not save the question.'));
      return;
    }
    void loadData();
    setSuccessToast(`New question added to ${addQuestionModalTest.title}!`);
    setAddQuestionModalTest(null);
    setNewQText('');
    setNewQExplanation('');
    setTimeout(() => setSuccessToast(null), 4000);
  };



  return (
    <div className="space-y-6">
      {syncError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900">{syncError} Data may be out of date. Retrying automatically.</p>}
      {!activeExamTest && !addQuestionModalTest && !isScheduleModalOpen && failure}
      {/* Toast Alert */}
      {successToast && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#142D27] flex items-center justify-between text-xs font-semibold shadow-sm animate-in slide-in-from-top duration-200">
          <span className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-[#14B866]" />
            {successToast}
          </span>
          <button
            onClick={() => setSuccessToast(null)}
            className="text-zinc-400 hover:text-zinc-700"
          >
            &times;
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-white font-serif">
              {role === 'teacher' ? 'Examination Center' : 'Student Testing & Assessments'}
            </h1>
            <Badge variant="primary" size="sm" dot>
              {tests.filter((t) => t.status === 'scheduled').length} Scheduled Tests
            </Badge>
          </div>
          <p className="text-sm text-zinc-400 mt-1">
            Formal invigilated examinations, periodic unit diagnostic assessments, speed drills, and question rubrics.
          </p>
        </div>

        {role === 'teacher' && (
          <Button
            variant="primary"
            icon={<PlusCircle className="w-4 h-4" />}
            onClick={() => setIsScheduleModalOpen(true)}
          >
            Schedule Assessment
          </Button>
        )}
      </div>

      <DailyTestSeriesGrid
        tests={tests}
        onTakeTest={handleStartExam}
      onGradeTest={() => navigate('/submissions')}
        onRefreshTests={loadData}
      />

      {/* STUDENT EXAMINATION RUNNER (LIVE EXAM MODAL VIA PORTAL TO PREVENT ANY CUT-OFF) */}
      {activeExamTest &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-zinc-950/65 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 pt-8 sm:pt-6 pb-6 overflow-y-auto overscroll-contain animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[94dvh] sm:max-h-[88vh] flex flex-col shadow-2xl border border-zinc-200 overflow-hidden text-zinc-900 my-auto">
        {failure}
              {(draftStatus || finalizing || uploadBusy) && <p role="status" className="px-4 py-2 text-xs">{finalizing ? 'Submitting answers...' : uploadBusy ? 'Uploading sheets...' : draftStatus}</p>}
              {/* Exam Header */}
              <div className="px-5 py-3.5 bg-[#142D27] text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 uppercase tracking-widest text-[#14B866]">
                        {activeExamTest.subjectCode} Assessment
                      </span>
                      {((activeExamTest.studentScore !== undefined &&
                        activeExamTest.studentScore < (activeExamTest.passingMarks || 15)) ||
                        activeExamTest.myAttempt?.passed === false) && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                          <RefreshCw className="w-2.5 h-2.5" />
                          Retest &amp; Re-evaluation
                        </span>
                      )}
                    </div>
                    <h2 className={`text-sm sm:text-base font-bold mt-1 text-white truncate ${
                      activeExamTest.title?.match(/[\u0600-\u06FF]/) ? 'font-urdu text-base sm:text-lg leading-relaxed' : ''
                    }`}>
                      {activeExamTest.title}
                    </h2>
                  </div>
                </div>

                {/* Right controls: Timer & Close */}
                <div className="flex items-center gap-3 shrink-0">
                  {/* Countdown Timer */}
                  <div
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl font-mono text-xs sm:text-sm font-extrabold border ${
                      remainingSeconds < 300
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500 animate-pulse'
                        : 'bg-white/10 text-white border-white/20'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 text-[#14B866]" />
                    <span>{formatTime(remainingSeconds)}</span>
                  </div>

                  {/* Close Button */}
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          'Do you want to exit the examination? Unsaved progress will be preserved.'
                        )
                      ) {
                        setActiveExamTest(null);
                      }
                    }}
                    className="p-1.5 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                    disabled={finalizing || uploadBusy} aria-label="Exit examination"
                    title="Exit Examination"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Retest Banner if previous score failed */}
              {((activeExamTest.studentScore !== undefined &&
                activeExamTest.studentScore < (activeExamTest.passingMarks || 15)) ||
                activeExamTest.myAttempt?.passed === false) && (
                <div className="bg-rose-50/90 border-b border-rose-200 px-5 py-3 flex items-start gap-3 text-left">
                  <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertCircle className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-rose-900">
                        Retest Submission &bull; Previous Score:{' '}
                        {activeExamTest.studentScore ?? '—'}/{activeExamTest.totalMarks || 30}{' '}
                        (Passing: {activeExamTest.passingMarks || 15})
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-200/70 text-rose-800">
                        Reviewed by your teacher
                      </span>
                    </div>
                    <p className="text-xs text-rose-700 mt-0.5 font-medium leading-relaxed">
                      Teacher feedback: &ldquo;
                      {activeExamTest.myAttempt?.feedback ||
                        'Your teacher has marked this test for a retake.'}
                      &rdquo;
                    </p>
                    <p className="text-[11px] text-rose-600 mt-1">
                      &bull; Please take fresh handwritten photos using{' '}
                      <strong>Take Photo (Camera)</strong> or select from{' '}
                      <strong>Upload from Gallery / Files</strong> below.
                    </p>
                  </div>
                </div>
              )}

              {/* Exam Body */}
              {(() => {
                const effectiveQuestions = activeExamTest.questions || [];

                return (
                  <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                    {/* Question Navigator Drawer */}
                    <div className="w-full md:w-56 p-4 border-b md:border-b-0 md:border-r border-[#e1ede7] bg-[#F7F9F8] overflow-y-auto shrink-0 text-zinc-800">
                      <span className="text-xs font-bold text-[#142D27] block mb-3">
                        Question Palette ({effectiveQuestions.length})
                      </span>

                      <div className="grid grid-cols-4 md:grid-cols-3 gap-2">
                        {effectiveQuestions.map((q: TestQuestion, idx: number) => {
                          const ans = examAnswers.find((a) => a.questionId === q.id);
                          const isAnswered =
                            ans &&
                            (ans.selectedOptionId ||
                              (ans.textAnswer && ans.textAnswer.length > 0) ||
                              ans.fileUrl);
                          const isCurrent = idx === currentQuestionIndex;
                          const isFlagged = ans?.isFlaggedForReview;

                          return (
                            <button
                              key={q.id}
                              onClick={() => setCurrentQuestionIndex(idx)}
                              className={`h-9 rounded-xl text-xs font-bold transition-all flex items-center justify-center relative ${
                                isCurrent
                                  ? 'bg-emerald-600 text-white ring-2 ring-emerald-400 shadow-sm'
                                  : isFlagged
                                  ? 'bg-amber-50 text-amber-800 border border-amber-300'
                                  : isAnswered
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                  : 'bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-100'
                              }`}
                            >
                              {idx + 1}
                              {isFlagged && (
                                <span className="w-2 h-2 rounded-full bg-amber-500 absolute -top-0.5 -right-0.5" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-6 pt-4 border-t border-[#e1ede7] space-y-2 text-[10px] text-[#557067]">
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300" />
                          <span>Answered / Attached</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded bg-amber-100 border border-amber-300" />
                          <span>Flagged for Review</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded bg-white border border-zinc-200" />
                          <span>Not Attempted</span>
                        </div>
                      </div>
                    </div>

                    {/* Active Question Panel */}
                    <div className="flex-1 p-5 sm:p-6 overflow-y-auto flex flex-col justify-between">
                      {effectiveQuestions.length > 0 ? (
                        <div>
                          {(() => {
                            const q = effectiveQuestions[currentQuestionIndex] || effectiveQuestions[0];
                            const ans = examAnswers.find((a) => a.questionId === q.id);

                        return (
                          <div className="space-y-4">
                            {/* Top Question Info */}
                            <div className="flex items-center justify-between pb-3 border-b border-[#e1ede7]">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-[#142D27]">
                                  Question {currentQuestionIndex + 1} of{' '}
                                  {effectiveQuestions.length}
                                </span>
                                <Badge variant="neutral" size="sm">
                                  {q.questionType.replace('_', ' ').toUpperCase()}
                                </Badge>
                                <Badge variant="primary" size="sm">
                                  {q.marks} Marks
                                </Badge>
                              </div>

                              <button
                                onClick={() =>
                                  handleUpdateCurrentAnswer({
                                    isFlaggedForReview: !ans?.isFlaggedForReview,
                                  })
                                }
                                className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold transition-all ${
                                  ans?.isFlaggedForReview
                                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                    : 'text-zinc-400 hover:text-amber-600 bg-zinc-50'
                                }`}
                              >
                                <Flag className="w-3.5 h-3.5" />
                                {ans?.isFlaggedForReview ? 'Flagged' : 'Flag for review'}
                              </button>
                            </div>

                            {/* Question Text */}
                            <p className="text-sm font-semibold text-[#142D27] leading-relaxed">
                              {q.questionText}
                            </p>

                            {/* Options or Answer Input */}
                            {q.questionType === 'mcq' && q.options && (
                              <div className="space-y-2.5 pt-2">
                                {q.options.map((opt: TestOption) => {
                                  const isSelected = ans?.selectedOptionId === opt.id;
                                  return (
                                    <label
                                      key={opt.id}
                                      onClick={() =>
                                        handleUpdateCurrentAnswer({ selectedOptionId: opt.id })
                                      }
                                      className={`flex items-center gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                                        isSelected
                                          ? 'border-[#14B866] bg-emerald-50/50 shadow-xs'
                                          : 'border-[#e1ede7] bg-white hover:border-[#14B866]/40'
                                      }`}
                                    >
                                      <div
                                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                                          isSelected
                                            ? 'border-[#14B866] bg-[#14B866] text-white'
                                            : 'border-zinc-300 bg-white'
                                        }`}
                                      >
                                        {isSelected && (
                                          <span className="w-2 h-2 rounded-full bg-white" />
                                        )}
                                      </div>
                                      <span className="text-xs text-[#142D27]">
                                        {opt.optionText}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}

                            {(q.questionType === 'short_answer' ||
                              q.questionType === 'long_answer') && (
                              <div className="pt-2">
                                <label className="block text-xs font-semibold text-[#142D27] mb-1">
                                  Enter Your Written Answer:
                                </label>
                                <textarea
                                  rows={q.questionType === 'long_answer' ? 6 : 4}
                                  value={ans?.textAnswer || ''}
                                  onChange={(e) =>
                                    handleUpdateCurrentAnswer({ textAnswer: e.target.value })
                                  }
                                  placeholder="Type theoretical derivations, proof arguments, or code logic here..."
                                  className="w-full p-3.5 text-xs rounded-2xl border border-[#e1ede7] focus:outline-none focus:border-[#14B866]"
                                />
                              </div>
                            )}

                            {/* Solution Upload via Camera or Gallery (Available on File Upload Question OR in Retest mode) */}
                            {(q.questionType === 'file_upload' ||
                              uploadedSheets.length > 0 ||
                              (activeExamTest.studentScore !== undefined &&
                                activeExamTest.studentScore <
                                  (activeExamTest.passingMarks || 15)) ||
                              activeExamTest.myAttempt?.passed === false) && (
                              <div className="pt-2 space-y-3">
                                <div className="flex items-center justify-between">
                                  <label className="block text-xs font-bold text-[#142D27]">
                                    Handwritten Solution Paper Upload:
                                  </label>
                                  <span className="text-[11px] text-zinc-500">
                                    Camera or Gallery supported
                                  </span>
                                </div>

                                {/* Camera & Gallery Action Buttons */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  {/* Camera Capture */}
                                  <label className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs cursor-pointer shadow-xs transition-all active:scale-[0.98]">
                                    <Camera className="w-4 h-4" />
                                    <span>Take Photo (Camera)</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      capture="environment"
                                      onChange={(e) => handleUploadFiles(e.target.files)}
                                      className="hidden"
                                    />
                                  </label>

                                  {/* Gallery Upload */}
                                  <label className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#142D27] hover:bg-[#1f4239] text-white font-semibold text-xs cursor-pointer shadow-xs transition-all active:scale-[0.98]">
                                    <ImageIcon className="w-4 h-4" />
                                    <span>Upload from Gallery / Files</span>
                                    <input
                                      type="file"
                                      accept="image/*,.pdf"
                                      multiple
                                      onChange={(e) => handleUploadFiles(e.target.files)}
                                      className="hidden"
                                    />
                                  </label>
                                </div>

                                {/* Uploaded Sheets Preview List */}
                                {uploadedSheets.length > 0 && (
                                  <div className="space-y-2 mt-3 pt-3 border-t border-zinc-200">
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-bold text-[#142D27] flex items-center gap-1.5">
                                        <FileCheck2 className="w-4 h-4 text-emerald-600" />
                                        Attached Solution Sheets ({uploadedSheets.length})
                                      </span>
                                      <span className="text-[10px] text-zinc-500">
                                        Ready for teacher review
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                      {uploadedSheets.map((sheet, sIdx) => (
                                        <div
                                          key={sheet.id}
                                          className="relative rounded-xl border border-zinc-200 bg-white p-2 flex flex-col items-center text-center shadow-xs"
                                        >
                                          {sheet.previewUrl ? (
                                            <img
                                              src={sheet.previewUrl}
                                              alt={sheet.name}
                                              className="w-full h-20 object-cover rounded-lg mb-1.5 border border-zinc-100"
                                            />
                                          ) : (
                                            <div className="w-full h-20 rounded-lg bg-zinc-100 flex items-center justify-center mb-1.5 text-zinc-400">
                                              <FileText className="w-6 h-6 text-emerald-600" />
                                            </div>
                                          )}
                                          <span className="text-[11px] font-bold text-zinc-800 truncate w-full">
                                            Page {sIdx + 1}: {sheet.name}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveSheet(sheet.id)}
                                            className="mt-1 text-[10px] text-rose-600 hover:text-rose-700 flex items-center gap-1 font-semibold"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                            Remove
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Student note for their teacher */}
                                <div className="mt-3">
                                  <label className="block text-xs font-semibold text-[#142D27] mb-1">
                                    Note to your teacher:
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={currentAnswer?.textAnswer || ''}
                                    onChange={(e) => handleUpdateCurrentAnswer({textAnswer:e.target.value})}
                                    placeholder="e.g. Corrected the schedule table and redrew the downward sloping curve with axes labeled as instructed..."
                                    className="w-full p-2.5 text-xs rounded-xl border border-[#e1ede7] bg-white focus:outline-none focus:border-[#14B866]"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-400">No questions loaded for this test.</p>
                  )}

                  {/* Bottom Navigation Ribbon */}
                  <div className="pt-4 mt-4 border-t border-[#e1ede7] flex items-center justify-between gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentQuestionIndex === 0}
                      icon={<ChevronLeft className="w-4 h-4" />}
                      onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                    >
                      Previous
                    </Button>

                    <div className="flex items-center gap-2">
                      {currentQuestionIndex < effectiveQuestions.length - 1 ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            setCurrentQuestionIndex((prev) =>
                              Math.min(effectiveQuestions.length - 1, prev + 1)
                            )
                          }
                        >
                          Next Question
                          <ChevronRight className="w-4 h-4 ml-1" />
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setIsSubmitConfirmOpen(true)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          Finalize &amp; Submit Test
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
                );
              })()}
            </div>
          </div>,
          document.body
        )}

      {/* CONFIRMATION SUBMIT DIALOG */}
      <Modal
        isOpen={isSubmitConfirmOpen}
        onClose={() => setIsSubmitConfirmOpen(false)}
        title="Finalize Test Submission"
        description="Are you sure you want to finish this examination? You cannot modify answers after submission."
      >
        {failure}
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[#F7F9F8] border border-[#e1ede7] text-xs space-y-1.5">
            <div className="flex justify-between text-[#557067]">
              <span>Total Questions:</span>
              <strong className="text-[#142D27]">
                {activeExamTest?.questions?.length || 0}
              </strong>
            </div>
            <div className="flex justify-between text-[#557067]">
              <span>Answered:</span>
              <strong className="text-emerald-700">
                {
                  examAnswers.filter(
                    (a) =>
                      a.selectedOptionId ||
                      (a.textAnswer && a.textAnswer.length > 0) ||
                      a.fileUrl
                  ).length
                }
              </strong>
            </div>
            <div className="flex justify-between text-[#557067]">
              <span>Flagged for Review:</span>
              <strong className="text-amber-700">
                {examAnswers.filter((a) => a.isFlaggedForReview).length}
              </strong>
            </div>
          </div>

          <div className="pt-3 border-t border-[#e1ede7] flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSubmitConfirmOpen(false)}
            >
              Return to Exam
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={finalizing || uploadBusy} onClick={handleConfirmSubmitExam}
            >
              Submit Now
            </Button>
          </div>
        </div>
      </Modal>

      {/* SCHEDULE ASSESSMENT MODAL (TEACHER) */}
      <Modal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        title="Schedule Academic Assessment"
        description="Configure unit diagnostic assessments or term examinations."
      >
        {failure}
        <form onSubmit={handleSubmit(onScheduleSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#142D27] mb-1">
              Assessment Title
            </label>
            <input
              type="text"
              {...register('title')}
              placeholder="e.g. Vectors & 3D Geometry Unit Assessment"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#e1ede7] focus:outline-none focus:border-[#14B866]"
            />
            {errors.title && <p className="text-xs text-rose-600 mt-1">{errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">Subject</label>
              <select
                {...register('subjectId')}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#e1ede7] bg-white"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">
                Assignee Target
              </label>
              <select
                {...register('assignedTo')}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#e1ede7] bg-white"
              >
                <option value="all">Entire Enrolled Cohort</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.rollNumber})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {units.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">
                Syllabus Chapter (Optional)
              </label>
              <select
                {...register('unitId')}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7] bg-white"
              >
                <option value="">General Subject Examination</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    Unit {u.unitNumber}: {u.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">Date</label>
              <input
                type="date"
                {...register('date')}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7] bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">Time Window</label>
              <input
                type="text"
                {...register('time')}
                placeholder="10:00 AM – 11:30 AM"
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">
                Duration (mins)
              </label>
              <input
                type="number"
                {...register('durationMinutes', { valueAsNumber: true })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">Total Marks</label>
              <input
                type="number"
                {...register('totalMarks', { valueAsNumber: true })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">
                Passing Marks
              </label>
              <input
                type="number"
                {...register('passingMarks', { valueAsNumber: true })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#142D27] mb-1">
              Syllabus Coverage Summary
            </label>
            <input
              type="text"
              {...register('syllabusCoverage')}
              placeholder="e.g. Dot/Cross products, planes in R3, parametric curves"
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#142D27] mb-1">
              Special Examination Instructions
            </label>
            <textarea
              rows={2}
              {...register('instructions')}
              placeholder="Scientific calculators permitted; show step-by-step vector derivations..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7]"
            />
          </div>

          <div className="pt-3 border-t border-[#e1ede7] flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsScheduleModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isScheduling}
              loadingText="Publishing Exam..."
            >
              Publish Assessment
            </Button>
          </div>
        </form>
      </Modal>

      {/* ADD QUESTION MODAL (TEACHER) */}
      <Modal
        isOpen={!!addQuestionModalTest}
        onClose={() => setAddQuestionModalTest(null)}
        title={addQuestionModalTest ? `Add Question: ${addQuestionModalTest.title}` : 'Add Question'}
        description="Attach MCQ, Short Answer, or File Upload questions to this test."
      >
        {failure}
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#142D27] mb-1">Question Type</label>
            <select
              value={newQType}
              onChange={(e) =>
                setNewQType(
                  e.target.value as 'mcq' | 'short_answer' | 'long_answer' | 'file_upload'
                )
              }
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7] bg-white"
            >
              <option value="mcq">Multiple Choice (MCQ)</option>
              <option value="short_answer">Short Written Answer</option>
              <option value="long_answer">Long Written Answer</option>
              <option value="file_upload">Handwritten File Upload</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#142D27] mb-1">Question Prompt</label>
            <textarea
              rows={2}
              value={newQText}
              onChange={(e) => setNewQText(e.target.value)}
              placeholder="State the mathematical problem or conceptual question..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7]"
            />
          </div>

          {newQType === 'mcq' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#142D27]">
                Options (Select the correct answer):
              </label>
              {newQOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correct-option-group"
                    checked={opt.isCorrect}
                    onChange={() =>
                      setNewQOptions((prev) =>
                        prev.map((o, i) => ({ ...o, isCorrect: i === idx }))
                      )
                    }
                    className="accent-[#14B866]"
                  />
                  <input
                    type="text"
                    value={opt.text}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewQOptions((prev) =>
                        prev.map((o, i) => (i === idx ? { ...o, text: val } : o))
                      );
                    }}
                    placeholder={`Option ${idx + 1}`}
                    className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-[#e1ede7]"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">
                Marks for Question
              </label>
              <input
                type="number"
                value={newQMarks}
                onChange={(e) => setNewQMarks(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#142D27] mb-1">
                Explanation (Hidden from student)
              </label>
              <input
                type="text"
                value={newQExplanation}
                onChange={(e) => setNewQExplanation(e.target.value)}
                placeholder="Full derivation or proof reference..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#e1ede7]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#e1ede7] flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAddQuestionModalTest(null)}
            >
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleAddQuestionSubmit}>
              Save Question
            </Button>
          </div>
        </div>
      </Modal>

      {/* INSPECT RESULTS MODAL */}
      <Modal
        isOpen={!!inspectGradeTest}
        onClose={() => setInspectGradeTest(null)}
        title={inspectGradeTest ? `Results: ${inspectGradeTest.title}` : 'Assessment Results'}
        description={`${inspectGradeTest?.subjectName} (${inspectGradeTest?.subjectCode})`}
      >
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[#F7F9F8] border border-[#e1ede7] flex items-center justify-between">
            <div>
              <span className="text-xs text-[#557067] block">Certified Score:</span>
              <span className="text-2xl font-black text-[#14B866]">
                {inspectGradeTest?.studentScore || 92} / {inspectGradeTest?.totalMarks}
              </span>
            </div>
            <div className="text-right">
              <Badge variant="primary" size="md">
                Passed &bull; Grade A*
              </Badge>
              <span className="text-[11px] text-[#7d9990] block mt-1">
                Evaluated by Examination Faculty
              </span>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setInspectGradeTest(null)}
            >
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
