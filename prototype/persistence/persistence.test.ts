import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acknowledge, advance, applyCare, DAY, HOUR, measureElapsed, progressStats } from './progress.ts';
import { freshSave, migrate, SaveStore } from './store.ts';
import type { ClockReading, KeyValueStorage } from './types.ts';

const T0 = Date.UTC(2026, 0, 1);
const at = (ms: number, extra: Partial<ClockReading> = {}): ClockReading => ({ wallMs: T0 + ms, ...extra });
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

const memory = () => {
  const data = new Map<string, string>();
  const storage: KeyValueStorage = {
    read: async (key) => data.get(key) ?? null,
    write: async (key, value) => void data.set(key, value),
  };
  return { data, storage };
};

test('many small steps equal one large step', () => {
  const start = freshSave(at(0)).stats;
  let stepped = start;
  for (let i = 0; i < 72; i++) stepped = progressStats(stepped, HOUR);
  const once = progressStats(start, 72 * HOUR);
  for (const key of Object.keys(once) as (keyof typeof once)[]) near(stepped[key], once[key]);
});

test('decay starts gently, never passes its floor, and energy recovers', () => {
  const full = { satiety: 1, hygiene: 1, energy: 0.2, bond: 1 };
  const hour = progressStats(full, HOUR);
  assert.ok(hour.satiety > 0.98);
  assert.ok(hour.energy > 0.2);
  const year = progressStats(full, 365 * DAY);
  assert.ok(year.satiety >= 0.1 && year.hygiene >= 0.2 && year.bond >= 0.3);
  assert.deepEqual(year, progressStats(full, 14 * DAY), 'absence is capped');
});

test('turning the clock back earns nothing, and neither does replaying it', () => {
  let { save } = advance(freshSave(at(0)), at(10 * HOUR));
  const back = advance(save, at(5 * HOUR));
  assert.equal(back.elapsed.ms, 0);
  assert.deepEqual(back.elapsed.flags, ['rollback']);
  const forwardAgain = advance(back.save, at(10 * HOUR));
  assert.equal(forwardAgain.elapsed.ms, 0);
  assert.equal(advance(forwardAgain.save, at(11 * HOUR)).elapsed.ms, HOUR);
});

test('a clock that was far in the future does not freeze the pet', () => {
  let { save } = advance(freshSave(at(0)), at(365 * DAY)); // set a year ahead
  ({ save } = advance(save, at(HOUR)));                     // corrected
  assert.equal(advance(save, at(3 * HOUR)).elapsed.ms, 2 * HOUR);
});

test('monotonic and server time beat a tampered wall clock', () => {
  const before = at(0, { monoMs: 1000, bootId: 'a' });
  const sameBoot = measureElapsed(before, T0, at(30 * DAY, { monoMs: 1000 + HOUR, bootId: 'a' }));
  assert.equal(sameBoot.ms, HOUR);
  const rebooted = measureElapsed(before, T0, at(DAY, { monoMs: 5, bootId: 'b' }));
  assert.equal(rebooted.source, 'wall');
  const server = measureElapsed(at(0, { serverMs: T0 }), T0, at(30 * DAY, { serverMs: T0 + 2 * HOUR }));
  assert.equal(server.ms, 2 * HOUR);
});

test('an invalid clock changes nothing', () => {
  const save = freshSave(at(0));
  assert.equal(advance(save, { wallMs: NaN }).save, save);
});

test('comeback events match the absence and wait to be acknowledged', () => {
  const kind = (ms: number) => advance(freshSave(at(0)), at(ms)).save.pending?.kind;
  assert.equal(kind(HOUR), undefined);
  assert.equal(kind(12 * HOUR), 'excitedGreeting');
  assert.equal(kind(DAY), 'excitedGreeting');
  assert.equal(kind(3 * DAY), 'sulking'); // a new pet's bond is still weak
  const close = freshSave(at(0));
  close.stats.bond = 0.9;
  assert.equal(advance(close, at(3 * DAY)).save.pending?.kind, 'sleepyMissedYou');
  assert.equal(kind(20 * DAY), 'longReunion');

  const away = advance(freshSave(at(0)), at(4 * DAY)).save;
  const reopened = advance(away, at(4 * DAY + 60_000)).save; // killed before the greeting played
  assert.equal(reopened.pending?.kind, 'sulking');
  assert.equal(acknowledge(reopened, reopened.pending!.id).pending, null);
});

test('spamming care pays less each time', () => {
  const hungry = { satiety: 0.3, hygiene: 1, energy: 1, bond: 0.8 };
  const once = applyCare(hungry, 'feed');
  const twice = applyCare(once, 'feed');
  assert.ok(once.satiety - hungry.satiety > twice.satiety - once.satiety);
  assert.ok(twice.satiety <= 1);
});

test('old and damaged data become a valid save', () => {
  const old = migrate({ version: 1, lastSeen: T0, stats: { hunger: 30, energy: 50 } }, at(DAY));
  near(old.stats.satiety, 0.7);
  near(old.stats.energy, 0.5);
  assert.equal(old.clock.wallMs, T0);
  const junk = migrate({ version: 2, stats: { satiety: 'lots', bond: 9 }, clock: null }, at(0));
  assert.equal(junk.stats.satiety, 0.8);
  assert.equal(junk.stats.bond, 1);
});

test('a corrupted newest slot falls back to the previous save', async () => {
  const { data, storage } = memory();
  const store = new SaveStore(storage);
  const { save, status } = await store.load(at(0));
  assert.equal(status, 'new');
  await store.save(save);                                             // slot b
  await store.save({ ...save, stats: { ...save.stats, bond: 0.9 } }); // slot a
  data.set('pet.save.a', data.get('pet.save.a')!.slice(0, 20));       // half-written
  const again = await new SaveStore(storage).load(at(0));
  assert.equal(again.status, 'recovered');
  assert.equal(again.save.stats.bond, 0.4);
});

test('a failed write does not block the next one', async () => {
  const { storage } = memory();
  let fail = true;
  const flaky: KeyValueStorage = {
    read: storage.read,
    write: async (k, v) => { if (fail) { fail = false; throw new Error('disk full'); } await storage.write(k, v); },
  };
  const store = new SaveStore(flaky);
  const { save } = await store.load(at(0));
  await assert.rejects(store.save(save), /disk full/);
  await store.save(save);
  assert.equal((await new SaveStore(storage).load(at(0))).status, 'ok');
});
