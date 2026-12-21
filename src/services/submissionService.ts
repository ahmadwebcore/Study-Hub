import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Submission } from '../types';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const submissionService = {
  /**
   * Fetch all submissions (or student's own)
   */
  async fetchSubmissions(strict = false): Promise<Submission[]> {
    if (!isSupabaseConfigured()) return [];

    try {
      const [assignmentResult, testPaperResult] = await Promise.all([
        supabase
        .from('submissions')
        .select('*, assignments(title, total_marks), profiles:student_id(full_name, email, avatar_url)')
        .order('submitted_at', { ascending: false }),
        supabase
          .from('test_paper_submissions')
          .select('*, tests:test_id(title, total_marks, passing_marks, subjects:subject_id(name, code)), profiles:student_id(full_name, email, avatar_url)')
          .order('submitted_at', { ascending: false }),
      ]);

      if (assignmentResult.error) throw assignmentResult.error;
      if (testPaperResult.error) {
        if (strict) throw testPaperResult.error;
        console.error('Unable to load handwritten test papers. Apply the test paper submissions migration:', testPaperResult.error.message);
      }

      const assignmentSubmissions: Submission[] = (assignmentResult.data || []).map((item) => ({
        id: item.id,
        recordType: 'assignment',
        assignmentId: item.assignment_id,
        assignmentTitle: item.assignments?.title || 'Assignment',
        studentId: item.student_id,
        studentName: item.profiles?.full_name || 'Student',
        studentEmail: item.profiles?.email || undefined,
        studentAvatar: item.profiles?.avatar_url || '',
        submittedAt: new Date(item.submitted_at).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        status: item.status,
        score: item.score == null ? undefined : Number(item.score),
        maxScore: item.assignments?.total_marks || 30,
        comment: item.comment,
        fileName: item.file_name,
        fileSize: item.file_size,
        fileUrl: item.file_url,
        feedback: item.feedback,
      }));

      const testPaperSubmissions = await Promise.all((testPaperResult.data || []).map(async (item): Promise<Submission> => {
        const pagePaths: string[] = item.page_paths || [];
        const pageThumbnails = (await Promise.all(pagePaths.map((path) => this.getSubmissionDownloadUrl(path))))
          .filter((url): url is string => Boolean(url));
        const firstName = item.page_names?.[0] || 'test-paper';
        const fileName = pagePaths.length > 1 ? `${firstName} (+${pagePaths.length - 1} pages)` : firstName;
        const totalBytes = (item.page_sizes || []).reduce((total: number, size: number) => total + Number(size || 0), 0);
        return {
          id: item.id,
          recordType: 'test_paper',
          assignmentId: item.test_id,
          assignmentTitle: item.tests?.title || 'Test submission',
          subjectName: item.tests?.subjects?.name || undefined,
          studentId: item.student_id,
          studentName: item.profiles?.full_name || 'Student',
          studentEmail: item.profiles?.email || undefined,
          studentAvatar: item.profiles?.avatar_url || '',
          submittedAt: new Date(item.submitted_at).toLocaleString(),
          status: item.status,
          score: item.score == null ? undefined : Number(item.score),
          passingMarks: item.tests?.passing_marks == null ? undefined : Number(item.tests.passing_marks),
          maxScore: Number(item.tests?.total_marks) || 30,
          comment: item.comment || undefined,
          fileName,
          fileSize: `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`,
          fileUrl: pagePaths[0],
          feedback: item.feedback || undefined,
          pageCount: pagePaths.length,
          pageThumbnails,
        };
      }));

      return [...assignmentSubmissions, ...testPaperSubmissions]
        .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
    } catch (error) {
      if (strict) throw error;
      console.error('Unable to load submissions from Supabase:', error);
      return [];
    }
  },

  /**
   * Create or update student submission (supports multi-page camera/browser uploads)
   */
  async createSubmission(params: {
    assignmentId: string;
    assignmentTitle: string;
    subjectName?: string;
    studentId: string;
    studentName: string;
    studentAvatar?: string;
    maxScore: number;
    comment?: string;
    fileName: string;
    fileSize?: string;
    fileUrl?: string;
    pageCount?: number;
    pageThumbnails?: string[];
    isRetest?: boolean;
  }): Promise<Submission> {
    if (!isSupabaseConfigured()) throw new Error('Supabase is not configured. Submission was not saved.');
    if (!UUID_PATTERN.test(params.assignmentId) || !UUID_PATTERN.test(params.studentId)) {
      throw new Error('A valid signed-in student and database assignment are required.');
    }
    if (!params.fileUrl || params.fileUrl.startsWith('#') || params.fileUrl.startsWith('mock')) {
      throw new Error('Upload a real submission file before submitting.');
    }

    const newSub: Submission = {
      id: '',
      recordType: 'assignment',
      assignmentId: params.assignmentId,
      assignmentTitle: params.assignmentTitle,
      subjectName: params.subjectName,
      studentId: params.studentId,
      studentName: params.studentName,
      studentAvatar: params.studentAvatar || '',
      submittedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: 'submitted',
      maxScore: params.maxScore || 30,
      comment: params.comment,
      fileName: params.fileName,
      fileSize: params.fileSize || '',
      fileUrl: params.fileUrl,
      pageCount: params.pageCount || 1,
      pageThumbnails: params.pageThumbnails,
      isRetest: params.isRetest || false,
    };

    const { data, error } = await supabase.from('submissions').upsert({
      assignment_id: params.assignmentId,
      student_id: params.studentId,
      file_name: params.fileName,
      file_url: params.fileUrl,
      file_size: params.fileSize,
      comment: params.comment,
      status: 'submitted',
      submitted_at: new Date().toISOString(),
    }, { onConflict: 'assignment_id,student_id' }).select('id, submitted_at').single();
    if (error) throw new Error(error.message);

    newSub.id = data.id;
    newSub.submittedAt = new Date(data.submitted_at).toLocaleString();
    window.dispatchEvent(new CustomEvent('studyhub_submissions_updated', { detail: newSub }));
    return newSub;
  },

  async createTestPaperSubmission(params: {
    testId: string;
    studentId: string;
    studentName: string;
    totalMarks: number;
    files: File[];
    previewUrls: string[];
    comment?: string;
  }): Promise<Submission> {
    if (!isSupabaseConfigured()) throw new Error('Supabase is not configured. Submission was not saved.');
    if (!UUID_PATTERN.test(params.testId) || !UUID_PATTERN.test(params.studentId)) {
      throw new Error('A valid signed-in student and database test are required.');
    }
    if (!params.files.length) throw new Error('Add at least one answer page before submitting.');

    const uploadedPaths: string[] = [];
    try {
      for (const file of params.files) {
        const { path, error } = await this.uploadSubmissionFile(file, params.studentId, `tests/${params.testId}`);
        if (error || !path) throw error || new Error(`Could not upload ${file.name}.`);
        uploadedPaths.push(path);
      }

      const { data, error } = await supabase.from('test_paper_submissions').insert({
        test_id: params.testId,
        student_id: params.studentId,
        page_paths: uploadedPaths,
        page_names: params.files.map((file) => file.name),
        page_sizes: params.files.map((file) => file.size),
        comment: params.comment?.trim() || null,
      }).select('id, submitted_at').single();
      if (error) throw new Error(error.message);

      const record: Submission = {
        id: data.id,
        recordType: 'test_paper',
        assignmentId: params.testId,
        assignmentTitle: 'Test paper',
        studentId: params.studentId,
        studentName: params.studentName,
        studentAvatar: '',
        submittedAt: new Date(data.submitted_at).toLocaleString(),
        status: 'submitted',
        maxScore: params.totalMarks,
        comment: params.comment,
        fileName: params.files.length === 1 ? params.files[0].name : `${params.files.length} answer pages`,
        fileSize: `${(params.files.reduce((total, file) => total + file.size, 0) / (1024 * 1024)).toFixed(2)} MB`,
        fileUrl: uploadedPaths[0],
        pageCount: params.files.length,
        pageThumbnails: params.previewUrls,
      };
      window.dispatchEvent(new CustomEvent('studyhub_submissions_updated', { detail: record }));
      window.dispatchEvent(new CustomEvent('studyhub_tests_updated', { detail: { testId: params.testId, status: 'submitted' } }));
      return record;
    } catch (error) {
      if (uploadedPaths.length) {
        await supabase.storage.from('student-submissions').remove(uploadedPaths);
      }
      throw error instanceof Error ? error : new Error('Test submission could not be saved.');
    }
  },

  /**
   * Upload student submission file (PDF or Images) to private storage
   */
  async uploadSubmissionFile(
    file: File,
    studentId: string,
    contextPath = 'assignments'
  ): Promise<{ path: string | null; error: Error | null }> {
    if (!isSupabaseConfigured()) {
      return { path: null, error: new Error('Supabase is not configured. The file was not uploaded.') };
    }
    if (!UUID_PATTERN.test(studentId)) return { path: null, error: new Error('A valid signed-in student is required to upload a file.') };
    if (file.size > 25 * 1024 * 1024) return { path: null, error: new Error('Each file must be smaller than 25 MB.') };

    try {
      const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const uniquePath = `${studentId}/${contextPath}/${crypto.randomUUID()}_${sanitizedName}`;

      const { data, error } = await supabase.storage
        .from('student-submissions')
        .upload(uniquePath, file, {
          cacheControl: '3600',
          upsert: true,
        });

      if (error) throw error;
      return { path: data.path, error: null };
    } catch (err: unknown) {
      return { path: null, error: err instanceof Error ? err : new Error('File upload failed') };
    }
  },

  /**
   * Get secure signed download URL for student submission
   */
  async getSubmissionDownloadUrl(filePath: string): Promise<string | null> {
    if (!isSupabaseConfigured() || !filePath || filePath.startsWith('#') || filePath.startsWith('mock')) {
      return null;
    }

    try {
      const { data, error } = await supabase.storage
        .from('student-submissions')
        .createSignedUrl(filePath, 3600);

      if (error || !data) return null;
      return data.signedUrl;
    } catch {
      return null;
    }
  },

  /**
   * Submit solution or resubmit
   */
  async submitSolution(params: {
    assignmentId: string;
    studentId: string;
    studentName: string;
    fileName: string;
    fileUrl: string;
    fileSize?: string;
    comment?: string;
  }): Promise<{ submission: Submission | null; error: Error | null }> {
    const sub = await this.createSubmission({
      assignmentId: params.assignmentId,
      assignmentTitle: 'Assignment Solution',
      studentId: params.studentId,
      studentName: params.studentName,
      fileName: params.fileName,
      fileUrl: params.fileUrl,
      fileSize: params.fileSize,
      comment: params.comment,
      maxScore: 30,
    });
    return { submission: sub, error: null };
  },

  /**
   * Teacher grades submission
   */
  async gradeSubmission(
    submissionId: string,
    score: number,
    feedback: string,
    gradedBy?: string
  ): Promise<{ success: boolean; error: Error | null }> {
    if (!isSupabaseConfigured()) return { success: false, error: new Error('Supabase is not configured. Marks were not saved.') };
    if (!UUID_PATTERN.test(submissionId)) return { success: false, error: new Error('This submission is not a saved database record.') };

    try {
      if (score < 0 || !Number.isFinite(score)) return { success: false, error: new Error('Enter a valid non-negative mark.') };

      const table = await supabase.from('test_paper_submissions')
        .select('id, test_id, student_id, tests:test_id(total_marks)')
        .eq('id', submissionId)
        .maybeSingle();
      const missingPaperTable = table.error?.code === '42P01' || table.error?.code === 'PGRST205';
      if (table.error && !missingPaperTable) return { success: false, error: new Error(table.error.message) };

      if (!table.error && table.data) {
        const relatedTest = table.data.tests as unknown as { total_marks: number } | { total_marks: number }[] | null;
        const maxScore = Number(Array.isArray(relatedTest) ? relatedTest[0]?.total_marks : relatedTest?.total_marks);
        if (!maxScore) return { success: false, error: new Error('The test marking limit could not be loaded.') };
        if (score > maxScore) return { success: false, error: new Error(`Marks cannot exceed ${maxScore}.`) };
        const { data, error } = await supabase.from('test_paper_submissions')
          .update({ score, feedback, status: 'graded', graded_at: new Date().toISOString(), graded_by: gradedBy || null })
          .eq('id', submissionId)
          .select('id')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('The database did not confirm that marks were saved.');
        window.dispatchEvent(new Event('studyhub_submissions_updated'));
        window.dispatchEvent(new Event('studyhub_tests_updated'));
        window.dispatchEvent(new Event('studyhub_certified_results_update'));
        return { success: true, error: null };
      }

      const { data, error } = await supabase.from('submissions')
        .update({ score, feedback, status: 'graded', graded_at: new Date().toISOString(), graded_by: gradedBy || null })
        .eq('id', submissionId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('The database did not confirm that marks were saved.');
      window.dispatchEvent(new Event('studyhub_submissions_updated'));
      return { success: true, error: null };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err : new Error('Failed to grade submission') };
    }
  },
};
