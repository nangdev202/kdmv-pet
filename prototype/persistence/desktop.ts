// Node side (Electron main process): JSON-file and SQLite storage, and the desktop clock.
import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename } from 'node:fs/promises';
import { uptime } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ClockReading, KeyValueStorage } from './types.ts';

/**
 * One file per key. Writes go to a temp file, are flushed, then renamed over the old one,
 * so a crash or power cut leaves either the old file or the new one.
 * Pass app.getPath('userData'). Use app.requestSingleInstanceLock() so only one process writes.
 */
export function fileStorage(directory: string): KeyValueStorage {
  const path = (key: string) => join(directory, `${key.replace(/[^\w.-]/g, '_')}.json`);
  return {
    async read(key) {
      try {
        return await readFile(path(key), 'utf8');
      } catch (error) {
        // Only "not there" means a new pet. A locked or unreadable file must not be mistaken for one.
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
    async write(key, value) {
      await mkdir(directory, { recursive: true });
      const temp = `${path(key)}.tmp`;
      const file = await open(temp, 'w');
      try {
        await file.writeFile(value, 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temp, path(key));
    },
  };
}

export function sqliteStorage(filename: string): KeyValueStorage & { close(): void } {
  const db = new DatabaseSync(filename);
  db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const select = db.prepare('SELECT value FROM kv WHERE key = ?');
  const upsert = db.prepare('INSERT INTO kv VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  return {
    read: async (key) => (select.get(key)?.value as string | undefined) ?? null,
    write: async (key, value) => void upsert.run(key, value),
    close: () => db.close(),
  };
}

// New on every launch: uptime is only trusted between checkpoints of one run.
const launchId = randomUUID();

/**
 * Within a run, system uptime (which should include time asleep) overrides the wall clock, so changing
 * the date does nothing. Between runs only the wall clock is available.
 */
export const desktopClock = (): ClockReading => ({ wallMs: Date.now(), monoMs: uptime() * 1000, bootId: launchId });
