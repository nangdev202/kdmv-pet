// Utility AI chooses WHAT to do; a short sequence of steps (a tiny behaviour tree) does it.
import { DEFAULT_TUNING, type Tuning } from './config.ts';
import { flatDistance, saturate, smoothstep, type Rng, type Vec3, vec } from './math.ts';
import type { ActionId, ClipId, Needs, Outcome, PetEvent, World } from './types.ts';

/** A sequence node: each step runs until done, then the next one starts. */
type Step =
  | { kind: 'move'; to: () => Vec3 | null; stopAt: number; run?: boolean }
  | { kind: 'play'; clip: ClipId; seconds: number; done?: Outcome };

interface ActionDef {
  /** 0 = casual, 1 = need-driven, 2 = engaged. Only a higher priority cuts in early. */
  priority: 0 | 1 | 2;
  minSeconds: number; // commitment: stops the pet dithering
  cooldown: number;
  locked?: boolean;   // cannot be interrupted at all
  score: (c: Context) => number;
  plan: (c: Context) => Step[];
}

interface Context {
  needs: Needs;
  world: World;
  current: ActionId;
  interest: Vec3 | null; // last thing that caught its attention
  cursorActive: boolean;
  petted: number;        // seconds of petting left
  tuning: Tuning['brain'];
  rng: Rng;
}

const nap = (c: Context) =>
  c.needs.energy < c.tuning.sleepBelow || (c.current === 'sleep' && c.needs.energy < c.tuning.wakeAbove);

/** A ground point under `p`, pulled back inside the play area. */
const inArea = (p: Vec3, radius: number): Vec3 => {
  const k = Math.min(1, radius / (Math.hypot(p.x, p.z) || 1));
  return vec(p.x * k, 0, p.z * k);
};

export const ACTIONS: Record<ActionId, ActionDef> = {
  idle: {
    priority: 0, minSeconds: 3, cooldown: 0,
    score: () => 0.22,
    plan: () => [{ kind: 'play', clip: 'stand', seconds: 6 }],
  },
  wander: {
    priority: 0, minSeconds: 2, cooldown: 8,
    score: ({ needs }) => (0.12 + 0.3 * needs.curiosity) * needs.energy,
    plan: ({ rng }) => {
      const goal = vec((rng() - 0.5) * 3, 0, (rng() - 0.5) * 2);
      return [{ kind: 'move', to: () => goal, stopAt: 0.1 }, { kind: 'play', clip: 'sniff', seconds: 2 }];
    },
  },
  approach: { // wander over to the mouse cursor
    priority: 0, minSeconds: 2, cooldown: 10,
    score: (c) => (c.cursorActive ? (0.1 + 0.6 * c.needs.curiosity) * c.needs.energy : 0),
    plan: (c) => [
      { kind: 'move', to: () => (c.world.hand ? inArea(c.world.hand, c.tuning.area) : null), stopAt: 0.5 },
      { kind: 'play', clip: 'ask', seconds: 2 },
    ],
  },
  investigate: {
    priority: 0, minSeconds: 2, cooldown: 5,
    score: (c) => (c.interest ? 0.25 + 0.6 * c.needs.curiosity : 0),
    plan: (c) => [
      { kind: 'move', to: () => (c.interest ? inArea(c.interest, c.tuning.area) : null), stopAt: 0.9 },
      { kind: 'play', clip: 'sniff', seconds: 2.5 },
    ],
  },
  seekAttention: {
    priority: 1, minSeconds: 3, cooldown: 15,
    score: ({ needs }) => 0.85 * (1 - needs.affection) ** 2,
    plan: ({ world }) => [
      // Come towards the viewer, but stay on the play area.
      { kind: 'move', to: () => vec(world.camera.x * 0.25, 0, Math.min(1.2, world.camera.z * 0.3)), stopAt: 0.15 },
      { kind: 'play', clip: 'ask', seconds: 4 },
    ],
  },
  beg: { // ask for food
    priority: 1, minSeconds: 4, cooldown: 6,
    score: ({ needs, world }) => (world.bowl ? 0 : 0.85 * smoothstep(0.45, 0.95, needs.hunger)),
    plan: ({ world }) => [
      { kind: 'move', to: () => vec(-1.1, 0, 0.6), stopAt: 0.1 }, { kind: 'play', clip: 'sniff', seconds: 1.5 },
      { kind: 'move', to: () => vec(world.camera.x * 0.2, 0, 1), stopAt: 0.15 }, { kind: 'play', clip: 'ask', seconds: 2 },
    ],
  },
  eat: {
    priority: 2, minSeconds: 2, cooldown: 0,
    score: ({ needs, world }) => (world.bowl && needs.hunger > 0.2 ? 0.45 + 0.55 * needs.hunger : 0),
    plan: ({ world }) => [
      { kind: 'move', to: () => world.bowl, stopAt: 0.95 },
      { kind: 'play', clip: 'eat', seconds: 4, done: 'ateFood' },
    ],
  },
  fetch: {
    priority: 2, minSeconds: 1, cooldown: 0,
    score: ({ needs, world }) => (world.ball && needs.energy > 0.2 ? 0.9 : 0),
    plan: ({ world }) => [
      { kind: 'move', to: () => world.ball, stopAt: 0.9, run: true },
      { kind: 'play', clip: 'happy', seconds: 2.5, done: 'fetchedBall' },
    ],
  },
  enjoy: {
    priority: 2, minSeconds: 1.2, cooldown: 0,
    score: (c) => (c.petted > 0 ? 0.95 : 0),
    plan: () => [{ kind: 'play', clip: 'happy', seconds: 2.5 }],
  },
  sleep: {
    priority: 2, minSeconds: 6, cooldown: 0,
    score: (c) => {
      if (nap(c)) return 0.8 + 0.2 * (1 - c.needs.energy);
      // A warm patch of sun makes a doze tempting well before exhaustion.
      return c.world.sunSpot && c.needs.energy < c.tuning.sunNapBelow ? 0.75 * (1 - c.needs.energy) : 0;
    },
    plan: ({ world }) => [
      ...(world.sunSpot ? [{ kind: 'move', to: () => world.sunSpot ?? null, stopAt: 0.15 } satisfies Step] : []),
      { kind: 'play', clip: 'sleep', seconds: Infinity },
    ],
  },
  wake: { // never chosen by score: every exit from lying asleep passes through it
    priority: 2, minSeconds: 1.6, cooldown: 0, locked: true,
    score: () => 0,
    plan: () => [{ kind: 'play', clip: 'stretch', seconds: 1.6 }],
  },
};

