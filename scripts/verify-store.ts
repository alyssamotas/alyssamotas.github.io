/**
 * Fixture runner for the habit store adapters.
 * Run: node --experimental-strip-types scripts/verify-store.ts
 */
import assert from 'node:assert/strict';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {
  COMPLETIONS_KEY,
  HABITS_KEY,
  createLocalStore,
  createSupabaseStore,
  type KeyValueStorage,
} from '../src/lib/habit-store.ts';
import {
  MOODS_KEY,
  createLocalMoodStore,
  createSupabaseMoodStore,
} from '../src/lib/mood-store.ts';
import type { MoodLevel } from '../src/lib/moods.ts';

function memoryStorage(): KeyValueStorage & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    dump: () => Object.fromEntries(map),
  };
}

const checks: Array<{ name: string; run: () => Promise<void> }> = [];
const check = (name: string, run: () => Promise<void>) => void checks.push({ name, run });

check('local store persists under the documented keys', async () => {
  const storage = memoryStorage();
  const store = createLocalStore(storage);
  assert.equal(store.capabilities.canRead, true);
  assert.equal(store.capabilities.canWrite, true);
  await store.addHabit({ name: 'Read', color: '#3b82f6' });
  assert.equal((await store.listHabits()).length, 1);
  const keys = Object.keys(storage.dump());
  assert.ok(keys.includes(HABITS_KEY), `expected ${HABITS_KEY}, got ${keys.join(',')}`);
});

check('local store deletes a habit and its completions', async () => {
  const storage = memoryStorage();
  const store = createLocalStore(storage);
  const habit = await store.addHabit({ name: 'Run', color: '#10b981' });
  await store.toggleCompletion(habit.id, '2026-11-28');
  assert.equal((await store.listCompletions()).length, 1);
  await store.deleteHabit(habit.id);
  assert.equal((await store.listHabits()).length, 0);
  assert.equal((await store.listCompletions()).length, 0);
  assert.ok(COMPLETIONS_KEY in storage.dump());
});

check('local store toggles a completion off and on', async () => {
  const store = createLocalStore(memoryStorage());
  const habit = await store.addHabit({ name: 'Stretch', color: '#ef4444' });
  await store.toggleCompletion(habit.id, '2026-11-27');
  assert.equal((await store.listCompletions()).length, 1);
  await store.toggleCompletion(habit.id, '2026-11-27');
  assert.equal((await store.listCompletions()).length, 0);
});

check('local store updates name and color', async () => {
  const store = createLocalStore(memoryStorage());
  const habit = await store.addHabit({ name: 'Old', color: '#ef4444' });
  await store.updateHabit(habit.id, { name: 'New', color: '#8b5cf6' });
  const [updated] = await store.listHabits();
  assert.equal(updated.name, 'New');
  assert.equal(updated.color, '#8b5cf6');
});

check('local store persists and clears an optional weekly goal', async () => {
  const storage = memoryStorage();
  const store = createLocalStore(storage);
  const habit = await store.addHabit({ name: 'Run', color: '#10b981' });
  assert.equal(habit.weeklyGoal, undefined);
  // set
  await store.updateHabit(habit.id, { weeklyGoal: 3 });
  assert.equal((await store.listHabits())[0]?.weeklyGoal, 3);
  // name/color-only update preserves the goal
  await store.updateHabit(habit.id, { name: 'Run daily' });
  let updated = (await store.listHabits())[0];
  assert.equal(updated?.name, 'Run daily');
  assert.equal(updated?.weeklyGoal, 3);
  // explicit undefined clears it; key is then absent from raw storage
  await store.updateHabit(habit.id, { weeklyGoal: undefined });
  updated = (await store.listHabits())[0];
  assert.equal(updated?.weeklyGoal, undefined);
  const raw = JSON.parse(storage.getItem(HABITS_KEY) as string) as Array<Record<string, unknown>>;
  assert.ok(!('weeklyGoal' in (raw[0] ?? {})), `weeklyGoal key must be absent, got ${JSON.stringify(raw[0])}`);
});

