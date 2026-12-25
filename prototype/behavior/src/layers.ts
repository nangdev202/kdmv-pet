// Additive layers on top of the base pose: breathing, blinking, gaze, head tilt, ear and tail physics.
import type { Tuning } from './config.ts';
import { angleDelta, clamp, flatDistance, lerp, saturate, Spring, type Rng, type Vec3 } from './math.ts';
import type { PetEvent, Pose, World } from './types.ts';

export interface Gaze { yaw: number; pitch: number; roll: number; eyeYaw: number; eyePitch: number }

export class Life {
  private rng: Rng;
  private t: Tuning;
  private breathPhase = 0;
  private blinkIn = 2;
  private blinkTime = 0;
  private twitchIn = 3;
  private wagPhase = 0;
  private tiltFor = 0;
  private tiltSide = 1;
  private noticed: Vec3 | null = null;
  private noticedFor = 0;
  private hand: Vec3 | null = null;
  private handStillFor = Infinity;
  private glanceIn = 0;
  private watchCamera = true;

  private gazeYaw: Spring;
  private gazePitch: Spring;
  private eyeYaw: Spring;
  private eyePitch: Spring;
  private tilt = new Spring(80, 12);
  private ears: [Spring, Spring];
  private tail: { yaw: Spring; pitch: Spring }[];

  constructor(rng: Rng, tuning: Tuning) {
    this.rng = rng;
    this.t = tuning;
    const { gaze, ears, tail } = tuning;
    this.gazeYaw = new Spring(gaze.stiffness, gaze.damping);
    this.gazePitch = new Spring(gaze.stiffness, gaze.damping);
    this.eyeYaw = new Spring(gaze.eyeStiffness, gaze.eyeDamping);
    this.eyePitch = new Spring(gaze.eyeStiffness, gaze.eyeDamping);
    this.ears = [new Spring(ears.stiffness, ears.damping), new Spring(ears.stiffness, ears.damping)];
    // Softer springs further down the tail give follow-through.
    this.tail = [0, 1, 2, 3].map((i) => ({
      yaw: new Spring(tail.yawStiffness - i * tail.yawFalloff, tail.yawDamping),
      pitch: new Spring(tail.pitchStiffness - i * tail.pitchFalloff, tail.pitchDamping),
    }));
  }

  /** Instant acknowledgement of input. It plays even while the pet is busy eating or asleep. */
  notify(event: PetEvent): void {
    for (const ear of this.ears) ear.velocity -= this.t.ears.perkKick;
    if (event.type === 'pet') {
      this.blinkTime = this.t.blink.slowSeconds;
      return;
    }
    this.noticed = { ...event.position };
    this.noticedFor = 3;
    this.tiltFor = this.t.gaze.tiltSeconds;
    this.tiltSide = this.rng() < 0.5 ? -1 : 1;
  }

  /** What the pet is looking at, most compelling first. */
  attention(dt: number, world: World, position: Vec3): Vec3 | null {
    const { hand } = world;
    const moved = hand !== null && (this.hand === null || flatDistance(hand, this.hand) + Math.abs(hand.y - this.hand.y) > 0.02);
    this.handStillFor = moved ? 0 : this.handStillFor + dt;
    if (moved || !hand) this.hand = hand && { ...hand };

    if (this.noticedFor > 0) return this.noticed;
    if (hand && this.handStillFor < this.t.brain.cursorSeconds && flatDistance(hand, position) < this.t.gaze.range) return hand;
    return this.watchCamera ? world.camera : null;
  }

  breathing(dt: number, asleep: boolean, exertion: number): number {
    const b = this.t.breath;
    const hz = asleep ? b.sleepHz : b.restHz + exertion * b.exertionHz;
    this.breathPhase = (this.breathPhase + dt * hz) % 1;
    return 1 + Math.sin(this.breathPhase * Math.PI * 2) * (asleep ? b.sleepDepth : b.depth);
  }

