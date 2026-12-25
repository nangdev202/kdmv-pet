// Every number worth tuning, in one place. Pass overrides to PetController:
//   new PetController(world, { tuning: { motion: { walkSpeed: 0.9 }, brain: { weights: { wander: 0 } } } })
// Units: seconds, radians, world units. Need rates are per second and sped up for demos.
import type { ActionId } from './types.ts';

export const DEFAULT_TUNING = {
  needs: {
    hungerGain: 0.004, hungerGainAsleep: 0.001, energyDrain: 0.003, energyRestore: 0.04,
    affectionDrain: 0.003, affectionWhileEnjoying: 0.05, curiosityGain: 0.008, curiosityRelief: 0.03,
  },
  brain: {
    thinkEvery: 0.25,
    margin: 0.12,        // a challenger must beat the current action by this much
    noise: 0.1,          // randomness in scores, so the pet is not clockwork
    sleepBelow: 0.2,     // energy that forces a nap
    wakeAbove: 0.95,
    sunNapBelow: 0.5,    // will doze in a sunny spot below this energy
    interestSeconds: 8,  // how long a tap or sound stays interesting
    cursorSeconds: 4,    // a cursor that has been still this long is no longer followed
    wakeLoudness: 0.7,
    area: 1.8,           // radius the pet stays within when following the cursor
    /** Multiplies each action's score. 0 disables an action. */
    weights: {
      idle: 1, wander: 1, approach: 1, investigate: 1, seekAttention: 1, beg: 1,
      eat: 1, fetch: 1, enjoy: 1, sleep: 1, wake: 1,
    } as Record<ActionId, number>,
  },
  gaze: {
    maxYaw: 1.2, maxPitchUp: 0.6, maxPitchDown: 0.5,
    behind: 1.75,        // targets further round than this are ignored
    stiffness: 60, damping: 14,
    neckShare: 0.45,     // the head does the rest
    eyeMaxYaw: 0.45, eyeMaxPitch: 0.3, eyeStiffness: 400, eyeDamping: 40,
    range: 6,            // cursor attention distance
    tiltAngle: 0.35, tiltSeconds: 1.3,
  },
  breath: { restHz: 0.4, sleepHz: 0.22, exertionHz: 0.9, depth: 0.022, sleepDepth: 0.035 },
  blink: { min: 2, max: 6, doubleChance: 0.15, seconds: 0.16, slowSeconds: 0.45 },
  ears: { stiffness: 180, damping: 10, twitchMin: 1.5, twitchMax: 5.5, twitchKick: 5, perkKick: 4 },
  tail: {
    yawStiffness: 160, yawFalloff: 25, yawDamping: 9,
    pitchStiffness: 90, pitchFalloff: 12, pitchDamping: 10,
    turnFling: 0.12,
  },
  motion: { walkSpeed: 0.65, runSpeed: 1.5, turnRate: 3, walkHz: 1.4, runHz: 2.4, duty: 0.7, stepHeight: 0.14 },
  /** Crossfade seconds by destination clip; `from>to` entries take precedence. */
  fades: {
    default: 0.35, sniff: 0.45, eat: 0.5, happy: 0.2, sleep: 1.4, stretch: 0.7, 'stretch>stand': 0.5,
  } as Record<string, number>,
};

export type Tuning = typeof DEFAULT_TUNING;
export type TuningOverrides = {
  [K in keyof Tuning]?: K extends 'brain'
    ? Partial<Omit<Tuning['brain'], 'weights'>> & { weights?: Partial<Record<ActionId, number>> }
    : Partial<Tuning[K]>;
};

export function mergeTuning(overrides: TuningOverrides = {}): Tuning {
  const merged = structuredClone(DEFAULT_TUNING);
  for (const key of Object.keys(overrides) as (keyof Tuning)[]) Object.assign(merged[key], overrides[key]);
  merged.brain.weights = { ...DEFAULT_TUNING.brain.weights, ...overrides.brain?.weights };
  return merged;
}
