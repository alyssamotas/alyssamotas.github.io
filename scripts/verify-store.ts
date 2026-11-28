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
