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
}

export interface MoodLevelDefinition {
  level: MoodLevel;
  label: string;
  color: string;
}

/** Ordered worst to best. The picker renders exactly this order. */
export const MOOD_LEVELS: MoodLevelDefinition[] = [
  { level: 1, label: 'Awful', color: '#991b1b' },
  { level: 2, label: 'Bad', color: '#dc2626' },
  { level: 3, label: 'OK', color: '#d97706' },
  { level: 4, label: 'Good', color: '#65a30d' },
  { level: 5, label: 'Great', color: '#15803d' },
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
    isMoodLevel(entry.level)
  );
}

export function moodDefinition(level: MoodLevel): MoodLevelDefinition {
  // Entries are validated before they reach here; the fallback keeps a bad
  // level from turning into a render-time TypeError if that ever regresses.
  return MOOD_LEVELS[level - 1] ?? MOOD_LEVELS[2];
}
