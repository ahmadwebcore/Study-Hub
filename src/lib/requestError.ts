/** Translate known failure categories without exposing SQL, credentials or request details. */
export function requestError(error: unknown, fallback: string) {
  const e = error as {code?:string; message?:string; status?:number} | null;
  const message = e?.message || '';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'You are offline. Reconnect and try again.';
  if (e?.status === 0 || /failed to fetch|networkerror|network request|load failed/i.test(message)) return 'Could not reach the server. Check your connection and retry.';
  if (e?.status === 401 || e?.code === 'PGRST301') return 'Your session has expired. Sign in again with Google.';
  if (e?.status === 403 || e?.code === '42501' || /row-level security|permission denied/i.test(message)) return 'Your account does not have permission for this action.';
  if (e?.status === 429) return 'Too many requests. Wait a moment before trying again.';
  if (e?.code === '23505' || /duplicate key/i.test(message)) return 'This record already exists. Refresh and check the existing entry.';
  if (e?.code === 'PGRST116' || /single JSON object/i.test(message)) return 'This record is no longer available. Refresh and check your access.';
  if (e?.status === 408 || e?.code === '57014' || /timeout|timed out/i.test(message)) return 'The request timed out. Refresh to check the latest data before trying again.';
  if (e?.status && e.status >= 500) return 'The service is temporarily unavailable. Please retry shortly.';
  return fallback;
}
