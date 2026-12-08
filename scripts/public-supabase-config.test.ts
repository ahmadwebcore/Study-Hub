import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePublicSupabaseConfig } from './public-supabase-config.ts';
const url = 'https://example.supabase.co';
const anon = `header.${Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url')}.signature`;
test('Vercel integration exposes only URL and public key', () => {
  const result = resolvePublicSupabaseConfig({ SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: 'must-not-leak', GEMINI_API_KEY: 'must-not-leak' });
  assert.deepEqual(result, { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url), 'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(anon) });
});
test('explicit Vite values override integration defaults', () => {
  assert.equal(resolvePublicSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: 'sb_publishable_explicit', SUPABASE_URL: 'https://other.supabase.co', SUPABASE_ANON_KEY: anon })['import.meta.env.VITE_SUPABASE_ANON_KEY'], '"sb_publishable_explicit"');
});
test('missing configuration and privileged keys fail the build', () => {
  assert.throws(() => resolvePublicSupabaseConfig({}));
  for (const key of ['sb_secret_never_public', `header.${Buffer.from('{"role":"service_role"}').toString('base64url')}.signature`]) {
    assert.throws(() => resolvePublicSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key }));
  }
});
