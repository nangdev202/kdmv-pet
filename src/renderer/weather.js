// Snow, rain, petals and leaves drawn over the whole screen.

const query = new URLSearchParams(location.search);
const type = query.get('type') || 'snow';
const amount = Number(query.get('amount')) || 1;

const canvas = document.getElementById('sky');
const g = canvas.getContext('2d');
const rand = (least, most) => least + Math.random() * (most - least);

// speed and drift are pixels per second; count is for a 1920 x 1080 screen.
const KINDS = {
  snow: { count: 260, size: [1.4, 6], speed: [25, 95], drift: 16 },
  rain: { count: 220, size: [12, 26], speed: [700, 1100], drift: -90 },
  petals: { count: 60, size: [5, 10], speed: [35, 75], drift: 45, colors: ['#ffc4d6', '#ff9fbd', '#ffe0ea'] },
  leaves: { count: 45, size: [7, 13], speed: [45, 95], drift: 40, colors: ['#e8913a', '#c9532f', '#d9b13c'] },
};
const kind = KINDS[type] || KINDS.snow;
let width = 0;
let height = 0;
let drops = [];

// Snow: soft flakes are drawn once, then stamped at many sizes.
function flakeImage(crystal) {
  const image = document.createElement('canvas');
  image.width = image.height = 64;
  const c = image.getContext('2d');
  c.translate(32, 32);
  // The blue-grey rim keeps flakes visible on white windows.
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 30);
  glow.addColorStop(0, `rgba(255, 255, 255, ${crystal ? 0.55 : 1})`);
  glow.addColorStop(0.45, `rgba(246, 250, 255, ${crystal ? 0.2 : 0.95})`);
  glow.addColorStop(0.68, `rgba(140, 170, 215, ${crystal ? 0.15 : 0.75})`);
  glow.addColorStop(1, 'rgba(140, 170, 215, 0)');
  c.fillStyle = glow;
  c.fillRect(-32, -32, 64, 64);
  if (!crystal) return image;
  c.lineCap = 'round';
  for (const [colour, thickness] of [['rgba(125, 160, 210, 0.75)', 7], ['#fff', 3.5]]) {
    c.strokeStyle = colour;
    c.lineWidth = thickness;
    for (let arm = 0; arm < 6; arm++) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -27);
      for (const at of [-12, -20]) {
        c.moveTo(-6, at - 6);
        c.lineTo(0, at);
        c.lineTo(6, at - 6);
      }
      c.stroke();
      c.rotate(Math.PI / 3);
    }
  }
  return image;
}
const soft = flakeImage(false);
const crystal = flakeImage(true);

// Snow that has settled along the bottom edge, one height every few pixels.
const STEP = 8;
const DEEPEST = 22;
let settled = [];

function settle(x, amount) {
  const at = Math.floor(x / STEP);
  for (let i = -3; i <= 3; i++) {
    const n = at + i;
    if (n >= 0 && n < settled.length) settled[n] = Math.min(DEEPEST, settled[n] + amount * (1 - Math.abs(i) / 4));
  }
}

function drawSettled() {
  g.beginPath();
  g.moveTo(0, height + 2);
  settled.forEach((deep, i) => g.lineTo(i * STEP, height - deep));
  g.lineTo(width, height + 2);
  const shade = g.createLinearGradient(0, height - DEEPEST, 0, height);
  shade.addColorStop(0, '#ffffff');
  shade.addColorStop(1, '#dbe7f6');
  g.fillStyle = shade;
  g.strokeStyle = 'rgba(130, 165, 210, 0.5)';
  g.fill();
  g.stroke();
}

function newDrop(anywhere) {
  // For snow, near flakes are few, big and fast; far ones small, faint and slow.
  const depth = Math.random() ** 2;
  const size = type === 'snow' ? kind.size[0] + depth * (kind.size[1] - kind.size[0]) : rand(...kind.size);
  return {
    x: rand(0, width),
    y: anywhere ? rand(0, height) : -size * 2,
    size,
    speed: type === 'snow' ? kind.speed[0] + depth * (kind.speed[1] - kind.speed[0]) + rand(-5, 5) : rand(...kind.speed),
    depth,
    crystal: depth > 0.6 && Math.random() < 0.55,
    phase: rand(0, Math.PI * 2),
    spin: rand(-2, 2),
    color: kind.colors?.[Math.floor(Math.random() * kind.colors.length)],
  };
}

