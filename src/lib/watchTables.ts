import { supabase } from './supabase';

type Table = 'profiles' | 'student_subjects' | 'subjects' | 'invitations' | 'tests'
  | 'syllabus_units' | 'syllabus_topics' | 'topic_progress' | 'test_attempts'
  | 'test_paper_submissions' | 'results';

// Changes only invalidate the view. Re-query through the current session and its RLS policies.
export function watchTables(tables: Table[], refresh: () => void, fallbackMs = 30000) {
  let stopped = false;
  let pending: number | undefined;
  const schedule = () => {
    if (stopped || document.hidden || pending !== undefined) return;
    pending = window.setTimeout(() => {
      pending = undefined;
      if (!stopped && !document.hidden) refresh();
    }, 180);
  };
  const channel = supabase.channel('academic-' + crypto.randomUUID());
  for (const table of tables) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule);
  }
  channel.subscribe(status => { if (status === 'SUBSCRIBED') schedule(); });
  const interval = window.setInterval(schedule, fallbackMs);
  window.addEventListener('online', schedule);
  window.addEventListener('focus', schedule);
  document.addEventListener('visibilitychange', schedule);
  return () => {
    stopped = true;
    window.clearTimeout(pending);
    window.clearInterval(interval);
    window.removeEventListener('online', schedule);
    window.removeEventListener('focus', schedule);
    document.removeEventListener('visibilitychange', schedule);
    void supabase.removeChannel(channel);
  };
}
