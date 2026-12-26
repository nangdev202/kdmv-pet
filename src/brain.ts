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

// What each thing does to the needs, as in life: exercise tires, food and rest restore.
const EFFECTS = {
  feed: { fullness: 25, energy: 8, happiness: 12 },
  pet: { happiness: 8, energy: 1 },
  play: { happiness: 20, energy: -15, fullness: -6 },
  game: { happiness: 8, energy: -4, fullness: -1 },
  trick: { happiness: 4, energy: -6, fullness: -2 },
};

// Below this the pet is worn out: it will not play, and it naps when left in peace.
const TIRED = 15;
const tooTired = (stats, action) => (EFFECTS[action]?.energy || 0) <= -4 && stats.energy < TIRED;

function act(stats, action) {
  const s = { ...stats };
  for (const [key, change] of Object.entries(EFFECTS[action] || {})) s[key] = clamp(s[key] + change);
  return s;
}

// Power drains from full to empty in drainSeconds awake, and refills in fillSeconds asleep.
function power(energy, seconds, { asleep, drainSeconds, fillSeconds }) {
  const change = asleep ? 100 / fillSeconds : -100 / drainSeconds;
  const next = clamp(energy + change * seconds);
  // Rounding errors must not leave it a hair short of full or empty.
  return next > 99.999 ? 100 : next < 0.001 ? 0 : next;
}

// Real activity spends energy in addition to the normal awake-time drain.
function exert(stats,seconds,activity) {
  const cost={walk:.018,run:.055,sprint:.085,dance:.038,climb:.056,play:.04}[activity]||0;
  const duration=Math.max(0,Math.min(10,seconds));
  return {...stats,energy:clamp(stats.energy-duration*cost),fullness:clamp(stats.fullness-duration*cost*.22)};
}
// The resting face when nothing else is happening.
function mood(stats) {
  if (stats.energy < 20) return 'sleepy';
  if (stats.fullness < 25) return 'hungry';
  if (stats.energy < 35) return 'tired';
  if (stats.happiness < 30) return 'sad';
  if (stats.happiness < 50) return 'bored';
  if (stats.happiness > 80) return 'happy';
  return stats.fullness > 75 && stats.happiness > 65 ? 'content' : 'idle';
}

export { freshStats, tick, power, act, exert, mood, tooTired, TIRED };
