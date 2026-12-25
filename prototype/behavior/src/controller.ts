// The public entry point. Call notify() for user input and update() once per frame.
import { Crossfader } from './animator.ts';
import { Brain } from './brain.ts';
import { mergeTuning, type TuningOverrides } from './config.ts';
import { Life } from './layers.ts';
import { BODY, Locomotion } from './locomotion.ts';
import { add, createRng, damp, rotateY, vec } from './math.ts';
import type { Needs, Outcome, PetEvent, PetFrame, Quad, World } from './types.ts';
import type { Vec3 } from './math.ts';

export interface PetOptions { seed?: number; needs?: Partial<Needs>; tuning?: TuningOverrides }

export class PetController {
  readonly brain: Brain;
  readonly motion: Locomotion;
  readonly fader: Crossfader;
  private life: Life;
  private pitch = 0;
  private roll = 0;
  private lastHipY: number | null = null;
  private lastHeadYaw = 0;
  private travelled = 0;
  private neckShare: number;

  constructor(world: World, options: PetOptions = {}) {
    const rng = createRng(options.seed ?? 1);
    const tuning = mergeTuning(options.tuning);
    this.neckShare = tuning.gaze.neckShare;
    this.fader = new Crossfader(tuning.fades);
    this.brain = new Brain(rng, options.needs, tuning);
    this.life = new Life(rng, tuning);
    this.motion = new Locomotion(world.ground, tuning.motion);
  }

  notify(event: PetEvent): void {
    this.brain.notify(event);
    this.life.notify(event);
  }

  /** Catch its eye (e.g. a hovering cursor): look and tilt the head, without walking over. */
  glance(position: Vec3): void {
    this.life.notify({ type: 'tap', position });
  }

  update(rawDt: number, world: World): { frame: PetFrame; outcome: Outcome | null } {
    const dt = Math.min(Math.max(rawDt, 0), 0.05); // survive hitches and background tabs
    const motion = this.motion;
    const intent = this.brain.update(dt, world, motion.position);
    this.fader.play(intent.clip);
    const pose = Life.moodWag(this.fader.update(dt), this.brain.needs.affection);

    // A pet that is lying down or eating must not shuffle round to look at things.
    const lookAt = this.life.attention(dt, world, motion.position);
    motion.update(dt, intent.target, intent.run, world.ground, pose.gaze > 0.8 ? lookAt : null);

    // Body follows the terrain under the planted paws.
    const [fl, fr, rl, rr] = motion.feet.map((f) => world.ground(f.position.x, f.position.z)) as Quad<number>;
    const front = (fl + fr) / 2, rear = (rl + rr) / 2;
    this.pitch = damp(this.pitch, -Math.atan2(front - rear, BODY.frontZ - BODY.rearZ), 8, dt);
    this.roll = damp(this.roll, Math.atan2((fl + rl) / 2 - (fr + rr) / 2, BODY.halfWidth * 2) * 0.5, 8, dt);
    this.travelled += motion.speed * dt;
    const bob = Math.abs(Math.sin(this.travelled * 14)) * 0.012 * Math.min(1, motion.speed);
    const hipY = rear + pose.height + bob;

    const head = add(motion.position, add(rotateY(vec(0, 0, 0.55), motion.yaw), vec(0, pose.height + 0.35, 0)));
    const gaze = this.life.gaze(dt, head, motion.yaw, pose, lookAt);
    const bounce = this.lastHipY === null || dt === 0 ? 0 : (hipY - this.lastHipY) / dt;
    const headSpeed = dt === 0 ? 0 : (gaze.yaw - this.lastHeadYaw) / dt;
    this.lastHipY = hipY;
    this.lastHeadYaw = gaze.yaw;

    // Lying down slides the paws out from their planted spots.
    const feet = motion.feet.map((foot, i): Vec3 =>
      add(foot.position, rotateY(vec(0, 0, i < 2 ? pose.frontReach : pose.rearReach), motion.yaw))) as Quad<Vec3>;

    const frame: PetFrame = {
      position: { ...motion.position },
      yaw: motion.yaw,
      hipY,
      pitch: this.pitch + pose.pitch,
      roll: this.roll,
      curl: pose.curl,
      neck: { pitch: pose.neck + gaze.pitch * this.neckShare, yaw: pose.curl * 0.8 + gaze.yaw * this.neckShare },
      head: {
        pitch: pose.headPitch + gaze.pitch * (1 - this.neckShare),
        yaw: pose.curl * 0.5 + gaze.yaw * (1 - this.neckShare),
        roll: gaze.roll,
      },
      eyes: { yaw: gaze.eyeYaw, pitch: gaze.eyePitch },
      jaw: pose.jaw,
      eyeOpen: this.life.eyes(dt, pose.eyes, this.brain.needs.affection),
      breath: this.life.breathing(dt, intent.clip === 'sleep', motion.speed),
      ears: this.life.earAngles(dt, pose.ears, headSpeed),
      tail: this.life.tailAngles(dt, pose, motion.yawRate, bounce),
      feet,
      action: this.brain.action,
    };
    return { frame, outcome: intent.outcome };
  }
}
