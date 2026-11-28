/**
 * Fixture runner for the pure habit domain logic.
 * Run: node --experimental-strip-types scripts/verify-habits.ts
 */
import assert from 'node:assert/strict';
import {
  addDays,
  computeStreaks,
  monthKeys,
  shiftMonth,
  toLocalDateKey,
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
