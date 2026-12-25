import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Crossfader } from './src/animator.ts';
import { Brain } from './src/brain.ts';
import { PetController } from './src/controller.ts';
import { createRng, length, solveTwoBone, Spring, sub, vec } from './src/math.ts';
import type { ClipId, World } from './src/types.ts';

const world = (extra: Partial<World> = {}): World => ({
  camera: vec(3, 2, 5), hand: null, bowl: null, ball: null, ground: () => 0, ...extra,
});
const bumpy = (x: number, z: number) => 0.08 * Math.sin(x * 2) * Math.cos(z * 1.7);
const run = (pet: PetController, w: World, seconds: number, each?: (r: ReturnType<PetController['update']>) => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    const result = pet.update(1 / 60, w);
    each?.(result);
  }
};

test('two-bone IK keeps bone lengths, also out of reach', () => {
  for (const target of [vec(0.1, -0.7, 0.2), vec(0, -5, 0), vec(0, 0, 0)]) {
    const { joint, end } = solveTwoBone(vec(), target, vec(0, 0, -1), 0.45, 0.45);
    assert.ok(Math.abs(length(joint) - 0.45) < 1e-6);
    assert.ok(Math.abs(length(sub(end, joint)) - 0.45) < 1e-6);
  }
});

test('crossfade weights stay normalised and continuous through interruptions', () => {
  const fader = new Crossfader();
  let last = fader.update(1 / 60).height;
  const clips: ClipId[] = ['sleep', 'happy', 'eat', 'stand', 'sleep'];
  for (const clip of clips) {
    fader.play(clip);
    for (let i = 0; i < 9; i++) { // interrupt long before any fade finishes
      const { height } = fader.update(1 / 60);
      const total = [...fader.weights.values()].reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(total - 1) < 1e-3, `weights add to ${total}`);
      assert.ok(Math.abs(height - last) < 0.08, 'no pop');
      last = height;
    }
  }
});

test('springs stay stable with long frames', () => {
  const spring = new Spring(180, 10);
  for (let i = 0; i < 100; i++) spring.step(1, 0.1);
  assert.ok(Math.abs(spring.value - 1) < 0.01);
});

test('a planted paw never slides', () => {
  const w = world({ ground: bumpy, ball: vec(2, 0, 1.5) });
  const pet = new PetController(w);
  let steps = 0;
  run(pet, w, 4, () => {
    const before = pet.motion.feet.map((f) => ({ ...f.position, swinging: f.swinging }));
    pet.update(1 / 60, w);
    pet.motion.feet.forEach((foot, i) => {
      if (foot.swinging) steps++;
      else if (!before[i]!.swinging) assert.deepEqual(foot.position, { x: before[i]!.x, y: before[i]!.y, z: before[i]!.z });
    });
  });
  assert.ok(steps > 0, 'the pet walked');
});

test('a tired pet sleeps, then wakes through the stretch', () => {
  const w = world();
  const pet = new PetController(w, { needs: { energy: 0.1 } });
  run(pet, w, 1);
  assert.equal(pet.brain.action, 'sleep');
  pet.notify({ type: 'pet' });
  run(pet, w, 1);
  assert.equal(pet.brain.action, 'sleep', 'petting does not wake it');
  pet.notify({ type: 'sound', position: vec(1, 0, 1), loudness: 1 });
  assert.equal(pet.brain.action, 'wake');
  pet.notify({ type: 'pet' });
  run(pet, w, 1);
  assert.equal(pet.brain.action, 'wake', 'waking cannot be interrupted');
});

test('food is eaten and reported once', () => {
  const w = world({ bowl: vec(1, 0, 1) });
  const pet = new PetController(w, { needs: { hunger: 0.8 } });
  let meals = 0;
  run(pet, w, 15, ({ outcome }) => {
    if (outcome !== 'ateFood') return;
    meals++;
    w.bowl = null;
  });
  assert.equal(meals, 1);
  assert.ok(pet.brain.needs.hunger < 0.4);
});

test('a hungry pet without food begs', () => {
  const brain = new Brain(createRng(2), { hunger: 0.95 });
  brain.update(1 / 60, world(), vec());
  assert.equal(brain.action, 'beg');
});

test('a curious pet wanders over to a moving cursor', () => {
  const w = world({ hand: vec(1.5, 0.5, 0.5) });
  const pet = new PetController(w, { needs: { curiosity: 1 }, tuning: { brain: { weights: { wander: 0 } } } });
  run(pet, w, 1, () => { w.hand = vec(1.5, 0.5 + Math.random() * 0.2, 0.5); });
  assert.equal(pet.brain.action, 'approach');
});

test('a tired pet walks to the sunny spot before lying down', () => {
  const sunSpot = vec(-1.2, 0, -0.6);
  const w = world({ sunSpot });
  const pet = new PetController(w, { needs: { energy: 0.1 } });
  run(pet, w, 10);
  assert.equal(pet.brain.action, 'sleep');
  assert.ok(Math.hypot(pet.motion.position.x - sunSpot.x, pet.motion.position.z - sunSpot.z) < 0.3);
  assert.equal(pet.fader.target, 'sleep');
});

test('a tap interrupts a casual action on the next frame', () => {
  const w = world();
  const pet = new PetController(w, { tuning: { brain: { noise: 0, weights: { wander: 0 } } } });
  run(pet, w, 0.5);
  assert.equal(pet.brain.action, 'idle');
  pet.notify({ type: 'tap', position: vec(1.5, 0, 1) });
  pet.update(1 / 60, w);
  assert.equal(pet.brain.action, 'investigate');
});

test('the eyes reach a new target before the head does', () => {
  const w = world({ camera: vec(3, 1.3, 2) });
  const pet = new PetController(w, { tuning: { brain: { weights: { wander: 0 } } } });
  pet.notify({ type: 'sound', position: vec(2, 1.3, 2), loudness: 0.2 });
  let first: { eye: number; head: number } | undefined;
  for (let i = 0; i < 6; i++) {
    const { frame } = pet.update(1 / 60, w);
    first = { eye: frame.eyes.yaw, head: frame.head.yaw + frame.neck.yaw };
  }
  assert.ok(first!.eye > first!.head, JSON.stringify(first));
});

test('ten minutes of chaos stays finite and in range', () => {
  const rng = createRng(7);
  const w = world({ ground: bumpy });
  const pet = new PetController(w, { seed: 7 });
  for (let i = 0; i < 600 * 30; i++) {
    if (rng() < 0.005) pet.notify({ type: 'tap', position: vec(rng() * 4 - 2, 0, rng() * 3 - 1.5) });
    if (rng() < 0.002) pet.notify({ type: 'pet' });
    if (rng() < 0.01) w.hand = rng() < 0.3 ? null : vec(rng() * 8 - 4, rng() * 2, rng() * 8 - 4);
    if (rng() < 0.001) w.sunSpot = vec(rng() * 2 - 1, 0, rng() - 0.5);
    if (rng() < 0.001) w.bowl = vec(rng() - 0.5, 0, rng());
    if (rng() < 0.001) w.ball = vec(rng() * 2 - 1, 0, rng());
    const { frame, outcome } = pet.update(1 / 30, w);
    if (outcome === 'ateFood') w.bowl = null;
    if (outcome === 'fetchedBall') w.ball = null;
    const json = JSON.stringify(frame);
    assert.ok(!json.includes('null'), `NaN in frame at step ${i}`);
    assert.ok(Math.hypot(frame.position.x, frame.position.z) < 6, 'stays near home');
  }
  for (const value of Object.values(pet.brain.needs)) assert.ok(value >= 0 && value <= 1);
});
