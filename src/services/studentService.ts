import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Student, StudentInvitation } from '../types';

export const studentService = {
  async fetchStudents(teacherId?: string): Promise<Student[]> {
    if (!isSupabaseConfigured()) return [];

    try {
      let query = supabase
        .from('profiles')
        .select('*, student_subjects(subject_id, subjects(name))')
        .eq('role', 'student')
        .order('created_at', { ascending: false });

      if (teacherId) query = query.eq('teacher_id', teacherId);
      const { data, error } = await query;

      if (error) throw error;
      if (!data) return [];

      const resultsByStudent = new Map<string, number[]>();
      if (data.length > 0) {
        const { data: resultRows, error: resultError } = await supabase
          .from('results')
          .select('student_id, score, max_score, percentage')
          .in('student_id', data.map((item) => item.id));
        if (resultError) {
          console.error('Unable to load linked student marks:', resultError.message);
        } else {
          (resultRows || []).forEach((result) => {
            const maxScore = Number(result.max_score) || 0;
            const percentage = result.percentage == null
              ? (maxScore > 0 ? Number(result.score) / maxScore * 100 : 0)
              : Number(result.percentage);
            const scores = resultsByStudent.get(result.student_id) || [];
            scores.push(percentage);
            resultsByStudent.set(result.student_id, scores);
          });
        }
      }

      return data.map((item) => {
        const assignedSubjects = (item.student_subjects || [])
          .map((ss: any) => ss.subjects?.name)
          .filter(Boolean);

        const assignedSubjectIds = (item.student_subjects || [])
          .map((ss: any) => ss.subject_id)
          .filter(Boolean);

        const studentScores = resultsByStudent.get(item.id) || [];
        return {
          id: item.id,
          name: item.full_name,
          email: item.email,
          avatar:
            item.avatar_url ||
            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=256&auto=format&fit=crop',
          grade: item.academic_class || 'Not set',
          enrolledSubjects: assignedSubjects,
          assignedSubjectIds,
          overallPerformance: studentScores.length
            ? Math.round(studentScores.reduce((total, score) => total + score, 0) / studentScores.length)
            : 0,
          gradedTestsCount: studentScores.length,
          attendanceRate: 0,
          pendingAssignmentsCount: 0,
          upcomingTestsCount: 0,
          lastActive: 'Not available',
          status: (item.status as 'active' | 'inactive') || 'active',
          rollNumber: item.roll_number || '',
          enrolledAt: item.enrolled_at ? new Date(item.enrolled_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '',
          academicClass: item.academic_class || '',
          course: item.course || '',
          board: item.board || '',
          academicSession: item.academic_session || '',
        };
      });
    } catch (error) {
      console.error('Unable to load connected student profiles:', error);
      return [];
    }
  },

  async updateStudent(studentId: string, updates: {
    fullName?: string;
    academicClass?: string;
    course?: string;
    board?: string;
    rollNumber?: string;
    academicSession?: string;
    status?: 'active' | 'inactive';
  }): Promise<{ success: boolean; error: Error | null }> {
    if (!isSupabaseConfigured()) return { success: false, error: new Error('Supabase is not configured.') };

    const payload: Record<string, any> = {};
    if (updates.fullName !== undefined) payload.full_name = updates.fullName;
    if (updates.academicClass !== undefined) payload.academic_class = updates.academicClass;
    if (updates.course !== undefined) payload.course = updates.course;
    if (updates.board !== undefined) payload.board = updates.board;
    if (updates.rollNumber !== undefined) payload.roll_number = updates.rollNumber;
    if (updates.academicSession !== undefined) payload.academic_session = updates.academicSession;
    if (updates.status !== undefined) payload.status = updates.status;
    payload.updated_at = new Date().toISOString();

    const { error } = await supabase.from('profiles').update(payload).eq('id', studentId);
    if (error) {
      return { success: false, error: new Error(error.message) };
    }
    return { success: true, error: null };
  },

  async toggleStudentStatus(studentId: string, currentStatus: 'active' | 'inactive'): Promise<{ newStatus: 'active' | 'inactive'; error: Error | null }> {
    const nextStatus = currentStatus === 'active' ? 'inactive' : 'active';
    if (!isSupabaseConfigured()) return { newStatus: currentStatus, error: new Error('Supabase is not configured.') };

    const { error } = await supabase
      .from('profiles')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', studentId);

    if (error) {
      return { newStatus: currentStatus, error: new Error(error.message) };
    }
    return { newStatus: nextStatus, error: null };
  },

  async assignSubjectsToStudent(studentId: string, subjectIds: string[]): Promise<{ success: boolean; error: Error | null }> {
    if (!isSupabaseConfigured()) return { success: false, error: new Error('Supabase is not configured.') };

    try {
      // 1. Remove existing student subjects
      await supabase.from('student_subjects').delete().eq('student_id', studentId);

      // 2. Insert new selections
      if (subjectIds.length > 0) {
        const rows = subjectIds.map((subId) => ({
          student_id: studentId,
          subject_id: subId,
        }));
        const { error } = await supabase.from('student_subjects').insert(rows);
        if (error) throw error;
      }

      return { success: true, error: null };
    } catch (err: any) {
      return { success: false, error: new Error(err.message) };
    }
  },

  async createInvitation(
    email: string,
    invitedBy: string,
    academicClass: string = '1st Year Intermediate',
    course: string = '1st Year FA-IT (Intermediate Part 1)',
    board: string = 'BISE D.G. Khan (Dera Ghazi Khan Board)',
    academicSession: string = '2026-2027'
  ): Promise<{ invitation: StudentInvitation | null; error: Error | null }> {
    if (!isSupabaseConfigured()) {
      return { invitation: null, error: new Error('Supabase is not configured.') };
    }

    const { data, error } = await supabase
      .from('invitations')
      .insert({
        email: email.trim().toLowerCase(),
        role: 'student',
        invited_by: invitedBy,
        academic_class: academicClass,
        course,
        board,
        academic_session: academicSession,
      })
      .select()
      .single();

    if (error) {
      return { invitation: null, error: new Error(error.message) };
    }

    return {
      invitation: {
        id: data.id,
        email: data.email,
        role: data.role,
        token: data.token,
        invitedBy: data.invited_by,
        academicClass: data.academic_class,
        course: data.course,
        board: data.board,
        academicSession: data.academic_session,
        acceptedAt: data.accepted_at,
        expiresAt: data.expires_at,
        createdAt: data.created_at,
      },
      error: null,
    };
  },

  async verifyInvitation(token: string): Promise<StudentInvitation | null> {
    if (!isSupabaseConfigured()) {
      return null;
    }

    const { data, error } = await supabase
      .rpc('verify_student_invitation', { invitation_token: token.trim() })
      .maybeSingle<{
        id: string; email: string; role: 'student' | 'teacher'; token: string;
        invited_by: string; academic_class: string; course: string; board: string;
        academic_session: string; accepted_at: string | null; expires_at: string; created_at: string;
      }>();

    if (error || !data) {
      return null;
    }

    return {
      id: data.id,
      email: data.email,
      role: data.role,
      token: data.token,
      invitedBy: data.invited_by,
      academicClass: data.academic_class,
      course: data.course,
      board: data.board,
      academicSession: data.academic_session,
      acceptedAt: data.accepted_at,
      expiresAt: data.expires_at,
      createdAt: data.created_at,
    };
  },

  async deleteStudent(studentId: string): Promise<{ success: boolean; error: Error | null }> {
    if (!isSupabaseConfigured()) return { success: false, error: new Error('Supabase is not configured.') };

    try {
      await supabase.from('student_subjects').delete().eq('student_id', studentId);
      const { error } = await supabase.from('profiles').delete().eq('id', studentId);
      if (error) throw error;
      return { success: true, error: null };
    } catch (err: any) {
      return { success: false, error: new Error(err.message) };
    }
  },
};
