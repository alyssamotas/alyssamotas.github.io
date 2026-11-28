/**
 * Pure habit domain logic: entities, local-date keys, streak math, month grids.
 *
 * Rules for this module:
 * - No Astro imports, no Supabase imports, no runtime dependencies.
 *   It must run unchanged under plain Node (`node --experimental-strip-types`).
 * - A "day" is the browser's local calendar date. Never derive a day key from
 *   toISOString(): that is UTC and silently shifts late-evening completions.
 */

export interface Habit {
  id: string;
  name: string;
  color: string;
  created_at: string;
}

export interface Completion {
  id: string;
  habit_id: string;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  created_at: string;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Format a Date as a local-calendar YYYY-MM-DD key. */
export function toLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Parse a YYYY-MM-DD key into a local Date at midnight. */
export function parseDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Shift a date key by whole days, preserving local-calendar semantics. */
export function addDays(key: string, delta: number): string {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + delta);
  return toLocalDateKey(date);
}

/** All date keys for a calendar month (month is 1-12). */
export function monthKeys(year: number, month: number): string[] {
  const dayCount = new Date(year, month, 0).getDate();
  const keys: string[] = [];
  for (let day = 1; day <= dayCount; day += 1) {
    keys.push(toLocalDateKey(new Date(year, month - 1, day)));
  }
  return keys;
}

/** Move month by delta, handling year boundaries (month is 1-12). */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  return { year: Math.floor(total / 12), month: (total % 12 + 12) % 12 + 1 };
}

export function isCompletedOn(completions: Completion[], habitId: string, dateKey: string): boolean {
  return completions.some((completion) => completion.habit_id === habitId && completion.date === dateKey);
}

/**
 * Current streak: consecutive completed days ending today, or ending yesterday
 * when today is not marked yet. Longest streak: the best run in history,
 * including a run that is still current.
 */
export function computeStreaks(
  completionDateKeys: Iterable<string>,
  todayKey: string
): { current: number; longest: number } {
  const keys = new Set(completionDateKeys);

  let current = 0;
  let cursor = keys.has(todayKey) ? todayKey : addDays(todayKey, -1);
  while (keys.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const key of [...keys].sort()) {
    run = previous !== null && addDays(previous, 1) === key ? run + 1 : 1;
    if (run > longest) longest = run;
    previous = key;
  }

  return { current, longest: Math.max(longest, current) };
}

/** Streaks for one habit, from its completions. */
export function streaksForHabit(
  completions: Completion[],
  habitId: string,
  todayKey: string = toLocalDateKey()
): { current: number; longest: number } {
  return computeStreaks(
    completions.filter((completion) => completion.habit_id === habitId).map((completion) => completion.date),
    todayKey
  );
}
