import type { Vec3 } from './math.ts';

/** All needs run 0..1. */
export interface Needs {
  hunger: number;    // 0 full, 1 starving
  energy: number;    // 0 exhausted, 1 rested
  affection: number; // 0 lonely, 1 loved
  curiosity: number; // 0 content, 1 itching to explore
}

export type ActionId =
  | 'idle' | 'wander' | 'approach' | 'investigate' | 'seekAttention' | 'beg'
  | 'eat' | 'fetch' | 'enjoy' | 'sleep' | 'wake';

/** Base animation clips. An action plays one of these, or walks to reach somewhere. */
export type ClipId = 'stand' | 'sniff' | 'ask' | 'eat' | 'happy' | 'sleep' | 'stretch';

/** What the pet can perceive. The host engine fills this in every frame. */
export interface World {
  camera: Vec3;
  hand: Vec3 | null; // the user's finger or mouse cursor, as a point in the scene
  bowl: Vec3 | null;
  ball: Vec3 | null;
  sunSpot?: Vec3 | null; // a favourite warm place to nap
  ground: (x: number, z: number) => number; // terrain height
}

export type PetEvent =
  | { type: 'pet' }
  | { type: 'tap'; position: Vec3 }
  | { type: 'sound'; position: Vec3; loudness: number }; // loudness 0..1

/** Things the pet did that the host should react to. */
export type Outcome = 'ateFood' | 'fetchedBall';

/** Continuous values that base clips define and the crossfader blends. */
export interface Pose {
  height: number; pitch: number; curl: number; neck: number; headPitch: number;
  tailLift: number; wag: number; wagHz: number; ears: number; eyes: number; jaw: number;
  frontReach: number; rearReach: number; gaze: number; // gaze: how free the head is to look around
}

/** Order of legs everywhere: front-left, front-right, rear-left, rear-right. */
export type Quad<T> = [T, T, T, T];

/** Everything an engine needs to draw one frame. Angles are radians; positive pitch is nose down. */
export interface PetFrame {
  position: Vec3; // ground position of the body centre
  yaw: number;
  hipY: number;   // world height of the hips
  pitch: number;
  roll: number;
  curl: number;
  neck: { pitch: number; yaw: number };
  head: { pitch: number; yaw: number; roll: number };
  jaw: number;
  eyes: { yaw: number; pitch: number }; // pupil direction, relative to the head
  eyeOpen: number;
  breath: number; // chest scale, about 1
  ears: [number, number];
  tail: { pitch: number; yaw: number }[];
  feet: Quad<Vec3>; // world-space IK targets
  action: ActionId;
}
