// Base layer: poses blended with per-transition crossfades that can be interrupted at any time.
import { DEFAULT_TUNING } from './config.ts';
import { saturate } from './math.ts';
import type { ClipId, Pose } from './types.ts';

const STAND: Pose = {
  height: 0.95, pitch: 0, curl: 0, neck: 0, headPitch: 0, tailLift: 0.45, wag: 0.12, wagHz: 0.4,
  ears: 0, eyes: 1, jaw: 0, frontReach: 0, rearReach: 0, gaze: 1,
};

/** Clips as functions of their own time. Replace these with sampled animation for a real model. */
const CLIPS: Record<ClipId, (t: number) => Partial<Pose>> = {
  stand: () => ({}),
  sniff: (t) => ({ neck: 0.95 + Math.sin(t * 14) * 0.04, headPitch: -0.15, pitch: 0.12, tailLift: 0.2, gaze: 0.1 }),
  ask: (t) => ({ neck: -0.15, headPitch: -0.2, wag: 0.4, wagHz: 1.4, jaw: Math.max(0, Math.sin(t * 5)) * 0.25 }),
  eat: (t) => ({
    neck: 1.55, headPitch: -0.2, pitch: 0.12, height: 0.91, frontReach: 0.16,
    jaw: Math.abs(Math.sin(t * 11)) * 0.3, wag: 0.3, wagHz: 1.1, gaze: 0,
  }),
  happy: (t) => ({
    height: 0.95 + Math.abs(Math.sin(t * 6)) * 0.07, neck: -0.12, tailLift: 0.95,
    wag: 0.65, wagHz: 2.2, jaw: 0.25, ears: -0.1,
  }),
  sleep: () => ({
    height: 0.45, curl: 0.3, neck: 0.75, headPitch: 0.15, tailLift: -0.15, wag: 0, ears: 0.55,
    eyes: 0.05, frontReach: 0.68, rearReach: 0.22, gaze: 0,
  }),
  stretch: (t) => {
    const s = Math.sin(saturate(t / 1.6) * Math.PI);
    return { pitch: 0.35 * s, neck: -0.4 * s, frontReach: 0.4 * s, jaw: 0.6 * s, eyes: 1 - 0.8 * s, gaze: 0 };
  },
};

export const fadeSeconds = (from: ClipId, to: ClipId, fades = DEFAULT_TUNING.fades): number =>
  fades[`${from}>${to}`] ?? fades[to] ?? fades.default!;

export class Crossfader {
  target: ClipId = 'stand';
  /** Weights always add up to 1. */
  weights = new Map<ClipId, number>([['stand', 1]]);
  private times = new Map<ClipId, number>([['stand', 0]]);
  private duration = 0.35;
  private fades: Record<string, number>;

  constructor(fades: Record<string, number> = DEFAULT_TUNING.fades) {
    this.fades = fades;
  }

  play(clip: ClipId): void {
    if (clip === this.target) return;
    this.duration = fadeSeconds(this.target, clip, this.fades);
    this.target = clip;
    // Interrupting a fade keeps whatever weight each clip already has, so nothing pops.
    if (!this.weights.has(clip)) {
      this.weights.set(clip, 0);
      this.times.set(clip, 0);
    }
  }

  update(dt: number): Pose {
    const before = this.weights.get(this.target)!;
    const after = Math.min(1, before + dt / this.duration);
    const rest = before < 1 ? (1 - after) / (1 - before) : 0;
    const pose = Object.fromEntries(Object.keys(STAND).map((k) => [k, 0])) as unknown as Pose;
    for (const [clip, weight] of this.weights) {
      const next = clip === this.target ? after : weight * rest;
      if (next <= 1e-4 && clip !== this.target) {
        this.weights.delete(clip);
        continue;
      }
      this.weights.set(clip, next);
      const time = this.times.get(clip)! + dt;
      this.times.set(clip, time);
      const sample = { ...STAND, ...CLIPS[clip](time) };
      for (const k of Object.keys(STAND) as (keyof Pose)[]) pose[k] += sample[k] * next;
    }
    return pose;
  }
}
