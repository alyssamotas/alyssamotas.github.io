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
  /** Optional target completions per rolling 7-day week. Absent = no target. */
  weeklyGoal?: number;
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

/** A weekly goal is a positive integer (safe); anything else means "no target". */
export function isWeeklyGoal(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

/**
 * Distinct completed days for a habit in the rolling 7-day window ending on
 * `todayKey` (inclusive): `todayKey - 6` … `todayKey`. Local-calendar keys
 * compare lexicographically because they are zero-padded YYYY-MM-DD.
 */
export function completionsInLast7Days(
  completions: Completion[],
  habitId: string,
  todayKey: string
): number {
  const startKey = addDays(todayKey, -6);
  const days = new Set<string>();
  for (const completion of completions) {
    if (completion.habit_id !== habitId) continue;
    if (completion.date < startKey || completion.date > todayKey) continue;
    days.add(completion.date);
  }
  return days.size;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** Sunday of the week containing a date key (weeks start on Sunday, like GitHub). */
export function weekStartKey(dateKey: string): string {
  return addDays(dateKey, -parseDateKey(dateKey).getDay());
}

/**
 * Columns for a GitHub-style heatmap: `weeks` columns of 7 day keys, Sunday
 * first, with the last column holding today. Days after today are null so the
 * grid ends on today instead of showing the future.
 *
 * The spec's topology table says "53-week" once, but acceptance criterion 5 and
 * Round 7 both say 52; this follows the criterion.
 */
export function heatmapWeeks(todayKey: string, weeks = 52): Array<Array<string | null>> {
  const lastWeekStart = weekStartKey(todayKey);
  const firstWeekStart = addDays(lastWeekStart, -(weeks - 1) * 7);
  const columns: Array<Array<string | null>> = [];

  for (let week = 0; week < weeks; week += 1) {
    const start = addDays(firstWeekStart, week * 7);
    const column: Array<string | null> = [];
    for (let day = 0; day < 7; day += 1) {
      const key = addDays(start, day);
      column.push(key > todayKey ? null : key);
    }
    columns.push(column);
  }

  return columns;
}

/**
 * Short month label on the column that contains the 1st of a month, else ''.
 *
 * Labelling by the column's first day loses the newest month whenever the 1st
 * lands mid-week (e.g. a column starting Nov 29 that contains Dec 1). Looking
 * for the 1st inside the column keeps that month in the header.
 */
export function monthLabelsFor(columns: Array<Array<string | null>>): string[] {
  let previousMonth = '';
  return columns.map((column) => {
    let month = '';
    for (const key of column) {
      if (key === null) break;
      if (key.endsWith('-01')) {
        month = key.slice(0, 7);
        break;
      }
    }
    if (!month) {
      const first = column.find((key): key is string => key !== null);
      if (!first) return '';
      month = first.slice(0, 7);
    }
    if (month === previousMonth) return '';
    previousMonth = month;
    return MONTH_NAMES[Number(month.slice(5, 7)) - 1];
  });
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
