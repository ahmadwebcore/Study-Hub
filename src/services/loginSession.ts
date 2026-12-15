import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Password-only sessions must never overwrite another tab's dashboard session.
export function createLoginClient(url: string, key: string) {
  return createClient(url, key, {
    auth: {
      storageKey: 'studyhub-pending-' + crypto.randomUUID(),
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function publishVerifiedLogin(pending: SupabaseClient, dashboard: SupabaseClient, expectedId: string) {
  const { data: { session }, error } = await pending.auth.getSession();
  if (error || !session || session.user.id !== expectedId) return false;
  const level = await pending.auth.mfa.getAuthenticatorAssuranceLevel(session.access_token);
  if (level.error || level.data?.currentLevel !== 'aal2') return false;
  const result = await dashboard.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  return !result.error && result.data.user?.id === expectedId;
}
