/**
 * Backup and restore for the browser's local tracker data.
 *
 * BROWSER FACE, NODE-TESTABLE: storage is injected so this module also runs
 * under plain Node in scripts/verify-data-transfer.ts. No DOM and no Astro.
 * In Supabase mode the data lives in the account instead, so backups only
 * cover what is stored in localStorage.
 */
import { isWeeklyGoal, type Completion, type Habit } from './habits.ts';
import { COMPLETIONS_KEY, HABITS_KEY, type KeyValueStorage } from './habit-store.ts';
import { MOODS_KEY } from './mood-store.ts';
import { isMoodEntry, type MoodEntry } from './moods.ts';

export const BACKUP_VERSION = 1;

export interface Backup {
  version: number;
  exportedAt: string;
  habits: Habit[];
  completions: Completion[];
  moods: MoodEntry[];
}

function defaultStorage(): KeyValueStorage | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}

function readArray<T>(storage: KeyValueStorage | null, key: string): T[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

/** Snapshot the three localStorage keys the trackers own. */
export function createBackup(storage: KeyValueStorage | null = defaultStorage()): Backup {
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    habits: readArray<Habit>(storage, HABITS_KEY),
    completions: readArray<Completion>(storage, COMPLETIONS_KEY),
    moods: readArray<MoodEntry>(storage, MOODS_KEY),
  };
}

export function serializeBackup(storage: KeyValueStorage | null = defaultStorage()): string {
  return JSON.stringify(createBackup(storage), null, 2);
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isText = (value: unknown): value is string => typeof value === 'string';

function isHabit(value: unknown): value is Habit {
  return (
    isRecord(value) &&
    isText(value.id) && isText(value.name) && isText(value.color) && isText(value.created_at) &&
    // optional weekly target; absent means no target, otherwise a positive int
    (value.weeklyGoal === undefined || isWeeklyGoal(value.weeklyGoal))
  );
}

function isCompletion(value: unknown): value is Completion {
  return (
    isRecord(value) &&
    isText(value.id) && isText(value.habit_id) && isText(value.created_at) &&
    isText(value.date) && DATE_KEY.test(value.date)
  );
}

function validArray<T>(value: unknown, guard: (item: unknown) => item is T, label: string): T[] {
  if (!Array.isArray(value) || !value.every(guard)) throw new Error(`Backup has malformed ${label}.`);
  return value;
}

/**
 * Parse and validate a backup before anything is written. A failed parse must
 * leave the browser's existing data untouched.
 */
export function parseBackup(text: string): Backup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!isRecord(parsed) || parsed.version !== BACKUP_VERSION) {
    throw new Error(`Unrecognized backup format (expected version ${BACKUP_VERSION}).`);
  }
  return {
    version: BACKUP_VERSION,
    exportedAt: isText(parsed.exportedAt) ? parsed.exportedAt : '',
    habits: validArray(parsed.habits, isHabit, 'habits'),
    completions: validArray(parsed.completions, isCompletion, 'completions'),
    moods: validArray(parsed.moods, isMoodEntry, 'moods'),
  };
}

/** Replace the local tracker data with a validated backup. */
export function restoreBackup(
  backup: Backup,
  storage: KeyValueStorage | null = defaultStorage()
): void {
  if (!storage) throw new Error('Local storage is unavailable in this browser.');
  if (backup.version !== BACKUP_VERSION) throw new Error('Unsupported backup version.');
  // Validate again for callers that did not go through parseBackup: a failed
  // check must never leave a half-written set of keys behind.
  const habits = validArray(backup.habits, isHabit, 'habits');
  const completions = validArray(backup.completions, isCompletion, 'completions');
  const moods = validArray(backup.moods, isMoodEntry, 'moods');
  storage.setItem(HABITS_KEY, JSON.stringify(habits));
  storage.setItem(COMPLETIONS_KEY, JSON.stringify(completions));
  storage.setItem(MOODS_KEY, JSON.stringify(moods));
}
