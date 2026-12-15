import type { SupabaseClient } from '@supabase/supabase-js';
type Auth = SupabaseClient['auth'];

async function verifiedFactors(auth: Auth, userId: string) {
  const {data:{session}} = await auth.getSession();
  if (!session || session.user.id !== userId) throw new Error('Sign in again with your own account.');
  const {data: level} = await auth.mfa.getAuthenticatorAssuranceLevel(session.access_token);
  if (level?.currentLevel !== 'aal2') throw new Error('Use a device where you already verified your login.');
  const {data,error} = await auth.mfa.listFactors();
  if (error) throw error;
  return data.all.filter(f => f.factor_type === 'totp' && f.status === 'verified');
}

export async function startReplacement(auth: Auth, userId: string) {
  const current = await verifiedFactors(auth, userId);
  if (!current.length) throw new Error('Finish initial pairing at sign-in.');
  const {data,error} = await auth.mfa.enroll({factorType:'totp',friendlyName:'Study Hub ' + new Date().toISOString()});
  if (error) throw error;
  return { id:data.id, uri:data.totp.uri, oldIds:current.map(f=>f.id) };
}

export async function verifyReplacement(auth: Auth, userId: string, id: string, code: string) {
  const current = await verifiedFactors(auth,userId);
  if (!current.some(f => f.id !== id)) throw new Error('Original authenticator not found.');
  const {error} = await auth.mfa.challengeAndVerify({factorId:id,code});
  if (error) throw error;
  const updated = await verifiedFactors(auth,userId);
  if (!updated.some(f => f.id === id)) throw new Error('New authenticator was not confirmed.');
}

export async function retireAuthenticator(auth: Auth, userId: string, oldId: string, newId: string) {
  const current = await verifiedFactors(auth,userId);
  if (oldId === newId || !current.some(f=>f.id===oldId) || !current.some(f=>f.id===newId)) {
    throw new Error('Both authenticators must be verified before removing the old one.');
  }
  const {error} = await auth.mfa.unenroll({factorId:oldId});
  if (error) throw error;
  await auth.refreshSession();
}
