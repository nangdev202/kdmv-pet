// Small engine-independent maths. Y is up; a yaw of 0 faces +Z; +X is the pet's left.

export interface Vec3 { x: number; y: number; z: number }

export const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const add = (a: Vec3, b: Vec3): Vec3 => vec(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Vec3, b: Vec3): Vec3 => vec(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: Vec3, s: number): Vec3 => vec(a.x * s, a.y * s, a.z * s);
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1));
export const flatDistance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Rotate a ground-plane offset by a yaw angle. */
export const rotateY = (a: Vec3, yaw: number): Vec3 => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return vec(a.x * c + a.z * s, a.y, a.z * c - a.x * s);
};

export const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
export const saturate = (n: number): number => clamp(n, 0, 1);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (min: number, max: number, n: number): number => {
  const t = saturate((n - min) / (max - min));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent easing. */
export const damp = (from: number, to: number, rate: number, dt: number): number =>
  lerp(from, to, 1 - Math.exp(-rate * dt));
export const angleDelta = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Damped spring for follow-through (ears, tail, head). Sub-stepped so slow frames stay stable. */
export class Spring {
  value: number;
  velocity = 0;
  private stiffness: number;
  private damping: number;

  constructor(stiffness: number, damping: number, value = 0) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.value = value;
  }

  step(target: number, dt: number): number {
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.velocity += (this.stiffness * (target - this.value) - this.damping * this.velocity) * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}

export type Rng = () => number;
/** Seeded random numbers (mulberry32), so a run can be replayed in tests. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Analytic two-bone IK. `pole` is the direction the middle joint should bend towards.
 * Out-of-reach targets are clamped, so bone lengths never stretch.
 */
export function solveTwoBone(root: Vec3, target: Vec3, pole: Vec3, upper: number, lower: number): { joint: Vec3; end: Vec3 } {
  const offset = sub(target, root);
  const reach = clamp(length(offset), Math.abs(upper - lower) + 1e-4, upper + lower - 1e-4);
  const along = length(offset) > 1e-6 ? normalize(offset) : vec(0, -1, 0);
  const side = normalize(sub(pole, scale(along, dot(pole, along))));
  const angle = Math.acos(clamp((upper * upper + reach * reach - lower * lower) / (2 * upper * reach), -1, 1));
  const joint = add(root, add(scale(along, upper * Math.cos(angle)), scale(side, upper * Math.sin(angle))));
  return { joint, end: add(root, scale(along, reach)) };
}
