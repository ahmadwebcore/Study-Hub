import { useEffect, useState } from 'react';
import { googleClient, googleEnabled, supabase } from '../../lib/supabase';
import { authService } from '../../services/authService';
import { publishVerifiedLogin } from '../../services/loginSession';

const pending = 'studyhub-google-login';
const failure = 'Google sign-in could not finish. Use your registered email or check your student invitation.';

async function finishGoogle(code: string | null) {
  const key = sessionStorage.getItem(pending);
  if (!key?.startsWith('studyhub-google-')) return failure;
  sessionStorage.removeItem(pending);
  const expected = sessionStorage.getItem(key + '-email');
  try {
    if (!code) return failure;
    const client = googleClient(key);
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.user) return failure;
    if (expected && data.user.email?.toLowerCase() !== expected) {
      return 'Choose the Google account that received the invitation.';
    }
    const profile = await authService.fetchUserProfile(data.user.id, client);
    if (!profile) return failure;
    if (profile.role === 'student' && profile.status === 'inactive') {
      return 'Your access is paused. Contact your teacher.';
    }
    return await publishVerifiedLogin(client, supabase, data.user.id) ? '' : failure;
  } catch {
    return failure;
  } finally {
    for (const suffix of ['', '-email', '-code-verifier', '-user']) sessionStorage.removeItem(key + suffix);
  }
}

function isReturning() {
  const params = new URLSearchParams(location.search);
  return location.pathname === '/login' && !!sessionStorage.getItem(pending) &&
    (params.has('code') || params.has('error') || location.hash.includes('error='));
}

export function GoogleSignIn({ email, disabled }: { email?: string; disabled: boolean }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(isReturning);
  useEffect(() => {
    if (!isReturning()) return;
    const params = new URLSearchParams(location.search);
    history.replaceState(history.state, '', '/login');
    void finishGoogle(params.get('code')).then(setMessage).finally(() => setBusy(false));
  }, []);

  async function start() {
    setBusy(true);
    setMessage('');
    try {
      if (!await googleEnabled()) {
        setMessage('Google sign-in is not enabled yet. Please use the password option below.');
        return;
      }
      const key = 'studyhub-google-' + crypto.randomUUID();
      sessionStorage.setItem(pending, key);
      if (email) sessionStorage.setItem(key + '-email', email.trim().toLowerCase());
      const { error } = await googleClient(key).auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin + '/login',
          queryParams: { prompt: 'select_account', ...(email ? { login_hint: email } : {}) } },
      });
      if (error) throw error;
    } catch {
      setMessage('Unable to reach Google sign-in. Try again or use your password.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-2">
    <button type="button" onClick={start} disabled={busy || disabled}
      className="flex w-full items-center justify-center gap-3 rounded-xl border border-zinc-300 bg-white py-3 text-sm font-semibold text-zinc-900 shadow-sm transition hover:bg-zinc-50 disabled:opacity-60">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/>
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/>
        <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9Z"/>
        <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/>
      </svg>
      {busy ? 'Connecting to Google...' : 'Continue with Google'}
    </button>
    {message && <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-950">{message}</p>}
  </div>;
}
