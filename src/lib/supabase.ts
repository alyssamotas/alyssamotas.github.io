import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Habit, Completion } from './habits.ts';

// Re-exported for existing component imports; the definitions live in habits.ts.
export type { Habit, Completion };

const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

let supabase: SupabaseClient | null = null;

/** Null when PUBLIC_SUPABASE_* is unset, which is the local-only configuration. */
export function getSupabase(): SupabaseClient | null {
  if (supabase) return supabase;
  if (!supabaseUrl || !supabaseAnonKey) return null;
  supabase = createClient(supabaseUrl, supabaseAnonKey);
  return supabase;
}
