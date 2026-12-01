/**
 * Fixture runner for local data export/import.
 * Run: node --experimental-strip-types scripts/verify-data-transfer.ts
 */
import assert from 'node:assert/strict';
import type { KeyValueStorage } from '../src/lib/habit-store.ts';
import { COMPLETIONS_KEY, HABITS_KEY } from '../src/lib/habit-store.ts';
import { MOODS_KEY } from '../src/lib/mood-store.ts';
import {
  BACKUP_VERSION,
  createBackup,
  parseBackup,
  restoreBackup,
  serializeBackup,
  type Backup,
} from '../src/lib/data-transfer.ts';

const checks: Array<{ name: string; run: () => void }> = [];
function check(name: string, run: () => void): void {
  checks.push({ name, run });
}

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
}

const habit = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Read',
  color: '#93c5fd',
  created_at: '2026-11-01T08:00:00.000Z',
};
const completion = {
  id: '22222222-2222-4222-8222-222222222222',
  habit_id: habit.id,
  date: '2026-11-28',
  created_at: '2026-11-28T22:30:00.000Z',
};
const mood = {
  id: '33333333-3333-4333-8333-333333333333',
  date: '2026-11-28',
  level: 4 as const,
  created_at: '2026-11-28T22:31:00.000Z',
};

function populated(): MemoryStorage {
  const storage = new MemoryStorage();
  storage.setItem(HABITS_KEY, JSON.stringify([habit]));
  storage.setItem(COMPLETIONS_KEY, JSON.stringify([completion]));
  storage.setItem(MOODS_KEY, JSON.stringify([mood]));
  return storage;
}

check('empty storage exports a versioned, empty backup', () => {
  const backup = createBackup(new MemoryStorage());
  assert.equal(backup.version, BACKUP_VERSION);
  assert.equal(typeof backup.exportedAt, 'string');
  assert.deepEqual(backup.habits, []);
  assert.deepEqual(backup.completions, []);
  assert.deepEqual(backup.moods, []);
});

check('serialized backup contains all three local keys worth of data', () => {
  const text = serializeBackup(populated());
  const parsed = JSON.parse(text) as Record<string, unknown>;
  assert.deepEqual(parsed.habits, [habit]);
  assert.deepEqual(parsed.completions, [completion]);
  assert.deepEqual(parsed.moods, [mood]);
});

check('a backup round-trips into a fresh browser', () => {
  const original = parseBackup(serializeBackup(populated()));
  const target = new MemoryStorage();
  restoreBackup(original, target);
  const restored = createBackup(target);
  assert.deepEqual(restored.habits, original.habits);
  assert.deepEqual(restored.completions, original.completions);
  assert.deepEqual(restored.moods, original.moods);
});

check('restore replaces all three keys, including empty arrays', () => {
  const target = populated();
  const backup = parseBackup(serializeBackup(new MemoryStorage()));
  restoreBackup(backup, target);
  assert.deepEqual(JSON.parse(target.getItem(HABITS_KEY) as string), []);
  assert.deepEqual(JSON.parse(target.getItem(COMPLETIONS_KEY) as string), []);
  assert.deepEqual(JSON.parse(target.getItem(MOODS_KEY) as string), []);
});

check('invalid JSON is rejected without touching storage', () => {
  const target = populated();
  const before = [...target.values.entries()];
  assert.throws(() => parseBackup('{oops'), /not valid JSON/);
  assert.deepEqual([...target.values.entries()], before);
});

check('unsupported versions are rejected', () => {
  assert.throws(() => parseBackup('{"version":99,"habits":[],"completions":[],"moods":[]}'), /Unrecognized backup format/);
});

check('malformed rows are rejected before restore', () => {
  const base = { version: BACKUP_VERSION, exportedAt: '', habits: [], completions: [], moods: [] };
  assert.throws(() => parseBackup(JSON.stringify({ ...base, habits: [{ name: 'no id' }] })), /malformed habits/);
  assert.throws(
    () => parseBackup(JSON.stringify({ ...base, completions: [{ ...completion, date: '11/28/2026' }] })),
    /malformed completions/
  );
  assert.throws(() => parseBackup(JSON.stringify({ ...base, moods: [{ date: '2026-11-28', level: 9 }] })), /malformed moods/);
});

check('weekly goal targets survive backup/restore round-trip', () => {
  const storage = new MemoryStorage();
  const withGoal = { ...habit, weeklyGoal: 4 };
  storage.setItem(HABITS_KEY, JSON.stringify([withGoal]));
  const original = parseBackup(serializeBackup(storage));
  const target = new MemoryStorage();
  restoreBackup(original, target);
  assert.deepEqual(createBackup(target).habits, [withGoal]);
});

check('a malformed weekly goal is rejected before restore', () => {
  const base = { version: BACKUP_VERSION, exportedAt: '', habits: [], completions: [], moods: [] };
  for (const weeklyGoal of [0, -1, 1.5, '3', null]) {
    assert.throws(
      () => parseBackup(JSON.stringify({ ...base, habits: [{ ...habit, weeklyGoal }] })),
      /malformed habits/,
      `weeklyGoal ${JSON.stringify(weeklyGoal)} should be rejected`
    );
  }
});

check('mood notes survive backup/restore round-trip', () => {
  const storage = new MemoryStorage();
  const withNote = { ...mood, note: 'slept poorly, felt ok anyway' };
  storage.setItem(MOODS_KEY, JSON.stringify([withNote]));
  const original = parseBackup(serializeBackup(storage));
  const target = new MemoryStorage();
  restoreBackup(original, target);
  const restored = createBackup(target);
  assert.deepEqual(restored.moods, [withNote]);
  assert.equal(restored.moods[0].note, 'slept poorly, felt ok anyway');
});

check('restore validates again for callers that skip parseBackup', () => {
  const target = populated();
  const before = [...target.values.entries()];
  const bad = {
    version: BACKUP_VERSION,
    exportedAt: '',
    habits: [{ name: 'no id' }],
    completions: [],
    moods: [],
  } as unknown as Backup;
  assert.throws(() => restoreBackup(bad, target), /malformed habits/);
  assert.deepEqual([...target.values.entries()], before);
});

check('a backup written by an older, valid shape is accepted without exportedAt', () => {
  const parsed = parseBackup(
    JSON.stringify({ version: BACKUP_VERSION, habits: [], completions: [], moods: [] })
  );
  assert.equal(parsed.exportedAt, '');
  assert.deepEqual(parsed.habits, []);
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
