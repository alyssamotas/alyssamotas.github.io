/**
 * Fixture runner for the pure habit domain logic.
 * Run: node --experimental-strip-types scripts/verify-habits.ts
 */
import assert from 'node:assert/strict';
import {
  addDays,
  completionsInLast7Days,
  computeStreaks,
  heatmapWeeks,
  isWeeklyGoal,
  monthKeys,
  monthLabelsFor,
  parseDateKey,
  shiftMonth,
  toLocalDateKey,
  weekStartKey,
  type Completion,
} from '../src/lib/habits.ts';

const checks: Array<{ name: string; run: () => void }> = [];

function check(name: string, run: () => void): void {
  checks.push({ name, run });
}

const today = '2026-11-28';

// Fixture A: three days ending yesterday, today not yet marked.
check('A: current streak counts back from yesterday', () => {
  const result = computeStreaks([addDays(today, -1), addDays(today, -2), addDays(today, -3)], today);
  assert.deepEqual(result, { current: 3, longest: 3 });
});

// Fixture B: current run of two, an older run of three.
check('B: longest streak wins over a shorter current run', () => {
  const keys = [today, addDays(today, -1), addDays(today, -4), addDays(today, -5), addDays(today, -6)];
  const result = computeStreaks(keys, today);
  assert.deepEqual(result, { current: 2, longest: 3 });
});

// Fixture C: a late-evening local timestamp stays on the same local day.
check('C: 23:30 local keys to the same local day', () => {
  const lateEvening = new Date(2026, 0, 31, 23, 30, 0);
  assert.equal(toLocalDateKey(lateEvening), '2026-01-31');
  assert.equal(toLocalDateKey(new Date(2026, 1, 1, 0, 15, 0)), '2026-02-01');
});

check('C2: streak crosses a month boundary without a gap', () => {
  const result = computeStreaks(['2026-01-31', '2026-02-01'], '2026-02-01');
  assert.deepEqual(result, { current: 2, longest: 2 });
});

check('gap resets the current streak to zero', () => {
  const result = computeStreaks(['2026-11-26'], '2026-11-28');
  assert.deepEqual(result, { current: 0, longest: 1 });
});

check('today marked continues the run', () => {
  const result = computeStreaks([today, addDays(today, -1)], today);
  assert.deepEqual(result, { current: 2, longest: 2 });
});

check('monthKeys covers month length, including February', () => {
  assert.equal(monthKeys(2026, 2).length, 28);
  assert.equal(monthKeys(2024, 2).length, 29);
  assert.equal(monthKeys(2026, 11)[0], '2026-11-01');
  assert.equal(monthKeys(2026, 11).at(-1), '2026-11-30');
});

check('shiftMonth handles year boundaries in both directions', () => {
  assert.deepEqual(shiftMonth(2026, 1, -1), { year: 2025, month: 12 });
  assert.deepEqual(shiftMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftMonth(2026, 6, -7), { year: 2025, month: 11 });
});

