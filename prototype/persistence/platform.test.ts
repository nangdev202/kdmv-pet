import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { desktopClock, fileStorage, sqliteStorage } from './desktop.ts';
import { loadOwned, resolveLoadout, staticFlags, type CatalogItem, type Loadout } from './entitlements.ts';
import { advance, HOUR } from './progress.ts';
import { freshSave, SaveStore } from './store.ts';
import type { KeyValueStorage } from './types.ts';
import { webStorage } from './web.ts';

const inMemory = () => {
  const map = new Map<string, string>();
  return webStorage({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) });
};

async function roundTrip(open: () => KeyValueStorage) {
  const first = new SaveStore(open());
  const { save } = await first.load(desktopClock());
  save.stats.bond = 0.77;
  await first.save(save);
  const again = await new SaveStore(open()).load(desktopClock());
  assert.equal(again.status, 'ok');
  assert.equal(again.save.stats.bond, 0.77);
}

test('saves survive a restart with JSON files, SQLite and localStorage', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pet-'));
  try {
    await roundTrip(() => fileStorage(dir));
    const databases: { close(): void }[] = [];
    await roundTrip(() => {
      const db = sqliteStorage(join(dir, 'pet.db'));
      databases.push(db);
      return db;
    });
    databases.forEach((db) => db.close());
    const web = inMemory();
    await roundTrip(() => web);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('an unreadable save is an error, not a new pet', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pet-'));
  try {
    const broken = fileStorage(join(dir, 'x'));
    await broken.write('k', 'v');
    assert.equal(await readFile(join(dir, 'x', 'k.json'), 'utf8'), 'v');
    await mkdir(join(dir, 'locked.json')); // exists, but cannot be read as a file
    await assert.rejects(fileStorage(dir).read('locked'));
    assert.equal(await broken.read('missing'), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('changing the date while the app runs earns nothing', () => {
  const start = desktopClock();
  const tampered = { ...desktopClock(), wallMs: start.wallMs + 48 * HOUR };
  const { elapsed } = advance(freshSave(start), tampered);
  assert.equal(elapsed.source, 'monotonic');
  assert.ok(elapsed.ms < 1000);
});

const catalog: CatalogItem[] = [
  { id: 'skin.tan', slot: 'skin' },
  { id: 'skin.galaxy', slot: 'skin', requires: 'pack.space' },
  { id: 'room.beach', slot: 'room', flag: 'rooms' },
];
const defaults: Loadout = { skin: 'skin.tan', accessory: 'none', breed: 'shiba', room: 'plain' };

test('unowned or flagged-off content falls back without losing the choice', () => {
  const chosen = { skin: 'skin.galaxy', room: 'room.beach' };
  assert.deepEqual(resolveLoadout(chosen, defaults, catalog, new Set(), staticFlags()), defaults);
  const unlocked = resolveLoadout(chosen, defaults, catalog, new Set(['pack.space']), staticFlags(['rooms']));
  assert.equal(unlocked.skin, 'skin.galaxy');
  assert.equal(unlocked.room, 'room.beach');
});

test('purchases still work offline, and a refund is honoured', async () => {
  const cache = inMemory();
  const offline = { fetchOwned: async (): Promise<string[]> => { throw new Error('offline'); } };
  assert.equal((await loadOwned(offline, cache)).size, 0);
  await loadOwned({ fetchOwned: async () => ['pack.space'] }, cache);
  assert.ok((await loadOwned(offline, cache)).has('pack.space'));
  await loadOwned({ fetchOwned: async () => [] }, cache);
  assert.equal((await loadOwned(offline, cache)).size, 0);
});

test('core pet logic does not depend on monetization', async () => {
  for (const file of ['progress.ts', 'store.ts', 'types.ts']) {
    assert.doesNotMatch(await readFile(new URL(file, import.meta.url), 'utf8'), /entitlements/);
  }
});