  eyes(dt: number, open: number, affection: number): number {
    const b = this.t.blink;
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkTime = affection > 0.85 ? b.slowSeconds : b.seconds; // a contented slow blink
      this.blinkIn = this.rng() < b.doubleChance ? 0.3 : b.min + this.rng() * (b.max - b.min);
    }
    const lid = this.blinkTime > 0 ? 0.92 : 0;
    this.blinkTime -= dt;
    return open * (1 - lid);
  }

  /** Eyes snap to the target first; the head follows and the eyes settle back towards centre. */
  gaze(dt: number, head: Vec3, yaw: number, pose: Pose, target: Vec3 | null): Gaze {
    const g = this.t.gaze;
    this.noticedFor -= dt;
    this.tiltFor -= dt;
    this.glanceIn -= dt;
    if (this.glanceIn <= 0) {
      this.watchCamera = this.rng() < 0.65;
      this.glanceIn = 1.5 + this.rng() * 3;
    }

    let turn = 0;
    let rise = 0;
    if (target) {
      const dx = target.x - head.x, dy = target.y - head.y, dz = target.z - head.z;
      const bearing = angleDelta(yaw, Math.atan2(dx, dz));
      if (Math.abs(bearing) < g.behind) { // ignore things behind it instead of wringing its neck
        turn = bearing;
        rise = -Math.atan2(dy, Math.hypot(dx, dz));
      }
    }
    const headYaw = this.gazeYaw.step(clamp(turn, -g.maxYaw, g.maxYaw) * pose.gaze, dt);
    const headPitch = this.gazePitch.step(clamp(rise, -g.maxPitchUp, g.maxPitchDown) * pose.gaze, dt);
    const awake = pose.eyes > 0.5 ? 1 : 0;
    return {
      yaw: headYaw,
      pitch: headPitch,
      roll: this.tilt.step(this.tiltFor > 0 ? this.tiltSide * g.tiltAngle * pose.gaze : 0, dt),
      eyeYaw: this.eyeYaw.step(clamp(turn - headYaw, -g.eyeMaxYaw, g.eyeMaxYaw) * awake, dt),
      eyePitch: this.eyePitch.step(clamp(rise - headPitch, -g.eyeMaxPitch, g.eyeMaxPitch) * awake, dt),
    };
  }

  earAngles(dt: number, rest: number, headTurnSpeed: number): [number, number] {
    const e = this.t.ears;
    this.twitchIn -= dt;
    if (this.twitchIn <= 0) {
      this.ears[this.rng() < 0.5 ? 0 : 1].velocity += e.twitchKick;
      this.twitchIn = e.twitchMin + this.rng() * (e.twitchMax - e.twitchMin);
    }
    const drag = clamp(headTurnSpeed * 0.05, -0.2, 0.2);
    return [this.ears[0].step(rest + drag, dt), this.ears[1].step(rest - drag, dt)];
  }

  tailAngles(dt: number, pose: Pose, turnRate: number, bounce: number): { pitch: number; yaw: number }[] {
    this.wagPhase += dt * pose.wagHz * Math.PI * 2;
    const swing = Math.sin(this.wagPhase) * pose.wag;
    let previous = 0;
    return this.tail.map((segment, i) => {
      // Each segment chases the one before it; turning flings the tail outwards.
      const yawTarget = i === 0 ? swing - turnRate * this.t.tail.turnFling : previous * 0.55;
      previous = segment.yaw.step(yawTarget, dt);
      const lift = i === 0 ? pose.tailLift : pose.tailLift * 0.22;
      return { yaw: previous, pitch: segment.pitch.step(lift - clamp(bounce, -1, 1) * 0.1, dt) };
    });
  }

  /** Cheerfulness nudges the tail even when the clip does not wag. */
  static moodWag(pose: Pose, affection: number): Pose {
    const extra = saturate((affection - 0.6) * 2.5) * (pose.gaze > 0.5 ? 1 : 0);
    return { ...pose, wag: pose.wag + 0.15 * extra, wagHz: lerp(pose.wagHz, Math.max(pose.wagHz, 1.2), extra) };
  }
}