check('local store drops an invalid weekly goal instead of persisting it', async () => {
  const storage = memoryStorage();
  const store = createLocalStore(storage);
  const habit = await store.addHabit({ name: 'Run', color: '#10b981' });
  const bad = [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY];
  // no valid goal: an invalid patch never creates one
  for (const value of bad) {
    await store.updateHabit(habit.id, { weeklyGoal: value });
    assert.equal((await store.listHabits())[0]?.weeklyGoal, undefined, `weeklyGoal ${value}`);
  }
  let raw = JSON.parse(storage.getItem(HABITS_KEY) as string) as Array<Record<string, unknown>>;
  assert.ok(!('weeklyGoal' in (raw[0] ?? {})), `weeklyGoal key must be absent, got ${JSON.stringify(raw[0])}`);
  // with a valid goal set, a present-but-invalid patch preserves it; never persists invalid
  await store.updateHabit(habit.id, { weeklyGoal: 3 });
  for (const value of bad) {
    await store.updateHabit(habit.id, { weeklyGoal: value });
    assert.equal((await store.listHabits())[0]?.weeklyGoal, 3, `weeklyGoal ${value}`);
  }
  // explicit undefined clears
  await store.updateHabit(habit.id, { weeklyGoal: undefined });
  assert.equal((await store.listHabits())[0]?.weeklyGoal, undefined);
  raw = JSON.parse(storage.getItem(HABITS_KEY) as string) as Array<Record<string, unknown>>;
  assert.ok(!('weeklyGoal' in (raw[0] ?? {})), `weeklyGoal key must be absent, got ${JSON.stringify(raw[0])}`);
});

check('supabase store refuses reads and writes without a session', async () => {
  const store = createSupabaseStore({} as SupabaseClient, null);
  assert.equal(store.capabilities.canRead, false);
  assert.equal(store.capabilities.canWrite, false);
  await assert.rejects(() => store.addHabit({ name: 'Nope', color: '#000000' }), /Sign in/);
  await assert.rejects(() => store.deleteHabit('any'), /Sign in/);
  await assert.rejects(() => store.toggleCompletion('any', '2026-11-28'), /Sign in/);
});

check('supabase store permits reads and writes with a session', async () => {
  const store = createSupabaseStore({} as SupabaseClient, {} as Session);
  assert.equal(store.capabilities.canRead, true);
  assert.equal(store.capabilities.canWrite, true);
});

check('supabase updateHabit forwards name/color only, not weeklyGoal', async () => {
  const calls: Array<Record<string, unknown>> = [];
  const builder = {
    update(patch: Record<string, unknown>) {
      calls.push(patch);
      return { eq: () => Promise.resolve({ data: null, error: null }) };
    },
  };
  const client = { from: () => builder } as unknown as SupabaseClient;
  const store = createSupabaseStore(client, {} as Session);
  await store.updateHabit('any', { name: 'New', color: '#000000', weeklyGoal: 3 });
  // `weeklyGoal` is localStorage-only; forwarding it would make PostgREST reject.
  assert.deepEqual(calls, [{ name: 'New', color: '#000000' }]);
});

interface FakeMoodRow {
  id: string;
  date: string;
  level: number;
  created_at: string;
  note?: string | null;
}

