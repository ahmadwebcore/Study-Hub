import { dashboardSession } from './dashboardSession';
import { createGoogleClient, createLoginClient } from '../services/loginSession';
import { createClient } from '@supabase/supabase-js';

// Read only explicitly public Supabase settings. Avoid enumerating import.meta.env:
// Vite can inline every VITE_* value when the full env object is referenced.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = (): boolean => {
  return (
    typeof supabaseUrl === 'string' &&
    supabaseUrl.startsWith('https://') &&
    !supabaseUrl.includes('your-project-id') &&
    typeof supabaseAnonKey === 'string' &&
    supabaseAnonKey.length > 20 &&
    !supabaseAnonKey.includes('your-anon-public-key')
  );
};

// Safe fallback client to prevent runtime crash before user supplies credentials in .env
const fallbackUrl = 'https://placeholder-project.supabase.co';
const fallbackKey = 'placeholder-anon-key-studyhub-2026-v1';

const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
const authPage = ['/', '/login', '/forgot-password', '/reset-password', '/accept-invite'].includes(location.pathname);
const tabSession = dashboardSession(
  sessionStorage, localStorage,
  !authPage && navigation?.type === 'reload',
  location.pathname === '/login' && navigation?.type === 'navigate' && !location.hash && !location.search,
);

export const supabase = createClient(
  isSupabaseConfigured() ? supabaseUrl : fallbackUrl,
  isSupabaseConfigured() ? supabaseAnonKey : fallbackKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      ...tabSession,
    },
  }
);

export const newLoginClient = () => createLoginClient(
  supabaseUrl || fallbackUrl, supabaseAnonKey || fallbackKey,
);

// OAuth has its own verifier so starting Google login cannot replace dashboard credentials.
export async function googleEnabled() {
  if (!isSupabaseConfigured()) return false;
  const response = await fetch(supabaseUrl + '/auth/v1/settings', {
    headers: { apikey: supabaseAnonKey }, cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Provider settings unavailable');
  return (await response.json()).external?.google === true;
}

export const googleClient = (key: string) => createGoogleClient(supabaseUrl, supabaseAnonKey, key, sessionStorage);
