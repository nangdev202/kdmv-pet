// Crash-safe, versioned saving. Writes alternate between two slots, so a half-written
// save can never destroy the last good one.
import { clamp01 } from './progress.ts';
import type { ClockReading, ComebackEvent, KeyValueStorage, SaveData, Stats } from './types.ts';

const SLOTS = ['pet.save.a', 'pet.save.b'] as const;

export const freshSave = (now: ClockReading): SaveData => ({
  version: 2,
  stats: { satiety: 0.8, hygiene: 1, energy: 1, bond: 0.4 },
  clock: { ...now },
  highWaterMs: now.wallMs,
  pending: null,
});

/** FNV-1a. Catches corruption; it is NOT protection against someone editing the save. */
function checksum(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Turn any older or damaged payload into a valid current save. */
export function migrate(raw: unknown, now: ClockReading): SaveData {
  const fresh = freshSave(now);
  if (!isObject(raw)) return fresh;
  // Version 1 stored 0..100 `hunger`, and `lastSeen` instead of a clock reading.
  const v1 = raw.version === 1;
  const stats = isObject(raw.stats) ? raw.stats : {};
  const stat = (key: keyof Stats, value: unknown = stats[key]) =>
    clamp01(num(v1 && typeof value === 'number' ? value / 100 : value, fresh.stats[key]));
  const clock = isObject(raw.clock) ? (raw.clock as unknown as ClockReading) : null;
  const wallMs = num(v1 ? raw.lastSeen : clock?.wallMs, now.wallMs);
  const pending = isObject(raw.pending) && typeof raw.pending.id === 'string'
    ? (raw.pending as unknown as ComebackEvent) : null;
  return {
    version: 2,
    stats: {
      satiety: v1 && typeof stats.hunger === 'number' ? clamp01(1 - stats.hunger / 100) : stat('satiety'),
      hygiene: stat('hygiene'),
      energy: stat('energy'),
      bond: stat('bond'),
    },
    clock: { ...clock, wallMs },
    highWaterMs: num(raw.highWaterMs, wallMs),
    pending,
  };
}

interface Slot { sequence: number; payload: unknown; version: number }

function parseSlot(text: string | null): Slot | null {
  if (!text) return null;
  try {
    const { sequence, body, sum } = JSON.parse(text);
    if (typeof body !== 'string' || checksum(`${sequence}:${body}`) !== sum) return null;
    const payload = JSON.parse(body);
    return { sequence, payload, version: num(payload?.version, 0) };
  } catch {
    return null;
  }
}

export class SaveStore {
  private storage: KeyValueStorage;
  private sequence = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }

  /** Call once before the first save. */
  async load(now: ClockReading): Promise<{ save: SaveData; status: 'ok' | 'new' | 'recovered' }> {
    const texts = await Promise.all(SLOTS.map((key) => this.storage.read(key)));
    const slots = texts.map(parseSlot).filter((s): s is Slot => s !== null).sort((a, b) => b.sequence - a.sequence);
    const newest = slots[0];
    // A save from a newer app version must not be overwritten by an older one.
    if (newest && newest.version > 2) throw new Error('Save was written by a newer version of the app.');
    const damaged = texts.filter(Boolean).length > slots.length;
    this.sequence = newest?.sequence ?? 0;
    if (!newest) return { save: freshSave(now), status: damaged ? 'recovered' : 'new' };
    return { save: migrate(newest.payload, now), status: damaged ? 'recovered' : 'ok' };
  }

  /** Saves run one at a time, in call order. A failed write leaves the previous slot intact. */
  save(data: SaveData): Promise<void> {
    const body = JSON.stringify(data);
    const write = this.queue.then(async () => {
      const sequence = this.sequence + 1;
      const record = JSON.stringify({ sequence, body, sum: checksum(`${sequence}:${body}`) });
      await this.storage.write(SLOTS[sequence % 2]!, record);
      this.sequence = sequence; // only after success, so a retry reuses the same slot
    });
    this.queue = write.catch(() => {}); // one failure must not block later saves
    return write;
  }
}
