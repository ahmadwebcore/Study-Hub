import type { SupabaseClient } from '@supabase/supabase-js';

export async function setRosterStatus(client: SupabaseClient, teacherId: string, studentId: string, status: 'active' | 'inactive') {
  const { data, error } = await client.from('profiles')
    .update({ status })
    .eq('id', studentId)
    .eq('teacher_id', teacherId)
    .eq('role', 'student')
    .select('id,status')
    .single();
  if (error || data?.id !== studentId || data.status !== status) {
    throw new Error('Student status could not be confirmed. Refresh Student Access and try again.');
  }
  return status;
}
