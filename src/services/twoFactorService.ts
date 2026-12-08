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
    const { data: factorsData, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) return { config: null, error: listError.message };

    const verifiedFactor = factorsData.totp.find((factor) => factor.status === 'verified');
    if (verifiedFactor) {
      pendingFactors.set(cleanEmail, { factorId: verifiedFactor.id });
      const config = { email: cleanEmail, isEnrolled: true, secret: '', recoveryCodes: [] };
      configs.set(cleanEmail, config);
      return { config, error: null };
    }

    const pendingFactor = factorsData.totp.find((factor) => factor.status !== 'verified');
    if (pendingFactor) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: pendingFactor.id });
      if (error) return { config: null, error: 'A previous authenticator setup is pending. Retry the sign-in to create a fresh QR code.' };
    }

    const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Study Hub Authenticator',
    });
    if (enrollError || !enrolled?.totp) return { config: null, error: enrollError?.message || 'Could not start authenticator setup.' };

    pendingFactors.set(cleanEmail, { factorId: enrolled.id, provisioningUri: enrolled.totp.uri });
    const config = { email: cleanEmail, isEnrolled: false, secret: enrolled.totp.secret, recoveryCodes: [] };
    configs.set(cleanEmail, config);
    return { config, error: null };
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
