import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  Student,
  ResultRecord,
  Assignment,
} from '../types';

export interface AcademicAnalyticsSummary {
  overallAverage: number;
  attendanceIndex: number | null;
  submissionRate: number | null;
  syllabusCompletion: number | null;
  strongSubjects: string[];
  weakSubjects: string[];
  upcomingDeadlines: number;
}

export const reportService = {
  /**
   * Fetch aggregate academic analytics
   */
  async fetchAnalyticsSummary(studentId?: string): Promise<AcademicAnalyticsSummary> {
    const empty: AcademicAnalyticsSummary = { overallAverage: 0, attendanceIndex: null, submissionRate: null, syllabusCompletion: null, strongSubjects: [], weakSubjects: [], upcomingDeadlines: 0 };
    if (!isSupabaseConfigured()) return empty;
    let query = supabase.from('results').select('score, max_score');
    if (studentId) query = query.eq('student_id', studentId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    let assignments = supabase.from('assignments').select('id, due_date');
    if (studentId) assignments = assignments.or(`assigned_to.is.null,assigned_to.eq.${studentId}`);
    const { data: deadlines, error: deadlineError } = await assignments;
    if (deadlineError) throw new Error(deadlineError.message);
    const total = (data || []).reduce((sum, row) => sum + Number(row.max_score), 0);
    const score = (data || []).reduce((sum, row) => sum + Number(row.score), 0);
    return { ...empty, overallAverage: total ? Math.round(score / total * 100) : 0, upcomingDeadlines: (deadlines || []).filter(row => new Date(row.due_date).getTime() > Date.now()).length };
  },

  /**
   * Export Cohort Performance CSV
   */
  exportCohortCSV(students: Student[]) {
    const headers = 'Roll Number,Full Name,Class,Course,Board,Performance,Attendance,Status,Session';
    const rows = students.map(
      (s) =>
        `"${s.rollNumber || 'GSA-2026-042'}","${s.name}","${s.academicClass || '1st Year Intermediate'}","${s.course || '1st Year FA-IT'}","${s.board || 'BISE DG Khan'}","${s.overallPerformance}%","${s.attendanceRate}%","${s.status}","${s.academicSession || '2026-2027'}"`
    );
    const csv = [headers, ...rows].join('\n');
    downloadBlob(csv, 'StudyHub_Cohort_Report_2026.csv', 'text/csv;charset=utf-8;');
  },

  /**
   * Export Subject-wise Mark Sheet CSV
   */
  exportSubjectMarksCSV(results: ResultRecord[]) {
    const headers = 'Test Title,Subject Code,Subject Name,Candidate Name,Score,Max Marks,Percentage,Grade,Status,Date';
    const rows = results.map(
      (r) =>
        `"${r.testTitle}","${r.subjectCode}","${r.subjectName}","${r.studentName}",${r.score},${r.maxScore},${r.percentage || Math.round((r.score / r.maxScore) * 100)}%,"${r.grade}","${r.passed ? 'PASS' : 'RETEST'}","${r.date}"`
    );
    const csv = [headers, ...rows].join('\n');
    downloadBlob(csv, 'StudyHub_Subject_MarkSheet_2026.csv', 'text/csv;charset=utf-8;');
  },

  /**
   * Export Assignment Performance CSV
   */
  exportAssignmentsCSV(assignments: Assignment[]) {
    const headers = 'Assignment Title,Subject Code,Subject Name,Type,Due Date,Total Marks,Status,Submissions';
    const rows = assignments.map(
      (a) =>
        `"${a.title}","${a.subjectCode}","${a.subjectName}","${a.assignmentType || 'Homework'}","${a.dueDate}",${a.totalMarks},"${a.status}",${a.submissionCount || 0}`
    );
    const csv = [headers, ...rows].join('\n');
    downloadBlob(csv, 'StudyHub_Assignments_Report_2026.csv', 'text/csv;charset=utf-8;');
  },
};

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
