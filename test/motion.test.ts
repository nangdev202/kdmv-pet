const test = require('node:test');
const assert = require('node:assert');
const { glide, fly, SPEED } = require('../out/motion');

test('walking eases in, keeps to its top speed and stops on the target', () => {
  for (const running of [false, true]) {
    let state: any = { x: 0, speed: 0 };
    const speeds = [];
    for (let i = 0; i < 2000 && !state.arrived; i++) {
      state = glide(state.x, state.speed, -400, running, 0.016);
      speeds.push(Math.abs(state.speed));
    }
    assert.strictEqual(state.x, -400);
    assert.ok(speeds[0] < 10);
    assert.ok(Math.max(...speeds) <= SPEED[running ? 'run' : 'walk'] + 0.01);
    assert.ok(speeds.at(-2) < 60);
  }
});

test('a thrown pet stays on screen and comes to rest on the floor', () => {
  const walls = { min: 0, max: 1000, floor: 500, ceiling: -200 };
  let state: any = { x: 500, y: 500, vx: 2500, vy: -2500 };
  let hardest = 0;
  for (let i = 0; i < 1000 && !state.resting; i++) {
    state = fly(state, walls, 0.016);
    hardest = Math.max(hardest, state.impact);
    assert.ok(state.x >= walls.min && state.x <= walls.max && state.y >= walls.ceiling && state.y <= walls.floor);
  }
  assert.ok(state.resting);
  assert.strictEqual(state.y, walls.floor);
  assert.ok(hardest > 1300);
});
