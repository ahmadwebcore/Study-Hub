import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  GraduationCap,
  ShieldCheck,
  UserCheck,
  AlertCircle,
  ArrowRight,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Ticket,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { authService } from '../../services/authService';
import { newLoginClient, supabase } from '../../lib/supabase';
import { publishVerifiedLogin } from '../../services/loginSession';
import { GoogleSignIn } from '../../components/auth/GoogleSignIn';

export const LoginPage: React.FC = () => {

  const [login] = useState(newLoginClient);
  const credentialsInFlight = useRef(false);
  const [roleMode, setRoleMode] = useState<'teacher' | 'student'>(() => {
    try {
      const saved = localStorage.getItem('studyhub_last_active_role');
      if (saved === 'teacher' || saved === 'student') return saved;
    } catch {}
    return 'teacher';
  });

  // Step 1: Credentials Form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!email.trim() || !password) {
      setAuthError('Please provide both your registered email and password.');
      return;
    }

    if (credentialsInFlight.current) return;
    credentialsInFlight.current = true;
    setIsSubmitting(true);

    try {
      const result = await authService.validateCredentials(email, password, roleMode, login);
      if (!result.valid || !result.user) {
        setAuthError(result.error?.message || 'Please check your email and password.');
        return;
      }
      if (!await publishVerifiedLogin(login, supabase, result.user.id)) {
        setAuthError('Could not open your dashboard. Please sign in again.');
      }
    } catch {
      setAuthError('Unable to sign in. Check your connection and try again.');
    } finally {
      credentialsInFlight.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9F8] flex flex-col justify-center py-10 px-4 sm:px-6 font-sans relative overflow-hidden">
      {/* 2026 Ambient Depth Glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md mx-auto space-y-5 relative z-10">
        {/* Logo Header */}
        <div className="text-center space-y-1">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#142D27] to-[#14B866] text-white shadow-sm ring-1 ring-white/20">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="text-left">
              <span className="font-extrabold text-xl tracking-tight text-[#142D27] block font-serif">
                Global Science Academy
              </span>
              <span className="text-[10px] text-zinc-500 font-medium block">
                Fatehpur &bull; BISE DG Khan Board
              </span>
            </div>
          </Link>
          <h1 className="text-xl font-bold text-[#142D27] tracking-tight pt-1">
            Academic Portal Access
          </h1>
          <p className="text-xs text-[#557067]">Sign in with your registered school account.</p>
        </div>

        {/* Card Container with Glass Depth */}
        <div className="bg-white/95 backdrop-blur-xl p-6 sm:p-7 rounded-3xl border border-zinc-200/90 shadow-xl shadow-zinc-900/5 space-y-5">
          {/* Error Message Alert */}
          {authError && (
            <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5 animate-in fade-in duration-150">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{authError}</div>
            </div>
          )}

          <GoogleSignIn disabled={isSubmitting} />
          <div className="flex items-center gap-3 text-xs text-zinc-600">
            <span className="h-px flex-1 bg-zinc-200" />or use your password<span className="h-px flex-1 bg-zinc-200" />
          </div>
          {/* Role Switcher: Faculty vs Student */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F7F9F8] border border-zinc-200">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setRoleMode('teacher');
                setAuthError(null);
                try { localStorage.setItem('studyhub_last_active_role', 'teacher'); } catch {}
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                roleMode === 'teacher'
                  ? 'bg-white text-zinc-900 shadow-xs border border-zinc-200'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#14B866]" />
              Faculty / Teacher
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setRoleMode('student');
                setAuthError(null);
                try { localStorage.setItem('studyhub_last_active_role', 'student'); } catch {}
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                roleMode === 'student'
                  ? 'bg-white text-zinc-900 shadow-xs border border-zinc-200'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 text-sky-600" />
              Student Portal
            </button>
          </div>
          {/* Credentials Form */}
          <form onSubmit={handleCredentialsSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-800 mb-1">
                Registered Academic Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-10 pl-10 pr-4 rounded-xl border border-zinc-200 bg-white text-xs text-zinc-900 focus:outline-none focus:border-[#14B866] transition-colors"
                  required
                  autoFocus
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-zinc-800">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-[11px] text-[#14B866] hover:underline font-medium"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter account password"
                  className="w-full h-10 pl-10 pr-10 rounded-xl border border-zinc-200 bg-white text-xs text-zinc-900 focus:outline-none focus:border-[#14B866] transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="p-1 text-zinc-400 hover:text-zinc-700 absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer transition-colors"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <Button
              type="submit"
              variant="primary"
              className="w-full h-11 text-xs font-bold shadow-sm"
              isLoading={isSubmitting}
              loadingText="Verifying Credentials..."
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Sign In as {roleMode === 'teacher' ? 'Faculty' : 'Student'}
            </Button>
          </form>
          {/* Student Invite Link */}
          <div className="pt-2 border-t border-zinc-200">
            <Link
              to="/accept-invite"
              className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition-colors group"
            >
              <div className="flex items-center gap-2.5">
                <Ticket className="w-4 h-4 text-emerald-600" />
                <div className="text-left">
                  <span className="text-xs font-semibold text-zinc-900 block group-hover:text-emerald-700">
                    Have a Student Invitation Token?
                  </span>
                  <span className="text-[11px] text-zinc-500 block">
                    Redeem token to register your student profile
                  </span>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-900 group-hover:translate-x-0.5 transition-all" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
