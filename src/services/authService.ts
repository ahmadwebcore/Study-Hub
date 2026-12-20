import { supabase, isSupabaseConfigured, newLoginClient } from '../lib/supabase';
import { UserProfile, UserRole } from '../types';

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

  /**
   * Primary credentials verification (Step 1).
   * Validates email & password strictly before presenting any 2FA challenge.
   */
  async validateCredentials(email: string, password: string, roleMode: UserRole = 'teacher', client = supabase) {
    const cleanEmail = email.trim().toLowerCase();
    if (!isSupabaseConfigured()) {
      return { valid: false, user: null, profile: null, error: new Error('Authentication is unavailable until Supabase is configured.') };
    }
    const { data, error } = await client.auth.signInWithPassword({ email: cleanEmail, password });
    if (error || !data.user) {
      return { valid: false, user: null, profile: null, error: error || new Error('Authentication failed.') };
    }
    const profile = await this.fetchUserProfile(data.user.id, client);
    const inactive = profile?.role === 'student' && profile.status === 'inactive';
    if (!profile || profile.role !== roleMode || inactive) {
      await client.auth.signOut({ scope: 'local' });
      return {
        valid: false,
        user: null,
        profile: null,
        error: new Error(inactive ? 'Your teacher has paused your access. Ask them to reactivate you in Student Access.' : profile ? 'This account does not have access to the selected dashboard.' : 'Your account profile is missing. Contact the Study Hub administrator.'),
      };
    }
    return { valid: true, user: data.user, profile, error: null };
  },

  /**
   * Complete Sign-In with validated credentials
   */
  async signInWithEmail(email: string, password: string, roleMode: UserRole = 'teacher') {
    return this.validateCredentials(email, password, roleMode);
  },

  async signUpTeacher(email: string, password: string, fullName: string) {
    if (!isSupabaseConfigured()) {
      return { user: null, profile: null, error: new Error('Teacher registration is unavailable until Supabase is configured.') };
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role: 'teacher',
        },
      },
    });

    if (error) {
      return { user: null, profile: null, error };
    }

    const profile = data.user ? await this.fetchUserProfile(data.user.id) : null;
    return { user: data.user, profile, error: null };
  },

  async signUpStudentWithInvite(email: string, password: string, token: string, fullName: string) {
    if (!isSupabaseConfigured()) {
      return { user: null, profile: null, error: new Error('Student registration is unavailable until Supabase is configured.') };
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          full_name: fullName,
          invite_token: token.trim(),
          role: 'student',
        },
      },
    });

    if (error) {
      return { user: null, profile: null, error };
    }

    // With email confirmation enabled there is no session yet, so RLS correctly
    // hides the profile. This is pending confirmation, not a failed signup.
    if (!data.session) {
      return { user: data.user, profile: null, requiresEmailConfirmation: true, error: null };
    }
    const profile = data.user ? await this.fetchUserProfile(data.user.id) : null;
    if (data.user && !profile) {
      await supabase.auth.signOut({ scope: 'local' });
      return { user: null, profile: null, error: new Error('Your student profile was not created. Confirm the Supabase signup trigger and invite migration.') };
    }
    await supabase.auth.signOut({ scope: 'local' });
    return { user: data.user, profile, requiresEmailConfirmation: false, error: null };
  },

  async signOut() {
    sessionStorage.removeItem('studyhub_pending_2fa');
    if (isSupabaseConfigured()) {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // Ignore network errors on signout
      }
    }
  },

  async resetPassword(email: string) {
    if (!isSupabaseConfigured()) {
      return { error: new Error('Password recovery is unavailable until Supabase is configured.') };
    }

    return await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
  },

  async updatePassword(newPassword: string) {
    if (!isSupabaseConfigured()) {
      return { error: new Error('Password updates are unavailable until Supabase is configured.') };
    }

    return await supabase.auth.updateUser({
      password: newPassword,
    });
  },

  /**
   * Change user password with current password verification
   */
  async changePassword(
    email: string,
    currentPass: string,
    newPass: string,
    _role: UserRole = 'teacher'
  ): Promise<{ success: boolean; error?: string }> {
    if (!isSupabaseConfigured()) return { success: false, error: 'Password updates are unavailable until Supabase is configured.' };
    if (newPass.length < 8) return { success: false, error: 'New password must be at least 8 characters long.' };
    const check = newLoginClient();
    const { data, error: verifyError } = await check.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: currentPass });
    if (verifyError || !data.user) return { success: false, error: 'Current password is incorrect.' };
    await check.auth.signOut({ scope: 'local' });
    const current = await supabase.auth.getSession();
    if (current.data.session?.user.id !== data.user.id) return { success: false, error: 'Please sign in again.' };
    const { error } = await supabase.auth.updateUser({ password: newPass });
    return error ? { success: false, error: error.message } : { success: true };
  },
};
