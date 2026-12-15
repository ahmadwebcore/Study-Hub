import type { SupabaseClient } from '@supabase/supabase-js';

type MFA = SupabaseClient['auth']['mfa'];

/** Only abandoned, unverified Study Hub enrollments may be replaced. */
export async function prepareAuthenticator(mfa: Pick<MFA, 'listFactors' | 'unenroll' | 'enroll'>, pending?: { factorId: string; secret: string; provisioningUri: string }, resumePending = false) {
  const { data, error } = await mfa.listFactors();
  if (error) throw new Error(error.message);
  const verified = data.all.find(f => f.factor_type === 'totp' && f.status === 'verified');
  if (verified) return { choices: data.all.filter(f=>f.factor_type==='totp' && f.status==='verified').map(f=>({id:f.id,label:f.friendly_name || 'Authenticator ' + f.id.slice(-4)})), factorId: verified.id, isEnrolled: true, secret: '', provisioningUri: '' };
  // Keep the QR already displayed in this session valid when the user goes back/retries.
  if (pending?.secret && data.all.some(f => f.id === pending.factorId && f.status === 'unverified' && f.factor_type === 'totp')) {
    return { ...pending, isEnrolled: false };
  }

  // Supabase's `totp` convenience array contains VERIFIED factors only.
  // Pending factors must be read from `all`, otherwise enroll hits a duplicate name.
  const abandoned = data.all.filter(f => f.factor_type === 'totp' && f.status === 'unverified' && f.friendly_name === 'Study Hub Authenticator');
  if (resumePending && abandoned.length) {
    return { factorId: abandoned[0].id, isEnrolled: false, secret: '', provisioningUri: '' };
  }
  for (const factor of abandoned) {
    const { error } = await mfa.unenroll({ factorId: factor.id });
    if (error) throw new Error('Could not restart the pending authenticator setup. Please try signing in again.');
  }
  const { data: enrolled, error: enrollError } = await mfa.enroll({ factorType: 'totp', friendlyName: 'Study Hub Authenticator' });
  if (enrollError) throw new Error(enrollError.message);
  return { factorId: enrolled.id, isEnrolled: false, secret: enrolled.totp.secret, provisioningUri: enrolled.totp.uri };
}

export interface TwoFactorConfig {
  email: string;
  isEnrolled: boolean;
  secret: string;
  recoveryCodes: string[];
  enrolledAt?: string;
  choices?: {id:string;label:string}[];
}
type Auth = Pick<SupabaseClient['auth'], 'getSession' | 'mfa'>;
type Prepared = Awaited<ReturnType<typeof prepareAuthenticator>>;
type Verification = { success: boolean; error?: string; restart?: boolean };
class LoginExpired extends Error {}
function expired(error: {code?: string; status?: number}) {
  return error.status === 401 || ['session_not_found', 'refresh_token_not_found', 'refresh_token_already_used'].includes(error.code || '');
}

export function authenticatorError(error: { code?: string; message: string; status?: number }): string {
  if (error.status === 429 || error.code?.includes('rate_limit')) return 'Too many attempts. Wait a minute, then enter a fresh authenticator code.';
  if (error.code === 'mfa_verification_failed') return 'Code not accepted. Use the authenticator entry for this account, enable automatic date/time on your phone, and try its next code.';
  if (error.code === 'mfa_factor_not_found' || error.code === 'mfa_challenge_expired') return 'This authenticator setup or challenge has expired. Go back to sign in and use the setup shown there.';
  if (error.status === 401 || error.code === 'session_not_found' || error.code === 'refresh_token_not_found') return 'Your sign-in session expired. Go back and sign in again.';
  return error.message || 'Could not reach authentication. Check your connection and try again.';
}

