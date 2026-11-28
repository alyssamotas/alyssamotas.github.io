import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

let supabase: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (supabase) return supabase;
  if (!supabaseUrl || !supabaseAnonKey) return null;
  supabase = createClient(supabaseUrl, supabaseAnonKey);
  return supabase;
}

export { supabaseUrl, supabaseAnonKey };

// LocalStorage fallback for development without Supabase
const STORAGE_KEY = 'personal_website_habits';

export interface Habit {
  id: string;
  name: string;
  color: string;
  created_at: string;
}

export interface Completion {
  id: string;
  habit_id: string;
  date: string; // YYYY-MM-DD
  created_at: string;
}

export function getLocalHabits(): Habit[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalHabits(habits: Habit[]) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(habits));
}

export function getLocalCompletions(): Completion[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY}_completions`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalCompletions(completions: Completion[]) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(`${STORAGE_KEY}_completions`, JSON.stringify(completions));
}