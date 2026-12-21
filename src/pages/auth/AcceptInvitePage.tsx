import { requestError } from '../../lib/requestError';
import { GoogleSignIn } from '../../components/auth/GoogleSignIn';
import { invitationToken } from '../../lib/invitations';
import { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { GraduationCap, KeyRound, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { studentService } from '../../services/studentService';
import { StudentInvitation } from '../../types';

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const tokenParam = searchParams.get('token') || '';
  const [enteredToken, setToken] = useState(tokenParam);
  const [invitation, setInvitation] = useState<StudentInvitation | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const request = useRef(0);
  const verifyToken = async (input: string) => {
    const version = ++request.current;
    setIsVerifying(true);
    setVerificationError(null);
    setInvitation(null);
    try {
      const token = invitationToken(input);
      if (!token) {
        setVerificationError('Enter an invitation code or a complete invitation link.');
        return;
      }
      const verified = await studentService.verifyInvitation(token);
      if (version !== request.current) return;
      if (!verified) {
        setVerificationError('This code is invalid, expired, cancelled or already used. If you registered before, sign in with Google.');
        return;
      }
      setInvitation(verified);
      setToken(token);
    } catch (error) {
      if (version === request.current) setVerificationError(requestError(error,'Could not check your invitation. Try again in a moment.'));
    } finally {
      if (version === request.current) setIsVerifying(false);
    }
  };

  useEffect(() => {
    setInvitation(null);
    setToken(tokenParam);
    setVerificationError(null);
    setIsVerifying(false);
    if (tokenParam) void verifyToken(tokenParam);
    return () => { ++request.current; };
  }, [tokenParam]);

  useEffect(() => {
    if (!invitation) return;
    const remaining = Date.parse(invitation.expiresAt) - Date.now();
    if (remaining > 2147483647) return;
    const timer = window.setTimeout(() => {
      setInvitation(null);
      setVerificationError('This invitation expired. Ask your teacher for a new code.');
    }, Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [invitation]);

  return (
    <div className="min-h-screen bg-[#F7F9F8] flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-flex items-center gap-3 group focus:outline-none">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#142D27] text-[#14B866] shadow-sm ring-1 ring-black/5 group-hover:scale-105 transition-transform duration-200">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div className="text-left">
            <span className="font-extrabold text-2xl tracking-tight text-[#142D27]">
              Study<span className="text-[#14B866]">Hub</span>
            </span>
            <span className="text-xs font-semibold text-[#7d9990] block -mt-1">
              Student Onboarding
            </span>
          </div>
        </Link>

        <h2 className="mt-6 text-2xl font-extrabold text-[#142D27] tracking-tight">
          Redeem Your Student Invitation
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-[#557067]">
          Use the private invitation your teacher shared with you.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white py-8 px-6 sm:px-10 shadow-card rounded-3xl border border-[#e1ede7] space-y-6">
          {/* Step 1: Token Input if not verified yet */}
          {!invitation && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#142D27] mb-1">
                  Invitation code or link
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#7d9990] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Invitation code or link"
                    disabled={isVerifying}
                    onKeyDown={e => { if (e.key === 'Enter' && enteredToken) void verifyToken(enteredToken); }}
                    value={enteredToken}
                    onChange={(e) => { setToken(e.target.value); setVerificationError(null); }}
                    placeholder="Paste your invitation code or link"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#e1ede7] bg-white text-xs sm:text-sm font-mono text-[#263B35] focus:outline-none focus:border-[#14B866]"
                  />
                </div>
              </div>

              {verificationError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{verificationError}</span>
                </div>
              )}

              <Button
                type="button"
                variant="primary"
                className="w-full h-11 text-sm font-bold"
                disabled={!enteredToken || isVerifying}
                onClick={() => verifyToken(enteredToken)}
              >
                {isVerifying ? 'Checking invitation...' : 'Check invitation'}
              </Button>

              <div className="text-center pt-2">
                <Link
                  reloadDocument to="/login"
                  className="text-xs font-semibold text-[#557067] hover:text-[#142D27]"
                >
                  Already have an account? Sign In &rarr;
                </Link>
              </div>
            </div>
          )}

          {/* Step 2: Complete Profile if Token is Verified */}
          {invitation && (
            <div className="space-y-4">
              {/* Verified Details Card */}
              <div className="p-4 rounded-2xl bg-[#e8f8f0]/60 border border-[#14B866]/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#14B866] flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4" />
                    Invitation Verified
                  </span>
                  <Badge variant="primary" size="sm">
                    {invitation.academicClass}
                  </Badge>
                </div>
                <p className="text-xs font-semibold text-[#142D27]">{invitation.email || 'Choose your Google account'}</p>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-[#557067] pt-1 border-t border-[#14B866]/20">
                  <span>Course: {invitation.course}</span>
                  <span>Board: {invitation.board}</span>
                  <span>Session: {invitation.academicSession}</span>
                </div>
              </div>

              <p className="text-xs text-slate-700">This invitation works once and expires {new Date(invitation.expiresAt).toLocaleString()}.</p>
              <p className="text-sm text-slate-700">Your Google account will be linked to this class. Use the same account next time. You can change it in Settings.</p>
              <GoogleSignIn key={invitation.id} invite={invitation.token} />
              <Link reloadDocument to="/login" className="block text-center text-sm font-semibold text-emerald-800">Already registered? Sign in without this code</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
