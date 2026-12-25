/** Every stat runs 0..1 and 1 is good. Hunger is `1 - satiety`. */
export interface Stats {
  satiety: number;
  hygiene: number;
  energy: number;
  bond: number;
}

export interface ClockReading {
  /** UTC milliseconds (Date.now()). Time zones and daylight saving do not affect it. The user can change it. */
  wallMs: number;
  /** A clock the user cannot set, which keeps counting during device sleep (e.g. Android elapsedRealtime). */
  monoMs?: number;
  /** Changes on every reboot. Monotonic values are only comparable within one boot. */
  bootId?: string;
  /** Time from your own server, when online. */
  serverMs?: number;
}

export type TimeSource = 'server' | 'monotonic' | 'wall';
export type ClockFlag = 'rollback' | 'capped' | 'invalid';

export interface Elapsed {
  ms: number;
  source: TimeSource;
  flags: ClockFlag[];
  /** Latest wall time already paid out, so rewinding and replaying the clock earns nothing. */
  highWaterMs: number;
}

export type ComebackKind = 'welcomeBack' | 'excitedGreeting' | 'sleepyMissedYou' | 'sulking' | 'longReunion';

export interface ComebackEvent {
  id: string; // stable, so the app can acknowledge exactly this one
  kind: ComebackKind;
  absenceMs: number;
}

export interface SaveData {
  version: 2;
  stats: Stats;
  clock: ClockReading;
  highWaterMs: number;
  /** Waits here until the greeting has actually played, even if the app is killed first. */
  pending: ComebackEvent | null;
}

/** Any key-value storage: AsyncStorage, MMKV, IndexedDB, a file per key. */
export interface KeyValueStorage {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
}
