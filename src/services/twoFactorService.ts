import { prepareAuthenticator } from './prepareAuthenticator';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface TwoFactorConfig {
  email: string;
  isEnrolled: boolean;
  secret: string;
  recoveryCodes: string[];
  enrolledAt?: string;
}

type PendingFactor = { factorId: string; provisioningUri?: string };
const pendingFactors = new Map<string, PendingFactor>();
const configs = new Map<string, TwoFactorConfig>();
const preparing = new Map<string, Promise<{ config: TwoFactorConfig | null; error: string | null }>>();

export const twoFactorService = {
  initTimeSync() {},

  getConfig(email: string): TwoFactorConfig {
    return configs.get(email.trim().toLowerCase()) || {
      email: email.trim().toLowerCase(), isEnrolled: false, secret: '', recoveryCodes: [],
    };
  },

  getProvisioningUri(email: string, secret: string): string {
    const cleanEmail = email.trim().toLowerCase();
    const pending = pendingFactors.get(cleanEmail);
    if (pending?.provisioningUri && configs.get(cleanEmail)?.secret === secret) return pending.provisioningUri;
    return '';
  },

  async beginChallenge(email: string): Promise<{ config: TwoFactorConfig | null; error: string | null }> {
    if (!isSupabaseConfigured()) return { config: null, error: 'Secure two-factor sign-in requires Supabase Auth.' };
    const cleanEmail = email.trim().toLowerCase();
    const existing = preparing.get(cleanEmail);
    if (existing) return existing;
    const request = (async () => {
      try {
        const factor = await prepareAuthenticator(supabase.auth.mfa);
        pendingFactors.set(cleanEmail, { factorId: factor.factorId, provisioningUri: factor.provisioningUri });
        const config = { email: cleanEmail, isEnrolled: factor.isEnrolled, secret: factor.secret, recoveryCodes: [] };
        configs.set(cleanEmail, config);
        return { config, error: null };
      } catch (error) {
        return { config: null, error: error instanceof Error ? error.message : 'Could not prepare authenticator.' };
      }
    })();
    preparing.set(cleanEmail, request);
    try { return await request; } finally { preparing.delete(cleanEmail); }
  },

  async verifyCode(email: string, enteredCode: string): Promise<{ success: boolean; error?: string }> {
    if (!isSupabaseConfigured()) return { success: false, error: 'Secure two-factor sign-in requires Supabase Auth.' };
    const cleanEmail = email.trim().toLowerCase();
    const code = enteredCode.replace(/\D/g, '');
    const factor = pendingFactors.get(cleanEmail);
    if (!factor) return { success: false, error: 'Start a fresh sign-in before entering the authenticator code.' };
    if (code.length !== 6) return { success: false, error: 'Enter the current six-digit authenticator code.' };

    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.factorId, code });
    if (error) return { success: false, error: 'The authenticator code was not accepted. Check the current code and try again.' };
    pendingFactors.delete(cleanEmail);
    configs.set(cleanEmail, { email: cleanEmail, isEnrolled: true, secret: '', recoveryCodes: [] });
    return { success: true };
  },
};
