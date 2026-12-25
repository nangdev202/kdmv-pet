// Pure functions: elapsed time, stat curves and comeback events. No storage, no globals.
import type { ClockReading, ComebackKind, Elapsed, SaveData, Stats } from './types.ts';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
/** Longer absences change stats no further than this. */
export const MAX_OFFLINE = 14 * DAY;
/** A wall clock this far behind the high-water mark is treated as a correction, not a replay. */
const REANCHOR_AFTER = 2 * DAY;

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
export const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

export function measureElapsed(previous: ClockReading, highWaterMs: number, now: ClockReading): Elapsed {
  if (!finite(now.wallMs)) return { ms: 0, source: 'wall', flags: ['invalid'], highWaterMs };

  const done = (ms: number, source: Elapsed['source'], highWater: number, flags: Elapsed['flags'] = []): Elapsed =>
    ({ ms: Math.max(0, ms), source, flags, highWaterMs: highWater });

  // 1. Server time, if both readings have it.
  if (finite(now.serverMs) && finite(previous.serverMs)) {
    return done(now.serverMs - previous.serverMs, 'server', now.wallMs);
  }
  // 2. Same boot: the monotonic clock ignores anything the user does to the date.
  if (now.bootId !== undefined && now.bootId === previous.bootId
    && finite(now.monoMs) && finite(previous.monoMs) && now.monoMs >= previous.monoMs) {
    return done(now.monoMs - previous.monoMs, 'monotonic', now.wallMs);
  }
  // 3. Wall clock.
  const behind = highWaterMs - now.wallMs;
  if (behind > 0) {
    // Small step back: wait for the clock to catch up. Large one: the old mark was wrong, so start again.
    return done(0, 'wall', behind > REANCHOR_AFTER ? now.wallMs : highWaterMs, ['rollback']);
  }
  return done(now.wallMs - highWaterMs, 'wall', now.wallMs);
}

/**
 * Slow at first, quicker in the middle, levelling off at a floor (a Weibull curve).
 * The current value alone says where we are on the curve, so applying 1h twice equals applying 2h once.
 */
export function decay(value: number, ms: number, { floor, spanMs, shape }: { floor: number; spanMs: number; shape: number }): number {
  if (value <= floor || ms <= 0) return value;
  const fraction = (clamp01(value) - floor) / (1 - floor);
  const age = spanMs * (-Math.log(fraction)) ** (1 / shape);
  return floor + (1 - floor) * Math.exp(-(((age + ms) / spanMs) ** shape));
}

/** Fast at first, then easing into full. */
export function recover(value: number, ms: number, tauMs: number): number {
  return ms <= 0 ? value : 1 - (1 - clamp01(value)) * Math.exp(-ms / tauMs);
}

/** Tuning. `span` is roughly the time to fall about 63% of the way to the floor. */
export const CURVES = {
  satiety: { floor: 0.1, spanMs: 14 * HOUR, shape: 1.6 },
  hygiene: { floor: 0.2, spanMs: 3 * DAY, shape: 1.8 },
  bond: { floor: 0.3, spanMs: 12 * DAY, shape: 2.5 }, // barely moves for the first few days
} as const;
const ENERGY_TAU = 3 * HOUR; // the pet rests while you are away

export function progressStats(stats: Stats, ms: number): Stats {
  const t = Math.min(Math.max(0, ms), MAX_OFFLINE);
  return {
    satiety: decay(stats.satiety, t, CURVES.satiety),
    hygiene: decay(stats.hygiene, t, CURVES.hygiene),
    energy: recover(stats.energy, t, ENERGY_TAU),
    bond: decay(stats.bond, t, CURVES.bond),
  };
}

/** Highest threshold first. */
const COMEBACKS: [number, ComebackKind][] = [
  [14 * DAY, 'longReunion'],
  [3 * DAY, 'sleepyMissedYou'],
  [12 * HOUR, 'excitedGreeting'],
  [4 * HOUR, 'welcomeBack'],
];
/** After 3 days a pet with a weak bond sulks; a close one is sleepy and clingy. */
export const comebackFor = (absenceMs: number, bond: number): ComebackKind | null => {
  const kind = COMEBACKS.find(([atLeast]) => absenceMs >= atLeast)?.[1] ?? null;
  return kind === 'sleepyMissedYou' && bond < 0.5 ? 'sulking' : kind;
};

/**
 * Move a save forward to `now`. Call on launch, on resume, every few minutes while open,
 * and when going to the background.
 */
export function advance(save: SaveData, now: ClockReading): { save: SaveData; elapsed: Elapsed } {
  const elapsed = measureElapsed(save.clock, save.highWaterMs, now);
  if (elapsed.flags.includes('invalid')) return { save, elapsed };
  if (elapsed.ms > MAX_OFFLINE) elapsed.flags.push('capped');

  const kind = comebackFor(elapsed.ms, save.stats.bond); // bond as it was when you left
  // Keep an unplayed greeting unless this absence was longer.
  const pending = kind && elapsed.ms > (save.pending?.absenceMs ?? 0)
    ? { id: `${kind}:${now.wallMs}`, kind, absenceMs: elapsed.ms }
    : save.pending;

  return {
    elapsed,
    save: { ...save, stats: progressStats(save.stats, elapsed.ms), clock: { ...now }, highWaterMs: elapsed.highWaterMs, pending },
  };
}

export const acknowledge = (save: SaveData, id: string): SaveData =>
  save.pending?.id === id ? { ...save, pending: null } : save;

export type Care = 'feed' | 'bathe' | 'play' | 'pet';
const CARE: Record<Care, Partial<Stats>> = {
  feed: { satiety: 0.35 },
  bathe: { hygiene: 0.6 },
  play: { bond: 0.08, energy: -0.15, hygiene: -0.05 },
  pet: { bond: 0.03 },
};
/** Gains shrink as a stat fills, so spamming a button pays less each time. Costs apply in full. */
export function applyCare(stats: Stats, care: Care): Stats {
  const next = { ...stats };
  for (const [key, change] of Object.entries(CARE[care]) as [keyof Stats, number][]) {
    next[key] = clamp01(next[key] + (change > 0 ? change * Math.min(1, (1 - next[key]) * 2) : change));
  }
  return next;
}

/** Bridge to the behaviour controller's needs. */
export const toNeeds = (s: Stats) => ({ hunger: 1 - s.satiety, energy: s.energy, affection: s.bond });
