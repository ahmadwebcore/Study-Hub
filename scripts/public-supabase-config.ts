// Build-time allowlist: Vercel's Supabase integration uses unprefixed names.
// Never expose the full server environment or service-role/provider credentials.
export function resolvePublicSupabaseConfig(env: Record<string, string | undefined>) {
  const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!url || !key) throw new Error('Supabase URL and public key are required. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, or the Vercel Supabase integration.');
  if (!/^https:\/\/[^/]+/.test(url) || url.includes('your-project-id')) throw new Error('Invalid Supabase URL.');
  if (!key.startsWith('sb_publishable_')) {
    let role: string | undefined;
    try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; } catch { /* invalid public key */ }
    if (role !== 'anon') throw new Error('Only a Supabase anon or publishable key may be exposed to the browser.');
  }
  return {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(key),
  };
}