/** Minimal recording stand-in for the PostgREST chains mood-store.ts uses. */
function fakeMoodClient(initial: Array<{ date: string; level: number }> = []) {
  const rows = new Map<string, FakeMoodRow>(
    initial.map((row) => [
      row.date,
      { id: crypto.randomUUID(), created_at: '2026-11-28T00:00:00.000Z', ...row },
    ])
  );
  const calls: Array<{
    op: 'select' | 'select-one' | 'upsert' | 'delete';
    date?: string;
    level?: number;
    note?: string | null;
  }> = [];

  function builder() {
    let dateFilter = '';
    const api = {
      select(_columns: string) {
        return api;
      },
      order(_column: string) {
        calls.push({ op: 'select' });
        return Promise.resolve({
          data: [...rows.values()].sort((a, b) => a.date.localeCompare(b.date)),
          error: null,
        });
      },
      eq(_column: string, value: string) {
        dateFilter = value;
        return api;
      },
      maybeSingle() {
        calls.push({ op: 'select-one', date: dateFilter });
        return Promise.resolve({ data: rows.get(dateFilter) ?? null, error: null });
      },
      upsert(row: { date: string; level: number; note?: string | null }, _options: unknown) {
        calls.push({
          op: 'upsert',
          date: row.date,
          level: row.level,
          ...(row.note !== undefined ? { note: row.note } : {}),
        });
        const existing = rows.get(row.date);
        // PostgREST only updates provided columns; `note` omitted preserves,
        // `note: null` clears, a string sets.
        rows.set(row.date, existing
          ? { ...existing, level: row.level, ...(row.note !== undefined ? { note: row.note } : {}) }
          : { id: crypto.randomUUID(), created_at: '2026-11-28T00:00:00.000Z', ...row });
        return Promise.resolve({ data: null, error: null });
      },
      delete() {
        return {
          eq(_column: string, value: string) {
            calls.push({ op: 'delete', date: value });
            rows.delete(value);
            return Promise.resolve({ data: null, error: null });
          },
        };
      },
    };
    return api;
  }

  const client = { from: (_table: string) => builder() } as unknown as SupabaseClient;
  return { client, rows, calls };
}

check('local mood store sets, changes, and clears one entry per day', async () => {
  const storage = memoryStorage();
  const store = createLocalMoodStore(storage);
  await store.setMood('2026-11-27', 4);
  assert.equal((await store.getMood('2026-11-27'))?.level, 4);
  await store.setMood('2026-11-27', 2);
  const moods = await store.listMoods();
  assert.equal(moods.length, 1);
  assert.equal(moods[0].level, 2);
  assert.ok(MOODS_KEY in storage.dump());
  await store.clearMood('2026-11-27');
  assert.equal(await store.getMood('2026-11-27'), null);
  assert.equal((await store.listMoods()).length, 0);
});

check('local mood store saves, preserves, trims, and clears an optional note', async () => {
  const storage = memoryStorage();
  const store = createLocalMoodStore(storage);
  // Set a note when saving a mood.
  await store.setMood('2026-11-27', 4, 'slept poorly, felt ok anyway');
  assert.equal((await store.getMood('2026-11-27'))?.note, 'slept poorly, felt ok anyway');
  // Re-setting the level without `note` preserves the note.
  await store.setMood('2026-11-27', 5);
  let entry = await store.getMood('2026-11-27');
  assert.equal(entry?.level, 5);
  assert.equal(entry?.note, 'slept poorly, felt ok anyway');
  // An explicit string replaces; it is trimmed.
  await store.setMood('2026-11-27', 5, '  great  ');
  assert.equal((await store.getMood('2026-11-27'))?.note, 'great');
  // An explicit empty string clears; `note` is then absent, not ''.
  await store.setMood('2026-11-27', 5, '');
  entry = await store.getMood('2026-11-27');
  assert.equal(entry?.note, undefined);
  assert.ok(!('note' in (entry as object)), `note key must be absent, got ${JSON.stringify(entry)}`);
  assert.equal(entry?.level, 5);
});

check('local mood store drops a row whose note is not a string', async () => {
  const storage = memoryStorage();
  storage.setItem(MOODS_KEY, JSON.stringify([
    { id: 'a', date: '2026-11-27', level: 3, created_at: 'x', note: 5 },
    { id: 'b', date: '2026-11-26', level: 3, created_at: 'x', note: 'fine' },
    { id: 'c', date: '2026-11-25', level: 3, created_at: 'x', note: null },
  ]));
  const store = createLocalMoodStore(storage);
  const moods = await store.listMoods();
  assert.equal(moods.length, 2);
  assert.equal(moods.find((m) => m.id === 'b')?.note, 'fine');
  assert.equal(moods.find((m) => m.id === 'c')?.note, undefined);
});

