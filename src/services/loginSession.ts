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
  const result = await dashboard.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  return !result.error && result.data.user?.id === expectedId;
}

export function createGoogleClient(supabaseUrl: string, supabaseAnonKey: string, key: string, storage: Storage) {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { flowType: 'pkce', storage, storageKey: key,
      autoRefreshToken: false, detectSessionInUrl: false, persistSession: true },
  });
}
