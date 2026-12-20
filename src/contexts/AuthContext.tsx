import React, { createContext, useContext, useEffect, useState } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { authService } from "../services/authService";
import { UserProfile, UserRole } from "../types";

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  session: Session | null;
  loading: boolean;
  isConfigured: boolean;
  isDemoMode: boolean;
  signIn: (
    email: string,
    password: string,
    roleMode?: UserRole,
  ) => Promise<{ error: Error | null }>;
  completeTwoFactorAuth: (
    email: string,
    targetRole?: UserRole,
  ) => Promise<boolean>;
  signUpTeacher: (
    email: string,
    password: string,
    fullName: string,
  ) => Promise<{ error: Error | null }>;
  signUpStudentWithInvite: (
    email: string,
    password: string,
    token: string,
    fullName: string,
  ) => Promise<{ error: Error | null; requiresEmailConfirmation?: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (password: string) => Promise<{ error: Error | null }>;
  toggleDemoRole: () => void;
  setRole: (role: UserRole) => void;
  switchToTeacher: () => void;
  switchToStudent: () => void;
  authenticatedRole: UserRole;
  canSwitchRole: boolean;
  updateAvatar: (avatarUrl: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function sanitizeProfile(
  p: UserProfile | null,
  _fallbackRole: UserRole,
): UserProfile | null {
  return p ? { ...p } : null;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [user, setUser] = useState<User | null>(null);

  const [session, setSession] = useState<Session | null>(null);

  const [authenticatedRole, setAuthenticatedRole] =
    useState<UserRole>("teacher");
  const configured = isSupabaseConfigured();
  const canSwitchRole = configured && !!user && profile?.role === "teacher";

  const [demoRole, setDemoRole] = useState<UserRole>(() => {
    try {
      const savedRole = sessionStorage.getItem("studyhub_active_role");
      if (savedRole === "student" || savedRole === "teacher") return savedRole;
    } catch {}
    return "teacher";
  });

  const [loading, setLoading] = useState<boolean>(true);

  const isDemoMode = !configured || user === null;

  const updateAvatar = async (avatarUrl: string) => {
    if (!user) throw new Error("Sign in first.");
    const cleanUrl = avatarUrl.trim();
    if (cleanUrl && !/^https:\/\//i.test(cleanUrl))
      throw new Error("Use an HTTPS image URL.");
    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: cleanUrl || null })
      .eq("id", user.id);
    if (error) throw new Error(error.message);
    setProfile((previous) =>
      previous ? { ...previous, avatar: cleanUrl } : previous,
    );
  };

  useEffect(() => {
    let mounted = true;
    // Retire legacy plaintext password caches; Auth owns credential storage.
    localStorage.removeItem("studyhub_teacher_custom_password");
    localStorage.removeItem("studyhub_student_custom_password");
    let generation = 0;
    let retry: number | undefined;
    let verifiedId: string | null = null;
    async function syncSession(currentSession: Session | null) {
      const version = ++generation;
      if (!mounted) return;
      window.clearTimeout(retry);
      if (!currentSession?.user) {
        verifiedId = null;
        setSession(null);
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      // A recovery / first-factor session is kept for its dedicated flow but never opens a dashboard.
      if (window.location.pathname === "/reset-password") {
        setLoading(false);
        return;
      }
      if (verifiedId && verifiedId !== currentSession.user.id) {
        verifiedId = null;
        setUser(null);
        setSession(null);
        setProfile(null);
        setLoading(true);
      }
      const { data: assurance, error } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!mounted || version !== generation) return;
      if (error || assurance?.currentLevel !== "aal2") {
        verifiedId = null;
        setSession(null);
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      let actualProfile: UserProfile | null;
      try {
        actualProfile = await authService.fetchUserProfile(currentSession.user.id, supabase, true);
      } catch {
        if (!mounted || version !== generation) return;
        // A temporary profile outage is not a sign-out. Re-read the current
        // session on retry so a later logout cannot resurrect stale credentials.
        if (verifiedId !== currentSession.user.id) setLoading(true);
        retry = window.setTimeout(async () => {
          const { data } = await supabase.auth.getSession();
          if (mounted && version === generation) void syncSession(data.session);
        }, 4000);
        return;
      }
      if (!mounted || version !== generation) return;
      if (actualProfile?.role === 'student' && actualProfile.status === 'inactive') {
        verifiedId = null;
        setSession(null);
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      verifiedId = actualProfile?.id ?? null;
      setSession(actualProfile ? currentSession : null);
      setUser(actualProfile ? currentSession.user : null);
      setProfile(actualProfile);
      if (actualProfile) setAuthenticatedRole(actualProfile.role);
      setLoading(false);
    }
    if (!configured) {
      setLoading(false);
      return;
    }
    void supabase.auth
      .getSession()
      .then(({ data }) => syncSession(data.session))
      .catch(() => {
        if (mounted) setLoading(false);
      });
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        // Run outside Supabase's auth lock: fetching profiles inside the callback can deadlock login.
        window.setTimeout(() => {
          void syncSession(currentSession).catch(() => {
            if (mounted) setLoading(false);
          });
        }, 0);
      },
    );
    return () => {
      mounted = false;
      generation++;
      window.clearTimeout(retry);
      listener.subscription.unsubscribe();
    };
  }, [configured]);

  const signIn = async (
    email: string,
    password: string,
    roleMode: UserRole = "teacher",
  ) => {
    setLoading(true);
    const {
      user: authedUser,
      profile: authedProfile,
      error,
    } = await authService.signInWithEmail(email, password, roleMode);
    setLoading(false);
    if (error) {
      return { error: new Error(error.message) };
    }
    if (authedUser && authedProfile) {
      return {
        error: new Error(
          "Password verified. Complete the second-factor challenge before opening the dashboard.",
        ),
      };
    }
    return { error: null };
  };

  const completeTwoFactorAuth = async (
    email: string,
    targetRole: UserRole = "teacher",
  ): Promise<boolean> => {
    const {
      data: { session: activeSession },
    } = await supabase.auth.getSession();
    if (
      !activeSession?.user ||
      activeSession.user.email?.toLowerCase() !== email.toLowerCase()
    )
      return false;
    const { data: assurance } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance?.currentLevel !== "aal2") return false;
    const actualProfile = await authService.fetchUserProfile(
      activeSession.user.id,
    );
    if (!actualProfile) return false;
    if (actualProfile.role !== targetRole || (actualProfile.role === 'student' && actualProfile.status === 'inactive')) {
      await supabase.auth.signOut({ scope: 'local' });
      return false;
    }
    const authedProfile = sanitizeProfile(actualProfile, targetRole);
    if (!authedProfile) return false;
    sessionStorage.setItem("studyhub_2fa_verified", "true");
    sessionStorage.removeItem("studyhub_pending_2fa");
    setSession(activeSession);
    setUser(activeSession.user);
    setProfile(authedProfile);
    setAuthenticatedRole(targetRole);
    setDemoRole(targetRole);
    sessionStorage.setItem("studyhub_authenticated_role", targetRole);
    sessionStorage.setItem("studyhub_active_role", targetRole);
    return true;
  };

  const signUpTeacher = async (
    email: string,
    password: string,
    fullName: string,
  ) => {
    setLoading(true);
    const { user: authedUser, error } = await authService.signUpTeacher(
      email,
      password,
      fullName,
    );
    setLoading(false);
    if (error) {
      return { error: new Error(error.message) };
    }
    if (authedUser) {
      setUser(null);
      setProfile(null);
    }
    return { error: null };
  };

  const signUpStudentWithInvite = async (
    email: string,
    password: string,
    token: string,
    fullName: string,
  ) => {
    setLoading(true);
    const { requiresEmailConfirmation, error } =
      await authService.signUpStudentWithInvite(
        email,
        password,
        token,
        fullName,
      );
    setLoading(false);
    if (error) {
      return { error: new Error(error.message) };
    }
    // Registration is not a verified MFA login. Continue through normal login.
    setUser(null);
    setProfile(null);
    setSession(null);
    return { error: null, requiresEmailConfirmation };
  };

  const signOut = async () => {
    try {
      sessionStorage.removeItem("studyhub_active_role");
      sessionStorage.removeItem("studyhub_authenticated_role");
      sessionStorage.removeItem("studyhub_pending_2fa");
    } catch {}
    await authService.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setAuthenticatedRole("teacher");
    setDemoRole("teacher");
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
      console.warn(
        "Access denied: Student accounts cannot convert perspective to teacher.",
      );
      return;
    }
    const nextRole = demoRole === "teacher" ? "student" : "teacher";
    setRole(nextRole);
  };

  const setRole = (newRole: UserRole) => {
    if (newRole === "teacher" && !canSwitchRole) {
      console.warn(
        "Access denied: Student accounts cannot convert their role to teacher.",
      );
      return;
    }
    try {
      sessionStorage.setItem("studyhub_active_role", newRole);
    } catch {}
    setDemoRole(newRole);
    if (!configured) setProfile(null);
  };

  const switchToTeacher = () => {
    if (!canSwitchRole) return;
    setRole("teacher");
  };

  const switchToStudent = () => {
    if (!canSwitchRole) return;
    setRole("student");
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
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