check('local mood store rejects a level outside the five', async () => {
  const store = createLocalMoodStore(memoryStorage());
  await assert.rejects(() => store.setMood('2026-11-27', 9 as MoodLevel), /level/);
});

check('local mood store drops malformed stored rows', async () => {
  const storage = memoryStorage();
  storage.setItem(MOODS_KEY, JSON.stringify([
    { id: 'a', date: '2026-11-27', level: 7, created_at: 'x' },
    { id: 'b', date: 'not-a-date', level: 2, created_at: 'x' },
    { id: 'c', date: '2026-11-26', level: 3, created_at: 'x' },
  ]));
  const store = createLocalMoodStore(storage);
  const moods = await store.listMoods();
  assert.equal(moods.length, 1);
  assert.equal(moods[0].date, '2026-11-26');
  assert.equal(await store.getMood('2026-11-27'), null);
});

check('supabase mood store issues no read when signed out', async () => {
  const { client, calls } = fakeMoodClient();
  const store = createSupabaseMoodStore(client, null);
  assert.equal(store.capabilities.canRead, false);
  assert.equal(store.capabilities.canWrite, false);
  assert.deepEqual(await store.listMoods(), []);
  assert.equal(await store.getMood('2026-11-27'), null);
  await assert.rejects(() => store.setMood('2026-11-27', 3), /Sign in/);
  await assert.rejects(() => store.clearMood('2026-11-27'), /Sign in/);
  assert.equal(calls.length, 0);
});

check('supabase mood store maps an optional note', async () => {
  const { client, rows } = fakeMoodClient();
  const store = createSupabaseMoodStore(client, {} as Session);
  // No note on insert; then set; then clear with an empty string.
  await store.setMood('2026-11-27', 4);
  assert.equal((await store.getMood('2026-11-27'))?.note, undefined);
  await store.setMood('2026-11-27', 4, '  fine  ');
  assert.equal((await store.getMood('2026-11-27'))?.note, 'fine');
  // Omitting `note` preserves; changing level keeps it.
  await store.setMood('2026-11-27', 5);
  const entry = await store.getMood('2026-11-27');
  assert.equal(entry?.level, 5);
  assert.equal(entry?.note, 'fine');
  // Explicit empty string clears (column set to null).
  await store.setMood('2026-11-27', 5, '');
  assert.equal(rows.get('2026-11-27')?.note ?? null, null);
  assert.equal((await store.getMood('2026-11-27'))?.note, undefined);
});

check('supabase mood store set/change/clear maps to upsert, upsert, delete', async () => {
  const { client, rows, calls } = fakeMoodClient();
  const store = createSupabaseMoodStore(client, {} as Session);
  assert.equal(store.capabilities.canWrite, true);
  await store.setMood('2026-11-27', 5);
  await store.setMood('2026-11-27', 2);
  assert.equal(rows.get('2026-11-27')?.level, 2);
  assert.equal((await store.getMood('2026-11-27'))?.level, 2);
  await store.clearMood('2026-11-27');
  assert.equal(rows.has('2026-11-27'), false);
  assert.deepEqual(calls, [
    { op: 'upsert', date: '2026-11-27', level: 5 },
    { op: 'upsert', date: '2026-11-27', level: 2 },
    { op: 'select-one', date: '2026-11-27' },
    { op: 'delete', date: '2026-11-27' },
  ]);
});

let failed = 0;
for (const { name, run } of checks) {
  try {
    await run();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${name}`);
    console.error(error instanceof Error ? error.message : error);
  }
}

console.log(`\n${checks.length - failed}/${checks.length} fixtures passed`);
process.exit(failed === 0 ? 0 : 1);