function resize() {
  const ratio = window.devicePixelRatio;
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  const count = Math.round(kind.count * amount * Math.min(2, (width * height) / (1920 * 1080)));
  settled = Array.from({ length: Math.ceil(width / STEP) + 1 }, () => 0);
  drops = type === 'fireworks' ? [] : Array.from({ length: count }, () => newDrop(true));
}

function draw(drop, t) {
  if (type === 'snow') {
    const across = drop.size * (drop.crystal ? 3.4 : 2.8);
    g.globalAlpha = 0.45 + drop.depth * 0.55;
    g.save();
    g.translate(drop.x, drop.y);
    if (drop.crystal) g.rotate(drop.phase + t * drop.spin * 0.5);
    g.drawImage(drop.crystal ? crystal : soft, -across / 2, -across / 2, across, across);
    g.restore();
    g.globalAlpha = 1;
  } else if (type === 'rain') {
    g.beginPath();
    g.moveTo(drop.x, drop.y);
    g.lineTo(drop.x + (kind.drift / drop.speed) * drop.size, drop.y + drop.size);
    g.strokeStyle = 'rgba(110, 160, 230, 0.6)';
    g.lineWidth = 1.4;
    g.stroke();
  } else {
    g.save();
    g.translate(drop.x, drop.y);
    g.rotate(drop.phase + t * drop.spin);
    g.beginPath();
    g.ellipse(0, 0, drop.size, drop.size * (0.3 + Math.abs(Math.sin(t * 2 + drop.phase)) * 0.3), 0, 0, Math.PI * 2);
    g.fillStyle = drop.color;
    g.fill();
    g.restore();
  }
}

// Fireworks: rockets climb, burst and fade. No full-screen flashes.
let rockets = [];
let sparks = [];
let nextRocket = 0;

function fireworks(t, dt) {
  if (t > nextRocket) {
    nextRocket = t + rand(0.7, 2) / amount;
    rockets.push({ x: rand(width * 0.1, width * 0.9), y: height, top: rand(height * 0.12, height * 0.5), hue: rand(0, 360) });
  }
  for (const rocket of rockets) {
    rocket.y -= 620 * dt;
    g.fillStyle = `hsl(${rocket.hue}, 90%, 65%)`;
    g.fillRect(rocket.x - 2.5, rocket.y, 5, 18);
    if (rocket.y <= rocket.top) {
      for (let i = 0; i < 90; i++) {
        const angle = (i / 90) * Math.PI * 2;
        const push = rand(60, 190);
        sparks.push({ x: rocket.x, y: rocket.y, vx: Math.cos(angle) * push, vy: Math.sin(angle) * push, life: rand(1.3, 2.2), hue: rocket.hue + rand(-25, 25) });
      }
    }
  }
  rockets = rockets.filter((rocket) => rocket.y > rocket.top);
  for (const spark of sparks) {
    spark.life -= dt;
    spark.vy += 90 * dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    g.fillStyle = `hsla(${spark.hue}, 95%, 52%, ${Math.max(0, Math.min(1, spark.life * 1.4))})`;
    g.beginPath();
    g.arc(spark.x, spark.y, 4, 0, Math.PI * 2);
    g.fill();
  }
  sparks = sparks.filter((spark) => spark.life > 0);
}

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < 32) return; // 30 frames a second is enough for weather
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  g.clearRect(0, 0, width, height);
  g.lineWidth = 1;
  if (type === 'fireworks') return fireworks(t, dt);
  drops.forEach((drop, i) => {
    drop.y += drop.speed * dt;
    // Snow flutters on its own and is pushed by slow gusts, near flakes the most.
    const gust = type === 'snow' ? (Math.sin(t * 0.21) + Math.sin(t * 0.077 + 2)) * 18 * (0.35 + drop.depth) : 0;
    const sway = type === 'rain' ? kind.drift : gust + Math.sin(t * (0.6 + drop.depth) + drop.phase) * kind.drift;
    drop.x = (drop.x + sway * dt + width) % width;
    const floor = type === 'snow' ? height - (settled[Math.floor(drop.x / STEP)] || 0) * drop.depth : height + drop.size;
    if (drop.y > floor) {
      if (type === 'snow') settle(drop.x, drop.size * 0.09);
      drops[i] = newDrop(false);
    } else draw(drop, t);
  });
  if (type === 'snow') drawSettled();
}

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