export interface Intent {
  action: ActionId;
  clip: ClipId;
  target: Vec3 | null; // where to walk, if moving
  run: boolean;
  outcome: Outcome | null;
}

export class Brain {
  needs: Needs;
  action: ActionId = 'idle';
  scores: Partial<Record<ActionId, number>> = {};
  interest: Vec3 | null = null;

  private tuning: Tuning;
  private rng: Rng;
  private steps: Step[] = [];
  private step = 0;
  private stepTime = 0;
  private actionTime = 0;
  private thinkIn = 0;
  private interestFor = 0;
  private petted = 0;
  private prompted = false; // the user just did something: casual actions give way at once
  private hand: Vec3 | null = null;
  private handStillFor = Infinity;
  private cooldowns: Partial<Record<ActionId, number>> = {};

  constructor(rng: Rng, needs: Partial<Needs> = {}, tuning: Tuning = DEFAULT_TUNING) {
    this.rng = rng;
    this.tuning = tuning;
    this.needs = { hunger: 0.25, energy: 0.9, affection: 0.7, curiosity: 0.4, ...needs };
  }

  /** Walking to a nap spot is not yet sleeping. */
  private get lying(): boolean {
    return this.action === 'sleep' && this.steps[this.step]?.kind === 'play';
  }

  notify(event: PetEvent): void {
    this.prompted = true;
    this.thinkIn = 0; // decide on the next frame
    if (event.type === 'pet') {
      this.petted = 2;
      this.needs.affection = saturate(this.needs.affection + 0.08);
      return;
    }
    this.interest = { ...event.position };
    this.interestFor = this.tuning.brain.interestSeconds;
    this.needs.curiosity = saturate(this.needs.curiosity + 0.15);
    // Only a loud noise gets a sleeping pet up.
    if (this.lying && event.type === 'sound' && event.loudness > this.tuning.brain.wakeLoudness) {
      this.needs.energy = Math.max(this.needs.energy, 0.3);
      this.start('wake', null);
    }
  }

  update(dt: number, world: World, position: Vec3): Intent {
    this.tickNeeds(dt);
    this.petted = Math.max(0, this.petted - dt);
    this.interestFor -= dt;
    if (this.interestFor <= 0) this.interest = null;
    this.watchCursor(dt, world.hand);
    for (const key of Object.keys(this.cooldowns) as ActionId[]) this.cooldowns[key]! -= dt;
    this.actionTime += dt;

    const context: Context = {
      needs: this.needs, world, current: this.action, interest: this.interest,
      cursorActive: this.handStillFor < this.tuning.brain.cursorSeconds,
      petted: this.petted, tuning: this.tuning.brain, rng: this.rng,
    };
    this.thinkIn -= dt;
    if (!this.steps.length || this.step >= this.steps.length) this.choose(context, true);
    else if (this.thinkIn <= 0) this.choose(context, false);

    return this.run(dt, position);
  }

