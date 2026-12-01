/**
 * Storage abstraction for daily moods.
 *
 * Mirrors habit-store.ts: a sibling store with the same capability contract.
 * - local: localStorage, one row per date, zero configuration
 * - supabase: client-side queries on the owner-only `moods` table; a signed-out
 *   store performs no network call at all, so criterion 19 holds even if a
 *   caller forgets the capability check.
 *
 * This module stays importable under plain Node: supabase.ts is imported
 * lazily by getMoodStore().
 */
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {
  isMoodEntry,
  isMoodLevel,
  normalizeMoodEntry,
  normalizeNote,
  type MoodEntry,
  type MoodLevel,
} from './moods.ts';
import type { KeyValueStorage, StoreCapabilities } from './habit-store.ts';

export const MOODS_KEY = 'personal_website_moods';

export interface MoodStore {
  readonly capabilities: StoreCapabilities;
  listMoods(): Promise<MoodEntry[]>;
  getMood(dateKey: string): Promise<MoodEntry | null>;
  /**
   * Set one day's mood. `note` is a trimmed optional free-text note:
   * omit it to preserve any existing note, pass an empty string to clear it,
   * or pass text to set it. Changing the level never silently drops a note
   * unless `note` is explicitly provided.
   */
  setMood(dateKey: string, level: MoodLevel, note?: string): Promise<void>;
  clearMood(dateKey: string): Promise<void>;
}

function defaultStorage(): KeyValueStorage | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}

function readMoods(storage: KeyValueStorage | null): MoodEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(MOODS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    // Drop rows that do not match the domain shape instead of trusting the cast.
    return Array.isArray(parsed)
      ? parsed.filter(isMoodEntry).map(normalizeMoodEntry)
      : [];
  } catch {
    return [];
  }
}

function writeMoods(storage: KeyValueStorage | null, moods: MoodEntry[]): void {
  storage?.setItem(MOODS_KEY, JSON.stringify(moods));
}

const nowIso = (): string => new Date().toISOString();

/** localStorage-backed mood store. One row per date; set replaces. */
export function createLocalMoodStore(storage: KeyValueStorage | null = defaultStorage()): MoodStore {
  return {
    capabilities: { canRead: true, canWrite: true, mode: 'local' },

    async listMoods() {
      return readMoods(storage).sort((a, b) => a.date.localeCompare(b.date));
    },

    async getMood(dateKey) {
      return readMoods(storage).find((entry) => entry.date === dateKey) ?? null;
    },

    async setMood(dateKey, level, note) {
      if (!isMoodLevel(level)) throw new Error('Unknown mood level.');
      const moods = readMoods(storage);
      const existing = moods.find((entry) => entry.date === dateKey);
      // `note === undefined` preserves; an explicit value (even '') replaces.
      const nextNote =
        note === undefined ? existing?.note : normalizeNote(note);
      const entry: MoodEntry = {
        id: existing?.id ?? crypto.randomUUID(),
        date: dateKey,
        level,
        created_at: existing?.created_at ?? nowIso(),
        ...(nextNote ? { note: nextNote } : {}),
      };
      const next = existing
        ? moods.map((candidate) => (candidate.date === dateKey ? entry : candidate))
        : [...moods, entry];
      writeMoods(storage, next);
    },

    async clearMood(dateKey) {
      writeMoods(storage, readMoods(storage).filter((entry) => entry.date !== dateKey));
    },
  };
}

/**
 * Supabase-backed mood store. Reads return nothing and issue no query when
 * signed out; writes throw the same "Sign in" error as the habit store.
 */
export function createSupabaseMoodStore(client: SupabaseClient, session: Session | null): MoodStore {
  const signedIn = Boolean(session);

  function requireSession(): void {
    if (!signedIn) throw new Error('Sign in to change your mood.');
  }

  return {
    capabilities: { canRead: signedIn, canWrite: signedIn, mode: 'supabase' },

    async listMoods() {
      if (!signedIn) return [];
      const { data, error } = await client.from('moods').select('*').order('date');
      if (error) throw error;
      return (data ?? []).filter(isMoodEntry).map(normalizeMoodEntry);
    },

    async getMood(dateKey) {
      if (!signedIn) return null;
      const { data, error } = await client
        .from('moods')
        .select('*')
        .eq('date', dateKey)
        .maybeSingle();
      if (error) throw error;
      return isMoodEntry(data) ? normalizeMoodEntry(data) : null;
    },

    async setMood(dateKey, level, note) {
      requireSession();
      // `note === undefined` preserves (column omitted); an explicit value
      // replaces, with `null` clearing it. Requires the nullable `note`
      // column from supabase/schema.sql.
      const payload: { date: string; level: MoodLevel; note?: string | null } = {
        date: dateKey,
        level,
      };
      if (note !== undefined) payload.note = normalizeNote(note) ?? null;
      const { error } = await client.from('moods').upsert(payload, { onConflict: 'date' });
      if (error) throw error;
    },

    async clearMood(dateKey) {
      requireSession();
      const { error } = await client.from('moods').delete().eq('date', dateKey);
      if (error) throw error;
    },
  };
}

/** Factory: local when Supabase is unconfigured, otherwise session-aware. */
export async function getMoodStore(): Promise<MoodStore> {
  const { getSupabase } = await import('./supabase.ts');
  const client = getSupabase();
  if (!client) return createLocalMoodStore();
  const { data } = await client.auth.getSession();
  return createSupabaseMoodStore(client, data.session ?? null);
}
