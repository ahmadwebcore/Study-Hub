import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { authService } from '../services/authService';
import { UserProfile, UserRole } from '../types';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  session: Session | null;
  loading: boolean;
  isConfigured: boolean;
  isDemoMode: boolean;
  signIn: (email: string, password: string, roleMode?: UserRole) => Promise<{ error: Error | null }>;
  completeTwoFactorAuth: (email: string, targetRole?: UserRole) => Promise<boolean>;
  signUpTeacher: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>;
  signUpStudentWithInvite: (email: string, password: string, token: string, fullName: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (password: string) => Promise<{ error: Error | null }>;
  toggleDemoRole: () => void;
  setRole: (role: UserRole) => void;
  switchToTeacher: () => void;
  switchToStudent: () => void;
  authenticatedRole: UserRole;
  canSwitchRole: boolean;
  updateAvatar: (avatarUrl: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function sanitizeProfile(p: UserProfile | null, fallbackRole: UserRole): UserProfile | null {
  if (!p) return null;
  const clean = { ...p };
  try {
    const emailKey = clean.email ? `studyhub_avatar_${clean.email.toLowerCase()}` : '';
    const savedEmailAvatar = emailKey ? localStorage.getItem(emailKey) : null;
    const savedTeacherAvatar = localStorage.getItem('studyhub_custom_avatar_ahmad');
    const savedStudentAvatar = localStorage.getItem('studyhub_custom_avatar_henza') || localStorage.getItem('studyhub_custom_avatar_student');

    if (savedEmailAvatar) {
      clean.avatar = savedEmailAvatar;
    } else if (fallbackRole === 'teacher' && savedTeacherAvatar) {
      clean.avatar = savedTeacherAvatar;
    } else if (fallbackRole === 'student' && savedStudentAvatar) {
      clean.avatar = savedStudentAvatar;
    }
  } catch {}

  return clean;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [user, setUser] = useState<User | null>(null);

  const [session, setSession] = useState<Session | null>(null);

  const [authenticatedRole, setAuthenticatedRole] = useState<UserRole>('teacher');
  const configured = isSupabaseConfigured();
  const canSwitchRole = configured && !!user && profile?.role === 'teacher';

  const [demoRole, setDemoRole] = useState<UserRole>(() => {
    try {
      const savedRole = localStorage.getItem('studyhub_active_role');
      if (savedRole === 'student' || savedRole === 'teacher') return savedRole;
    } catch {}
    return 'teacher';
  });

  const [loading, setLoading] = useState<boolean>(false);

  const isDemoMode = !configured || user === null;

  const updateAvatar = (avatarUrl: string) => {
    const cleanUrl = avatarUrl.trim();
    try {
      const activeRole = profile?.role || demoRole;
      if (activeRole === 'teacher') {
        localStorage.setItem('studyhub_custom_avatar_ahmad', cleanUrl);
      } else {
        localStorage.setItem('studyhub_custom_avatar_henza', cleanUrl);
        localStorage.setItem('studyhub_custom_avatar_student', cleanUrl);
      }
      if (profile?.email) {
        localStorage.setItem(`studyhub_avatar_${profile.email.toLowerCase()}`, cleanUrl);
      }
      if (profile) {
        const updated = { ...profile, avatar: cleanUrl };
        localStorage.setItem('studyhub_logged_in_user', JSON.stringify(updated));
      }
    } catch {}
    setProfile((prev) => (prev ? { ...prev, avatar: cleanUrl } : prev));
    window.dispatchEvent(new CustomEvent('studyhub_avatar_updated', { detail: cleanUrl }));
  };

  useEffect(() => {
    let mounted = true;

    // Purge any legacy localStorage keys containing bilal or clara
    try {
      localStorage.removeItem('studyhub_logged_in_user');
      localStorage.removeItem('studyhub_registered_students');
      localStorage.removeItem('studyhub_teacher_custom_password');
      localStorage.removeItem('studyhub_student_custom_password');
    } catch {}

    async function initAuth() {
      if (!configured) {
        if (mounted) setLoading(false);
        return;
      }

      try {
        const { data: { session: initialSession } } = await supabase.auth.getSession();
        const secondFactorVerified = sessionStorage.getItem('studyhub_2fa_verified') === 'true';
        if (initialSession?.user && mounted && secondFactorVerified) {
          setSession(initialSession);
          setUser(initialSession.user);
          const userProfile = await authService.fetchUserProfile(initialSession.user.id);
          if (mounted) {
            const sanitized = sanitizeProfile(userProfile, demoRole);
            setProfile(sanitized);
            if (sanitized) setAuthenticatedRole(sanitized.role);
            if (!sanitized) await supabase.auth.signOut();
          }
        } else if (initialSession?.user && !secondFactorVerified) {
          await supabase.auth.signOut();
        }
      } catch {
        // Handled via stored profile
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initAuth();

    if (configured) {
      const { data: authListener } = supabase.auth.onAuthStateChange(
        async (event, currentSession) => {
          if (!mounted) return;

          if (currentSession?.user) {
            if (sessionStorage.getItem('studyhub_2fa_verified') !== 'true') {
              setSession(null);
              setUser(null);
              setProfile(null);
              setLoading(false);
              return;
            }
            setSession(currentSession);
            setUser(currentSession.user);
            const userProfile = await authService.fetchUserProfile(currentSession.user.id);
            if (mounted) {
              const sanitized = sanitizeProfile(userProfile, demoRole);
              setProfile(sanitized);
              if (sanitized) setAuthenticatedRole(sanitized.role);
              if (!sanitized) await supabase.auth.signOut();
            }
          } else if (event === 'SIGNED_OUT') {
            sessionStorage.removeItem('studyhub_2fa_verified');
            setSession(null);
            setUser(null);
            setProfile(null);
          } else {
            if (sessionStorage.getItem('studyhub_2fa_verified') !== 'true') {
              setSession(null);
              setUser(null);
              setProfile(null);
            }
          }
          setLoading(false);
        }
      );

      return () => {
        mounted = false;
        authListener.subscription.unsubscribe();
      };
    }

    return () => {
      mounted = false;
    };
  }, [configured, demoRole]);

  const signIn = async (email: string, password: string, roleMode: UserRole = 'teacher') => {
    setLoading(true);
    const { user: authedUser, profile: authedProfile, error } = await authService.signInWithEmail(email, password, roleMode);
    setLoading(false);
    if (error) {
      return { error: new Error(error.message) };
    }
    if (authedUser && authedProfile) {
      return { error: new Error('Password verified. Complete the second-factor challenge before opening the dashboard.') };
    }
    return { error: null };
  };

  const completeTwoFactorAuth = async (email: string, targetRole: UserRole = 'teacher'): Promise<boolean> => {
    const { data: { session: activeSession } } = await supabase.auth.getSession();
    if (!activeSession?.user || activeSession.user.email?.toLowerCase() !== email.toLowerCase()) return false;
    const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance?.currentLevel !== 'aal2') return false;
    const actualProfile = await authService.fetchUserProfile(activeSession.user.id);
    if (!actualProfile || actualProfile.role !== targetRole) {
      await supabase.auth.signOut();
      return false;
    }
    const authedProfile = sanitizeProfile(actualProfile, targetRole);
    if (!authedProfile) return false;
    sessionStorage.setItem('studyhub_2fa_verified', 'true');
    sessionStorage.removeItem('studyhub_pending_2fa');
    setSession(activeSession);
    setUser(activeSession.user);
    setProfile(authedProfile);
    setAuthenticatedRole(targetRole);
    setDemoRole(targetRole);
    localStorage.setItem('studyhub_authenticated_role', targetRole);
    localStorage.setItem('studyhub_active_role', targetRole);
    return true;
  };

  const signUpTeacher = async (email: string, password: string, fullName: string) => {
    setLoading(true);
    const { user: authedUser, error } = await authService.signUpTeacher(email, password, fullName);
    setLoading(false);
    if (error) {
      return { error: new Error(error.message) };
    }
    if (authedUser) {
      setUser(null);
      setProfile(null);
      try {
        localStorage.removeItem('studyhub_logged_out');
      } catch {}
    }
    return { error: null };
  };

  const signUpStudentWithInvite = async (email: string, password: string, token: string, fullName: string) => {
    setLoading(true);
    const { user: authedUser, profile: authedProfile, error } = await authService.signUpStudentWithInvite(email, password, token, fullName);
    setLoading(false);
    if (error) {
      return { error: new Error(error.message) };
    }
    if (authedUser) {
      setUser(authedUser as User);
      setProfile(authedProfile);
      try {
        localStorage.removeItem('studyhub_logged_out');
      } catch {}
    }
    return { error: null };
  };

  const signOut = async () => {
    try {
      localStorage.setItem('studyhub_logged_out', 'true');
      localStorage.removeItem('studyhub_logged_in_user');
      localStorage.removeItem('studyhub_active_role');
      localStorage.removeItem('studyhub_authenticated_role');
      sessionStorage.removeItem('studyhub_pending_2fa');
    } catch {}
    await authService.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setAuthenticatedRole('teacher');
    setDemoRole('teacher');
  };

  const resetPassword = async (email: string) => {
    const { error } = await authService.resetPassword(email);
    if (error) return { error: new Error(error.message) };
    return { error: null };
  };

  const updatePassword = async (password: string) => {
    const { error } = await authService.updatePassword(password);
    if (error) return { error: new Error(error.message) };
    return { error: null };
  };

  const toggleDemoRole = () => {
    if (!canSwitchRole) {
      console.warn('Access denied: Student accounts cannot convert perspective to teacher.');
      return;
    }
    const nextRole = demoRole === 'teacher' ? 'student' : 'teacher';
    setRole(nextRole);
  };

  const setRole = (newRole: UserRole) => {
    if (newRole === 'teacher' && !canSwitchRole) {
      console.warn('Access denied: Student accounts cannot convert their role to teacher.');
      return;
    }
    try {
      localStorage.setItem('studyhub_active_role', newRole);
    } catch {}
    setDemoRole(newRole);
    if (!configured) setProfile(null);
  };

  const switchToTeacher = () => {
    if (!canSwitchRole) return;
    setRole('teacher');
  };

  const switchToStudent = () => {
    if (!canSwitchRole) return;
    setRole('student');
  };

  const currentRole: UserRole = profile?.role || demoRole;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role: currentRole,
        authenticatedRole,
        canSwitchRole,
        session,
        loading,
        isConfigured: configured,
        isDemoMode,
        signIn,
        completeTwoFactorAuth,
        signUpTeacher,
        signUpStudentWithInvite,
        signOut,
        resetPassword,
        updatePassword,
        toggleDemoRole,
        setRole,
        switchToTeacher,
        switchToStudent,
        updateAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
