/**
 * Storage abstraction for habits and completions.
 *
 * Two adapters share one interface:
 * - local: localStorage, usable with zero configuration (default for local dev)
 * - supabase: client-side queries, writes allowed only with an authenticated session
 *
 * This module must remain importable under plain Node: `supabase.ts` is loaded
 * lazily from getHabitStore() so its `import.meta.env` access never runs in a
 * Node process.
 */
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { isWeeklyGoal, type Completion, type Habit } from './habits.ts';

export const HABITS_KEY = 'personal_website_habits';
export const COMPLETIONS_KEY = 'personal_website_habits_completions';

export interface StoreCapabilities {
  /** False when reads are refused, e.g. signed out of the owner-only Supabase tables. */
  canRead: boolean;
  canWrite: boolean;
  mode: 'local' | 'supabase';
}

export interface HabitStore {
  readonly capabilities: StoreCapabilities;
  listHabits(): Promise<Habit[]>;
  listCompletions(): Promise<Completion[]>;
  addHabit(input: { name: string; color: string }): Promise<Habit>;
  /**
   * `weeklyGoal` (a positive integer) sets a rolling 7-day target; pass
   * `undefined` explicitly to clear it. Supabase mode persists `name`/`color`
   * only; `weeklyGoal` is a localStorage feature (roadmap #30 Phase 1.2).
   */
  updateHabit(
    id: string,
    patch: { name?: string; color?: string; weeklyGoal?: number | undefined }
  ): Promise<void>;
  deleteHabit(id: string): Promise<void>;
  toggleCompletion(habitId: string, dateKey: string): Promise<void>;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): KeyValueStorage | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}

function readJson<T>(storage: KeyValueStorage | null, key: string, fallback: T): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(storage: KeyValueStorage | null, key: string, value: unknown): void {
  storage?.setItem(key, JSON.stringify(value));
}

const nowIso = (): string => new Date().toISOString();

/** localStorage-backed store. Writes are always allowed (single browser owner). */
export function createLocalStore(storage: KeyValueStorage | null = defaultStorage()): HabitStore {
  const readHabits = (): Habit[] => readJson<Habit[]>(storage, HABITS_KEY, []);
  const readCompletions = (): Completion[] => readJson<Completion[]>(storage, COMPLETIONS_KEY, []);

  return {
    capabilities: { canRead: true, canWrite: true, mode: 'local' },

    async listHabits() {
      return readHabits();
    },

    async listCompletions() {
      return readCompletions();
    },

    async addHabit({ name, color }) {
      const habit: Habit = { id: crypto.randomUUID(), name, color, created_at: nowIso() };
      writeJson(storage, HABITS_KEY, [...readHabits(), habit]);
      return habit;
    },

    async updateHabit(id, patch) {
      const habits = readHabits().map((habit) => {
        if (habit.id !== id) return habit;
        const merged: Habit = { ...habit };
        // Provided fields override; an explicit `undefined` can't blank name/color.
        if (patch.name !== undefined) merged.name = patch.name;
        if (patch.color !== undefined) merged.color = patch.color;
        // weeklyGoal, explicit-key:
        //   key absent            → preserve existing
        //   `weeklyGoal: undefined`→ clear
        //   valid positive integer→ set
        //   present but invalid   → keep prior; never persist invalid
        if ('weeklyGoal' in patch) {
          if (patch.weeklyGoal === undefined) merged.weeklyGoal = undefined;
          else if (isWeeklyGoal(patch.weeklyGoal)) merged.weeklyGoal = patch.weeklyGoal;
          else merged.weeklyGoal = habit.weeklyGoal;
        }
        // safety net: drop anything invalid; `undefined` key dropped by JSON.
        if (merged.weeklyGoal !== undefined && !isWeeklyGoal(merged.weeklyGoal)) {
          merged.weeklyGoal = undefined;
        }
        return merged;
      });
      writeJson(storage, HABITS_KEY, habits);
    },

    async deleteHabit(id) {
      writeJson(storage, HABITS_KEY, readHabits().filter((habit) => habit.id !== id));
      writeJson(
        storage,
        COMPLETIONS_KEY,
        readCompletions().filter((completion) => completion.habit_id !== id)
      );
    },

    async toggleCompletion(habitId, dateKey) {
      const completions = readCompletions();
      const existing = completions.find(
        (completion) => completion.habit_id === habitId && completion.date === dateKey
      );
      const next = existing
        ? completions.filter((completion) => completion !== existing)
        : [...completions, { id: crypto.randomUUID(), habit_id: habitId, date: dateKey, created_at: nowIso() }];
      writeJson(storage, COMPLETIONS_KEY, next);
    },
  };
}

/**
 * Supabase-backed store. The session is the boundary for both reads and writes:
 * the tables are owner-only, so a signed-out visitor cannot see habits either.
 * RLS is the server-side enforcement once the schema is applied.
 */
export function createSupabaseStore(client: SupabaseClient, session: Session | null): HabitStore {
  const signedIn = Boolean(session);

  function requireSession(): void {
    if (!signedIn) throw new Error('Sign in to change habits.');
  }

  return {
    capabilities: { canRead: signedIn, canWrite: signedIn, mode: 'supabase' },

    async listHabits() {
      // Signed out, anon has no grants: skip the guaranteed-refused round trip.
      if (!signedIn) return [];
      const { data, error } = await client.from('habits').select('*').order('created_at');
      if (error) throw error;
      return (data ?? []) as Habit[];
    },

    async listCompletions() {
      if (!signedIn) return [];
      const { data, error } = await client.from('completions').select('*');
      if (error) throw error;
      return (data ?? []) as Completion[];
    },

    async addHabit({ name, color }) {
      requireSession();
      const habit: Habit = { id: crypto.randomUUID(), name, color, created_at: nowIso() };
      const { error } = await client.from('habits').insert(habit);
      if (error) throw error;
      return habit;
    },

    async updateHabit(id, patch) {
      requireSession();
      // Only name/color exist in the Supabase `habits` table; `weeklyGoal` is a
      // localStorage-only field (roadmap #30 Phase 1.2). Forwarding it would
      // make PostgREST reject the whole update.
      const update: { name?: string; color?: string } = {};
      if (patch.name !== undefined) update.name = patch.name;
      if (patch.color !== undefined) update.color = patch.color;
      const { error } = await client.from('habits').update(update).eq('id', id);
      if (error) throw error;
    },

    async deleteHabit(id) {
      requireSession();
      const { error } = await client.from('habits').delete().eq('id', id);
      if (error) throw error;
    },

    async toggleCompletion(habitId, dateKey) {
      requireSession();
      const { data, error } = await client
        .from('completions')
        .select('id')
        .eq('habit_id', habitId)
        .eq('date', dateKey)
        .maybeSingle();
      if (error) throw error;
      const mutation = data
        ? client.from('completions').delete().match({ habit_id: habitId, date: dateKey })
        : client.from('completions').insert({ habit_id: habitId, date: dateKey, created_at: nowIso() });
      const { error: writeError } = await mutation;
      if (writeError) throw writeError;
    },
  };
}

/** Factory: local when Supabase is unconfigured, otherwise session-aware. */
export async function getHabitStore(): Promise<HabitStore> {
  const { getSupabase } = await import('./supabase.ts');
  const client = getSupabase();
  if (!client) return createLocalStore();
  const { data } = await client.auth.getSession();
  return createSupabaseStore(client, data.session ?? null);
}
