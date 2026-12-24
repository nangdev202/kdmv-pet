// The pet's needs and moods. Pure logic, no Electron, so it can be tested.

const clamp = (n) => Math.max(0, Math.min(100, n));

const freshStats = () => ({ fullness: 80, energy: 90, happiness: 75 });

// Change per minute. Energy (power) runs on its own, faster clock: see power().
const AWAKE = { fullness: -0.5, happiness: -0.25 };
const ASLEEP = { fullness: -0.2, happiness: 0 };

function tick(stats, minutes, sleeping) {
  const rate = sleeping ? ASLEEP : AWAKE;
  const next = { ...stats };
  for (const key of Object.keys(rate)) next[key] = clamp(stats[key] + rate[key] * minutes);
  return next;
}

function act(stats, action) {
  const s = { ...stats };
  if (action === 'feed') {
    s.fullness = clamp(s.fullness + 25);
    s.happiness = clamp(s.happiness + 5);
  } else if (action === 'pet') {
    s.happiness = clamp(s.happiness + 8);
  } else if (action === 'play') {
    s.happiness = clamp(s.happiness + 20);
    s.energy = clamp(s.energy - 10);
    s.fullness = clamp(s.fullness - 5);
  }
  return s;
}

// Power drains from full to empty in drainSeconds awake, and refills in fillSeconds asleep.
function power(energy, seconds, { asleep, drainSeconds, fillSeconds }) {
  const change = asleep ? 100 / fillSeconds : -100 / drainSeconds;
  const next = clamp(energy + change * seconds);
  // Rounding errors must not leave it a hair short of full or empty.
  return next > 99.999 ? 100 : next < 0.001 ? 0 : next;
}

// The resting face when nothing else is happening.
function mood(stats) {
  if (stats.energy < 20) return 'sleepy';
  if (stats.fullness < 25) return 'hungry';
  if (stats.happiness < 30) return 'sad';
  if (stats.happiness > 80) return 'happy';
  return 'idle';
}

module.exports = { freshStats, tick, power, act, mood };
