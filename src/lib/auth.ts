/**
 * Owner authentication, dormant until Supabase is configured.
 *
 * Every function is a no-op (or a clear error) when PUBLIC_SUPABASE_* is unset,
 * so the local-first build never touches the network.
 */
import type { Session } from '@supabase/supabase-js';
import { getSupabase } from './supabase.ts';

export async function getSession(): Promise<Session | null> {
  const client = getSupabase();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session ?? null;
}

export async function signInWithMagicLink(email: string): Promise<void> {
  const client = getSupabase();
  if (!client) throw new Error('Supabase is not configured.');
  const redirectTo =
    typeof window === 'undefined' ? undefined : `${window.location.origin}${window.location.pathname}`;
  const { error } = await client.auth.signInWithOtp({
    email,
    options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const client = getSupabase();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

/** Subscribe to sign-in/out. Returns an unsubscribe function; no-op when unconfigured. */
export function onAuthStateChange(callback: (session: Session | null) => void): () => void {
  const client = getSupabase();
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}

export function isConfigured(): boolean {
  return getSupabase() !== null;
}