check('addDays crosses month and year boundaries', () => {
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

check('weekStartKey returns the Sunday of that week', () => {
  const sunday = weekStartKey(today);
  assert.equal(parseDateKey(sunday).getDay(), 0);
  assert.ok(sunday <= today);
  assert.ok(addDays(sunday, 6) >= today);
});

check('heatmapWeeks builds 52 columns of 7 Sunday-first days', () => {
  const columns = heatmapWeeks(today);
  assert.equal(columns.length, 52);
  for (const column of columns) {
    assert.equal(column.length, 7);
    const first = column[0];
    assert.ok(first !== null);
    assert.equal(parseDateKey(first).getDay(), 0);
  }
});

check('heatmapWeeks ends on today with no future days', () => {
  const columns = heatmapWeeks(today);
  const last = columns.at(-1) as Array<string | null>;
  assert.ok(last.includes(today));
  const days = columns.flat().filter((key): key is string => key !== null);
  for (const key of days) assert.ok(key <= today, `${key} is after today`);
  // Every null comes after the first null in the final column.
  const firstNull = last.indexOf(null);
  if (firstNull !== -1) {
    assert.ok(last.slice(firstNull).every((key) => key === null));
  }
});

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Independent of the implementation: find the 1st of each month in the grid and
// require its label on that exact column. Deriving the expectation from the
// column's first day would have "passed" a missing December (bug the reviewer
// caught: a column starting Nov 29 that contains Dec 1).
check('monthLabelsFor labels every month whose 1st is in the grid', () => {
  const columns = heatmapWeeks(today);
  const labels = monthLabelsFor(columns);
  assert.equal(labels.length, 52);
  const visible = labels.filter((label) => label !== '');
  assert.ok(visible.length === 12 || visible.length === 13, `got ${visible.length} month labels`);

  let boundaries = 0;
  columns.forEach((column, index) => {
    const firstOfMonth = column.find(
      (key): key is string => key !== null && key.endsWith('-01')
    );
    if (!firstOfMonth) return;
    boundaries += 1;
    const month = Number(firstOfMonth.slice(5, 7));
    assert.equal(labels[index], MONTH_NAMES[month - 1], `${firstOfMonth} should label column ${index}`);
  });
  assert.ok(boundaries >= 12, `only ${boundaries} month boundaries in the grid`);
});

check('monthLabelsFor keeps the newest month when the 1st lands mid-week', () => {
  // 2026-12-01 is a Tuesday, so the final column starts Sunday 2026-11-29.
  const columns = heatmapWeeks('2026-12-01');
  const labels = monthLabelsFor(columns);
  const decColumn = columns.findIndex((column) => column.includes('2026-12-01'));
  assert.ok(decColumn >= 0);
  assert.equal(labels[decColumn], 'Dec');
});

// Weekly goal targets: rolling 7-day window + validation.
const c = (habitId: string, date: string): Completion => ({ id: `${habitId}:${date}`, habit_id: habitId, date, created_at: 'x' });

check('completionsInLast7Days counts distinct days in a rolling 7-day window', () => {
  const today = '2026-11-28';
  const completions = [
    c('h', today), c('h', addDays(today, -1)), c('h', addDays(today, -5)), c('h', addDays(today, -6)),
    c('h', addDays(today, -6)), // duplicate day counts once
    c('h', addDays(today, -7)), // just outside the window
    c('h', addDays(today, 1)),  // future day
    c('other', today),          // different habit
  ];
  assert.equal(completionsInLast7Days(completions, 'h', today), 4);
  assert.equal(completionsInLast7Days(completions, 'h', addDays(today, -8)), 0); // window slides with today
  assert.equal(completionsInLast7Days([], 'h', today), 0);
});

check('completionsInLast7Days window spans month boundaries', () => {
  // today 2026-12-02 → window starts 2026-11-26.
  const completions = [c('h', '2026-11-26'), c('h', '2026-11-27'), c('h', '2026-11-25')];
  assert.equal(completionsInLast7Days(completions, 'h', '2026-12-02'), 2);
});

check('isWeeklyGoal accepts positive integers only', () => {
  assert.equal(isWeeklyGoal(1), true);
  assert.equal(isWeeklyGoal(7), true);
  assert.equal(isWeeklyGoal(Number.MAX_SAFE_INTEGER), true);
  assert.equal(isWeeklyGoal(Number.MAX_SAFE_INTEGER + 1), false);
  assert.equal(isWeeklyGoal(0), false);
  assert.equal(isWeeklyGoal(-1), false);
  assert.equal(isWeeklyGoal(1.5), false);
  assert.equal(isWeeklyGoal(NaN), false);
  assert.equal(isWeeklyGoal(Infinity), false);
  assert.equal(isWeeklyGoal('3'), false);
  assert.equal(isWeeklyGoal(undefined), false);
  assert.equal(isWeeklyGoal(null), false);
});

let failed = 0;
for (const { name, run } of checks) {
  try {
    run();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${name}`);
    console.error(error instanceof Error ? error.message : error);
  }
}

console.log(`\n${checks.length - failed}/${checks.length} fixtures passed`);
process.exit(failed === 0 ? 0 : 1);
