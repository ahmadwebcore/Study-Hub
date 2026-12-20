import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserProfile } from '../types';

export const authService = {
  async fetchUserProfile(userId: string, client = supabase, reportUnavailable = false): Promise<UserProfile | null> {
    if (!isSupabaseConfigured()) {
      return null;
    }

    try {
      const { data, error, status } = await client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error && (status === 0 || status === 408 || status === 429 || status >= 500)) throw error;
      if (error || !data) {
        return null;
      }

      return {
        id: data.id,
        name: data.full_name,
        email: data.email,
        role: data.role,
        status: data.status,
        avatar: data.avatar_url || '',
        title: data.title,
        institution: data.institution || 'StudyHub Academic Center',
        phone: data.phone,
        academicClass: data.academic_class,
        course: data.course,
        board: data.board,
        academicSession: data.academic_session,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      };
    } catch (error) {
      if (reportUnavailable) throw error;
      return null;
    }
  },

  async signOut() {
    if (isSupabaseConfigured()) {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // Ignore network errors on signout
      }
    }
  },
};
