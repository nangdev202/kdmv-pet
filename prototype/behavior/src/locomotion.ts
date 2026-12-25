// Steering plus procedural stepping. A planted paw stays fixed in the world until it steps,
// so feet do not slide, and each step lands on the terrain height.
import { DEFAULT_TUNING, type Tuning } from './config.ts';
import { angleDelta, clamp, damp, flatDistance, lerp, rotateY, add, scale, vec, type Vec3 } from './math.ts';
import type { Quad, World } from './types.ts';

export const BODY = { halfWidth: 0.23, frontZ: 0.24, rearZ: -0.42, pawHeight: 0.09 };
const HOMES: Quad<Vec3> = [
  vec(BODY.halfWidth, 0, BODY.frontZ), vec(-BODY.halfWidth, 0, BODY.frontZ),
  vec(BODY.halfWidth, 0, BODY.rearZ), vec(-BODY.halfWidth, 0, BODY.rearZ),
];
const PHASES: Quad<number> = [0.25, 0.75, 0, 0.5]; // lateral-sequence walk


interface Foot { position: Vec3; from: Vec3; to: Vec3; swinging: boolean }

export class Locomotion {
  position = vec();
  yaw = 0;
  speed = 0;
  yawRate = 0;
  feet: Quad<Foot>;
  private phase = 0;
  private t: Tuning['motion'];

  constructor(ground: World['ground'], tuning: Tuning['motion'] = DEFAULT_TUNING.motion) {
    this.t = tuning;
    this.feet = HOMES.map((home) => {
      const p = vec(home.x, ground(home.x, home.z) + BODY.pawHeight, home.z);
      return { position: p, from: p, to: p, swinging: false };
    }) as Quad<Foot>;
  }

  update(dt: number, target: Vec3 | null, run: boolean, ground: World['ground'], faceAt: Vec3 | null): void {
    let wanted = 0;
    let heading: number | null = null;
    if (target) {
      heading = Math.atan2(target.x - this.position.x, target.z - this.position.z);
      const facing = Math.max(0, Math.cos(angleDelta(this.yaw, heading))); // turn first, then stride
      wanted = (run ? this.t.runSpeed : this.t.walkSpeed) * facing * clamp(flatDistance(this.position, target) * 2, 0.35, 1);
    } else if (faceAt) {
      const direct = Math.atan2(faceAt.x - this.position.x, faceAt.z - this.position.z);
      if (Math.abs(angleDelta(this.yaw, direct)) > 1.1) heading = direct; // beyond neck range
    }

    const turn = heading === null ? 0 : clamp(angleDelta(this.yaw, heading) * 5, -this.t.turnRate, this.t.turnRate);
    this.yawRate = damp(this.yawRate, turn, 10, dt);
    this.yaw += this.yawRate * dt;
    this.speed = damp(this.speed, wanted, 6, dt);
    this.position.x += Math.sin(this.yaw) * this.speed * dt;
    this.position.z += Math.cos(this.yaw) * this.speed * dt;
    this.position.y = ground(this.position.x, this.position.z);

    this.stepFeet(dt, ground);
  }

  private stepFeet(dt: number, ground: World['ground']): void {
    const { walkSpeed, runSpeed, walkHz, runHz, duty, stepHeight } = this.t;
    const hz = lerp(walkHz, runHz, clamp((this.speed - walkSpeed) / Math.max(0.01, runSpeed - walkSpeed), 0, 1));
    const homes = HOMES.map((h) => add(this.position, rotateY(h, this.yaw)));
    const busy = this.feet.some((f, i) => f.swinging || flatDistance(f.position, homes[i]!) > 0.09);
    if (this.speed > 0.05 || busy) this.phase = (this.phase + dt * hz) % 1;

    const velocity = vec(Math.sin(this.yaw) * this.speed, 0, Math.cos(this.yaw) * this.speed);
    this.feet.forEach((foot, i) => {
      const u = (this.phase + PHASES[i]!) % 1;
      const inSwing = u >= duty;
      if (inSwing && !foot.swinging && u < duty + 0.08) {
        foot.swinging = true;
        foot.from = { ...foot.position };
      }
      if (!foot.swinging) return; // planted: leave it exactly where it is

      // Aim ahead of home, by where the body will be halfway through the coming stance.
      const remaining = inSwing ? (1 - u) / hz : 0;
      const landing = add(homes[i]!, scale(velocity, remaining + duty / hz / 2));
      foot.to = vec(landing.x, ground(landing.x, landing.z) + BODY.pawHeight, landing.z);
      const t = inSwing ? (u - duty) / (1 - duty) : 1;
      foot.position = vec(
        lerp(foot.from.x, foot.to.x, t),
        lerp(foot.from.y, foot.to.y, t) + Math.sin(t * Math.PI) * stepHeight,
        lerp(foot.from.z, foot.to.z, t),
      );
      if (!inSwing) foot.swinging = false;
    });
  }
}