/** Memory-only, account-scoped MFA state. Server AAL2 still gates dashboard access. */
export function createAuthenticatorFlow(auth: Auth, configured: () => boolean) {
  const factors = new Map<string, Prepared & { userId: string }>();
  const configs = new Map<string, TwoFactorConfig>();
  const preparing = new Map<string, Promise<{ config: TwoFactorConfig | null; error: string | null }>>();
  const verifying = new Map<string, Promise<Verification>>();
  const normalize = (email: string) => email.trim().toLowerCase();
  async function account(email: string) {
    if (!configured()) throw new Error('Secure two-factor sign-in requires Supabase Auth.');
    const { data, error } = await auth.getSession();
    if (error) throw expired(error) ? new LoginExpired(authenticatorError(error)) : new Error(authenticatorError(error));
    if (!data.session?.user || normalize(data.session.user.email || '') !== email) {
      factors.delete(email);
      configs.delete(email);
      throw new LoginExpired('Your sign-in session changed or expired. Go back and sign in again.');
    }
    return data.session.user.id;
  }
  return {
    initTimeSync() {},
    getConfig(email: string): TwoFactorConfig {
      return configs.get(normalize(email)) || { email: normalize(email), isEnrolled: false, secret: '', recoveryCodes: [] };
    },
    getProvisioningUri(email: string, secret: string) {
      const pending = factors.get(normalize(email));
      return pending?.secret === secret ? pending.provisioningUri : '';
    },
    async beginChallenge(email: string, resumePending = true) {
      const key = normalize(email);
      if (preparing.has(key)) return preparing.get(key)!;
      const request = (async () => {
        try {
          const userId = await account(key);
          const cached = factors.get(key);
          const factor = await prepareAuthenticator(auth.mfa, cached?.userId === userId ? cached : undefined, resumePending);
          if (await account(key) !== userId) throw new Error('Account changed. Sign in again.');
          factors.set(key, { ...factor, userId });
          const config = { choices: factor.choices, email: key, isEnrolled: factor.isEnrolled, secret: factor.secret, recoveryCodes: [] };
          configs.set(key, config);
          return { config, error: null };
        } catch (error) {
          return { config: null, error: error instanceof Error ? error.message : 'Could not prepare authenticator.' };
        }
      })();
      preparing.set(key, request);
      try { return await request; } finally { preparing.delete(key); }
    },
    async verifyCode(email: string, enteredCode: string, selected?: string): Promise<Verification> {
      const key = normalize(email);
      if (verifying.has(key)) return verifying.get(key)!;
      const code = enteredCode.replace(/\s/g, '');
      if (!/^\d{6}$/.test(code)) return { success: false, error: 'Enter the current six-digit authenticator code.' };
      const request = (async (): Promise<Verification> => {
        try {
          const userId = await account(key);
          const { data, error } = await auth.mfa.listFactors();
          if (error) return { success: false, restart: expired(error), error: authenticatorError(error) };
          const cached = factors.get(key);
          const factor = selected
            ? data.all.find(f => f.id === selected && f.factor_type === 'totp' && f.status === 'verified')
            : data.all.find(f => f.factor_type === 'totp' && f.status === 'verified')
            || data.all.find(f => f.factor_type === 'totp' && f.id === cached?.factorId && cached.userId === userId);
          if (!factor) return { success: false, restart: true, error: 'Start a fresh sign-in and pair the authenticator using the setup shown there.' };
          const { error: verifyError } = await auth.mfa.challengeAndVerify({ factorId: factor.id, code });
          if (verifyError) return { success: false, restart: expired(verifyError) && verifyError.code !== 'mfa_verification_failed', error: authenticatorError(verifyError) };
          if (await account(key) !== userId) return { success: false, error: 'Account changed. Sign in again.' };
          factors.delete(key);
          configs.set(key, { email: key, isEnrolled: true, secret: '', recoveryCodes: [] });
          return { success: true };
        } catch (error) {
          return { success: false, restart: error instanceof LoginExpired, error: error instanceof Error ? error.message : 'Could not reach authentication. Please try again.' };
        }
      })();
      verifying.set(key, request);
      try { return await request; } finally { verifying.delete(key); }
    },
  };
}
