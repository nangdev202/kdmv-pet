// Walking and running that eases in and out. Pure maths, so it can be tested.

const SPEED = { walk: 66, run: 230, sprint: 380 }; // pixels per second
const PUSH = { walk: 140, run: 520, sprint: 760 }; // how fast that speed is reached

// How often Mochi does things on its own, in seconds between moves.
const ACTIVITY = {
  calm: { walk: [40, 100], run: 0.08 },
  normal: { walk: [15, 40], run: 0.15 },
  lively: { walk: [8, 20], run: 0.25 },
};

// Returns the next {x, speed, arrived} after dt seconds.
function glide(x, speed, target, running, dt, pace = 1) {
  const gait = running === 'sprint' ? 'sprint' : running ? 'run' : 'walk';
  const distance = target - x;
  const way = Math.sign(distance);
  // Never faster than what can still be braked from before the target.
  const wanted = way * Math.min(SPEED[gait] * pace, Math.sqrt(2 * PUSH[gait] * Math.abs(distance)));
  const change = PUSH[gait] * dt;
  const next = speed + Math.max(-change, Math.min(change, wanted - speed));
  const moved = x + next * dt;
  if (Math.abs(distance) < 1.5 || Math.sign(target - moved) !== way) return { x: target, speed: 0, arrived: true };
  return { x: moved, speed: next, arrived: false };
}

const GRAVITY = 2200; // pixels per second, every second

// Flight after being thrown or dropped. walls is {min, max, floor, ceiling}.
// Returns the next state, how hard it hit something, and whether it has come to rest.
function fly({ x, y, vx, vy }, walls, dt) {
  vy += GRAVITY * dt;
  x += vx * dt;
  y += vy * dt;
  let impact = 0;
  if (x < walls.min || x > walls.max) {
    x = Math.max(walls.min, Math.min(walls.max, x));
    impact = Math.abs(vx);
    vx = -vx * 0.6;
  }
  if (y < walls.ceiling) {
    y = walls.ceiling;
    vy = Math.abs(vy) * 0.4;
  }
  let resting = false;
  if (y >= walls.floor) {
    y = walls.floor;
    impact = Math.max(impact, Math.abs(vy));
    // Small bounces are dropped, or it would jitter on the floor.
    resting = vy < 350;
    vy = resting ? 0 : -vy * 0.4;
    vx = resting ? 0 : vx * 0.7;
  }
  return { x, y, vx, vy, impact, resting };
}

export { glide, fly, SPEED, ACTIVITY };
