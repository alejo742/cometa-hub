import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

// Only these two public values reach the bundle (see vite.config.ts: envDir/envPrefix).
// The publishable key is designed to be public; Row Level Security is the access boundary.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabase: SupabaseClient<Database> | null =
  url && key
    ? createClient<Database>(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } })
    : null;

export const backendConfigured = supabase !== null;

export function requireSupabase(): SupabaseClient<Database> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  return supabase;
}
