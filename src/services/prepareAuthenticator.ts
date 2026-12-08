import type { SupabaseClient } from '@supabase/supabase-js';

type MFA = SupabaseClient['auth']['mfa'];

/** Only abandoned, unverified Study Hub enrollments may be replaced. */
export async function prepareAuthenticator(mfa: Pick<MFA, 'listFactors' | 'unenroll' | 'enroll'>) {
  const { data, error } = await mfa.listFactors();
  if (error) throw new Error(error.message);
  const verified = data.all.find(f => f.factor_type === 'totp' && f.status === 'verified');
  if (verified) return { factorId: verified.id, isEnrolled: true, secret: '', provisioningUri: '' };

  // Supabase's `totp` convenience array contains VERIFIED factors only.
  // Pending factors must be read from `all`, otherwise enroll hits a duplicate name.
  const abandoned = data.all.filter(f => f.factor_type === 'totp' && f.status === 'unverified' && f.friendly_name === 'Study Hub Authenticator');
  for (const factor of abandoned) {
    const { error } = await mfa.unenroll({ factorId: factor.id });
    if (error) throw new Error('Could not restart the pending authenticator setup. Please try signing in again.');
  }
  const { data: enrolled, error: enrollError } = await mfa.enroll({ factorType: 'totp', friendlyName: 'Study Hub Authenticator' });
  if (enrollError) throw new Error(enrollError.message);
  return { factorId: enrolled.id, isEnrolled: false, secret: enrolled.totp.secret, provisioningUri: enrolled.totp.uri };
}
