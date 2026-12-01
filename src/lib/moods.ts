/**
 * Pure mood domain: five ordered levels, one entry per local calendar day.
 *
 * Like habits.ts this module has no Astro, Supabase, or runtime dependencies,
 * so it runs unchanged under plain Node.
 */

export type MoodLevel = 1 | 2 | 3 | 4 | 5;

export interface MoodEntry {
  id: string;
  /** Local calendar day, YYYY-MM-DD. Unique per owner. */
  date: string;
  level: MoodLevel;
  created_at: string;
  /** Optional free-text note for the day. Trimmed; absent when empty. */
  note?: string;
}

export interface MoodLevelDefinition {
  level: MoodLevel;
  label: string;
  color: string;
}

/** Ordered worst to best. The picker renders exactly this order. */
export const MOOD_LEVELS: MoodLevelDefinition[] = [
  { level: 1, label: 'Awful', color: '#fca5a5' },
  { level: 2, label: 'Bad', color: '#fdba74' },
  { level: 3, label: 'OK', color: '#fcd34d' },
  { level: 4, label: 'Good', color: '#bef264' },
  { level: 5, label: 'Great', color: '#86efac' },
];

export function isMoodLevel(value: number): value is MoodLevel {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

/**
 * Structural check for a stored row. Storage is user-writable (localStorage) or
 * arrives over the wire, so a stale or tampered row must be dropped rather than
 * allowed to throw inside rendering.
 */
export function isMoodEntry(value: unknown): value is MoodEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.created_at === 'string' &&
    typeof entry.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
    typeof entry.level === 'number' &&
    isMoodLevel(entry.level) &&
    // Optional note. Storage is user-writable (localStorage) and a nullable
    // database column yields `null`, so both are tolerated here and cleaned
    // up by normalizeMoodEntry(); any other type marks the row malformed.
    (entry.note === undefined || entry.note === null || typeof entry.note === 'string')
  );
}

/** Trim a note; empty, `null`, or absent means no note. Null-safe. */
export function normalizeNote(note: string | null | undefined): string | undefined {
  if (note === undefined || note === null) return undefined;
  const trimmed = note.trim();
  return trimmed === '' ? undefined : trimmed;
}

/**
 * Canonical shape for a stored entry: only the known fields, `note` present
 * only as a trimmed non-empty string. Input is already validated by
 * isMoodEntry(); this strips `note: null` from nullable sources.
 */
export function normalizeMoodEntry(entry: MoodEntry): MoodEntry {
  const note = typeof entry.note === 'string' ? normalizeNote(entry.note) : undefined;
  const base: MoodEntry = {
    id: entry.id,
    date: entry.date,
    level: entry.level,
    created_at: entry.created_at,
  };
  return note ? { ...base, note } : base;
}

export function moodDefinition(level: MoodLevel): MoodLevelDefinition {
  // Entries are validated before they reach here; the fallback keeps a bad
  // level from turning into a render-time TypeError if that ever regresses.
  return MOOD_LEVELS[level - 1] ?? MOOD_LEVELS[2];
}
