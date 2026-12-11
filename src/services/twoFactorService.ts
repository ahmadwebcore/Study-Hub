import { createAuthenticatorFlow } from './prepareAuthenticator';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type { TwoFactorConfig } from './prepareAuthenticator';
export const twoFactorService = createAuthenticatorFlow(supabase.auth, isSupabaseConfigured);
