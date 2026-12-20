import type { SupabaseClient } from '@supabase/supabase-js';

export async function setRosterStatus(client: SupabaseClient, student: string, operation: 'pause' | 'remove' | 'restore') {
  const { data, error } = await client.rpc('manage_student_access', { student, operation });
  const status = operation === 'restore' ? 'active' : 'inactive';
  if (error || data?.id !== student || data.status !== status || data.removed !== (operation === 'remove')) {
    throw new Error(error?.message || 'Student status could not be confirmed. Refresh Student Access and try again.');
  }
  return { status, removed: data.removed } as const;
}
