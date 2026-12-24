// Snow, rain, petals and leaves drawn over the whole screen.

const query = new URLSearchParams(location.search);
const type = query.get('type') || 'snow';
const amount = Number(query.get('amount')) || 1;

const canvas = document.getElementById('sky');
const g = canvas.getContext('2d');
const rand = (least, most) => least + Math.random() * (most - least);

// speed and drift are pixels per second; count is for a 1920 x 1080 screen.
const KINDS = {
  snow: { count: 140, size: [2, 5.5], speed: [30, 80], drift: 25 },
  rain: { count: 220, size: [12, 26], speed: [700, 1100], drift: -90 },
  petals: { count: 60, size: [5, 10], speed: [35, 75], drift: 45, colors: ['#ffc4d6', '#ff9fbd', '#ffe0ea'] },
  leaves: { count: 45, size: [7, 13], speed: [45, 95], drift: 40, colors: ['#e8913a', '#c9532f', '#d9b13c'] },
};
const kind = KINDS[type] || KINDS.snow;
let width = 0;
let height = 0;
let drops = [];

function newDrop(anywhere) {
  const size = rand(...kind.size);
  return {
    x: rand(0, width),
    y: anywhere ? rand(0, height) : -size * 2,
    size,
    speed: rand(...kind.speed),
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
  drops = type === 'fireworks' ? [] : Array.from({ length: count }, () => newDrop(true));
}

function draw(drop, t) {
  if (type === 'snow') {
    g.beginPath();
    g.arc(drop.x, drop.y, drop.size, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.92)';
    // A faint edge keeps flakes visible on white windows.
    g.strokeStyle = 'rgba(120, 160, 210, 0.55)';
    g.fill();
    g.stroke();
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
    const sway = type === 'rain' ? kind.drift : Math.sin(t + drop.phase) * kind.drift;
    drop.x = (drop.x + sway * dt + width) % width;
    if (drop.y > height + drop.size) drops[i] = newDrop(false);
    else draw(drop, t);
  });
}

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
