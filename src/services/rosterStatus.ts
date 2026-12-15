import type { SupabaseClient } from '@supabase/supabase-js';

export async function setRosterStatus(client: SupabaseClient, student: string, operation: 'pause' | 'remove' | 'restore') {
  const { data, error } = await client.rpc('manage_student_access', { student, operation });
  const status = operation === 'restore' ? 'active' : 'inactive';
  if (error || data?.id !== student || data.status !== status || data.removed !== (operation === 'remove')) {
    throw new Error(error?.message || 'Student status could not be confirmed. Refresh Student Access and try again.');
  }
  return { status, removed: data.removed } as const;
}

export async function requestAuthenticator(client: SupabaseClient, student: string) {
  const { data, error } = await client.rpc('manage_student_access', { student, operation: 'authenticator' });
  if (error || !['setup','verified'].includes(data?.mode)) throw new Error(error?.message || 'Request not saved.');
  return data.mode === 'setup'
    ? 'Request saved. The student can choose a fresh QR after entering their password.'
    : 'Request saved. The student can change their authenticator in Security from a verified session.';
}