  private watchCursor(dt: number, hand: Vec3 | null): void {
    const moved = hand !== null && (this.hand === null || flatDistance(hand, this.hand) + Math.abs(hand.y - this.hand.y) > 0.05);
    this.handStillFor = moved ? 0 : this.handStillFor + dt;
    if (moved || !hand) this.hand = hand && { ...hand };
  }

  private choose(context: Context, finished: boolean): void {
    const { thinkEvery, margin, noise, weights } = this.tuning.brain;
    this.thinkIn = thinkEvery;
    let best: ActionId = 'idle';
    let bestScore = 0;
    for (const id of Object.keys(ACTIONS) as ActionId[]) {
      const cooling = id !== this.action && (this.cooldowns[id] ?? 0) > 0;
      const score = cooling ? 0 : ACTIONS[id].score(context) * weights[id] * (1 - noise / 2 + this.rng() * noise);
      this.scores[id] = score;
      if (score > bestScore) [best, bestScore] = [id, score];
    }

    const current = ACTIONS[this.action];
    const prompted = this.prompted;
    this.prompted = false;
    if (!finished) {
      if (current.locked || best === this.action) return;
      const priority = this.action === 'sleep' && !this.lying ? 1 : current.priority;
      const urgent = ACTIONS[best].priority > priority && bestScore > 0.3;
      const committed = !(prompted && priority === 0) && this.actionTime < current.minSeconds;
      const bored = !committed && bestScore > (this.scores[this.action] ?? 0) + margin;
      if (!urgent && !bored) return;
      // Sleep ends only when rested (or for something engaging), never out of boredom.
      if (this.lying && nap(context)) return;
    }
    if (this.lying && best !== 'sleep') best = 'wake';
    this.start(best, context);
  }

  private start(id: ActionId, context: Context | null): void {
    if (id !== this.action) this.cooldowns[this.action] = ACTIONS[this.action].cooldown;
    this.action = id;
    this.steps = context ? ACTIONS[id].plan(context) : [{ kind: 'play', clip: 'stretch', seconds: 1.6 }];
    this.step = 0;
    this.stepTime = 0;
    this.actionTime = 0;
  }

  private run(dt: number, position: Vec3): Intent {
    const intent: Intent = { action: this.action, clip: 'stand', target: null, run: false, outcome: null };
    const step = this.steps[this.step];
    if (!step) return intent;
    this.stepTime += dt;

    if (step.kind === 'move') {
      const goal = step.to();
      // Give up if the goal vanished or cannot be reached in reasonable time.
      if (!goal || this.stepTime > 12) this.step = this.steps.length;
      else if (flatDistance(position, goal) <= step.stopAt) this.next();
      else Object.assign(intent, { target: goal, run: step.run ?? false });
      return intent;
    }

    intent.clip = step.clip;
    if (this.stepTime >= step.seconds) {
      intent.outcome = step.done ?? null;
      this.complete(step.done);
      this.next();
    }
    return intent;
  }

  private next(): void {
    this.step++;
    this.stepTime = 0;
  }

  private complete(outcome: Outcome | undefined): void {
    const n = this.needs;
    if (outcome === 'ateFood') n.hunger = saturate(n.hunger - 0.6);
    if (outcome === 'fetchedBall') {
      n.affection = saturate(n.affection + 0.2);
      n.energy = saturate(n.energy - 0.12);
    }
    if (this.action === 'investigate') {
      n.curiosity = saturate(n.curiosity - 0.5);
      this.interest = null;
    }
    if (this.action === 'approach') {
      n.curiosity = saturate(n.curiosity - 0.3);
      n.affection = saturate(n.affection + 0.05);
    }
    if (this.action === 'seekAttention') n.affection = saturate(n.affection + 0.05);
  }

  private tickNeeds(dt: number): void {
    const n = this.needs;
    const r = this.tuning.needs;
    const asleep = this.lying;
    n.hunger = saturate(n.hunger + (asleep ? r.hungerGainAsleep : r.hungerGain) * dt);
    n.energy = saturate(n.energy + (asleep ? r.energyRestore : -r.energyDrain) * dt);
    n.affection = saturate(n.affection
      + ((this.action === 'enjoy' ? r.affectionWhileEnjoying : 0) - (asleep ? 0 : r.affectionDrain)) * dt);
    const curiosity = this.action === 'wander' ? -r.curiosityRelief : asleep ? 0 : r.curiosityGain;
    n.curiosity = saturate(n.curiosity + curiosity * dt);
  }
}
