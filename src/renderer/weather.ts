// Snow, rain, petals and leaves drawn over the whole screen.

const query = new URLSearchParams(location.search);
const type = query.get('type') || 'snow';
const amount = Number(query.get('amount')) || 1;

const canvas = document.getElementById('sky') as HTMLCanvasElement;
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
  for (const [colour, thickness] of [['rgba(125, 160, 210, 0.75)', 7], ['#fff', 3.5]] as [string, number][]) {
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
const DEEPEST = 34; // A deeper snowbank across the desktop floor.
let settled = [];
const snowHills = (x: number) => {
  const f = x / Math.max(width, 1);
  return [[.12,.045,10],[.33,.05,14],[.57,.06,11],[.76,.035,9]].reduce((h,[center,span,rise]) => h + rise * Math.exp(-(((f-center)/span)**2)), 0);
};
let powder: { x:number; y:number; vx:number; vy:number; life:number; size:number }[] = [];
const snowBridge = (window as any).weatherEffects;
snowBridge?.onStep(({x,direction,running}) => {
  if(type !== 'snow') return;
  const y = height - (settled[Math.max(0,Math.min(settled.length-1,Math.floor(x/STEP)))] || 15) + 1;
  for(let i=0;i<(running?12:7);i++) powder.push({x:x+rand(-9,9),y,vx:-direction*rand(15,85)+rand(-15,15),vy:-rand(25,95),life:rand(.35,.65),size:rand(1.1,3)});
});
function drawPowder(dt:number) {
  for(const p of powder) {
    p.life -= dt; p.vy += 180*dt; p.x += p.vx*dt; p.y += p.vy*dt;
    g.globalAlpha=Math.max(0,Math.min(1,p.life*3));
    g.fillStyle='#f7fbff';g.strokeStyle='rgba(140,170,215,.45)';
    g.beginPath();g.arc(p.x,p.y,p.size,0,Math.PI*2);g.fill();g.stroke();
  }
  g.globalAlpha=1; powder=powder.filter(p=>p.life>0);
}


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

// ---- winter scene: pines, drifts and a snowman that stay at the bottom right ----

const SCENE = { width: 420, height: 270 };
// Its own layer under the flakes, so it is painted once and not every frame.
const scene = document.getElementById('scene') as HTMLCanvasElement;

// The same numbers every time, so the scene looks the same after a resize.
let seed = 1;
const next = (least = 0, most = 1) => {
  seed = (seed * 16807) % 2147483647;
  return least + (seed / 2147483647) * (most - least);
};

// A soft blob: solid in the middle, fading out at the edge.
function puff(c, x, y, radius, colour, clear) {
  const fill = c.createRadialGradient(x, y, 0, x, y, radius);
  fill.addColorStop(0, colour);
  fill.addColorStop(0.6, colour);
  fill.addColorStop(1, clear);
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
}

// A lump of settled snow: several uneven blobs, blue underneath and lit from the upper left.
function clump(c, x, y, size, tilt) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  const blobs = Array.from({ length: 6 }, (_, i) => [(i - 2.5) * size * 0.55 + next(-0.3, 0.3) * size, next(-0.15, 0.25) * size, size * next(0.45, 0.95) * (i === 0 || i === 5 ? 0.6 : 1)]);
  for (const [bx, by, r] of blobs) puff(c, bx + r * 0.15, by + r * 0.35, r, 'rgba(142, 168, 212, 0.85)', 'rgba(142, 168, 212, 0)');
  for (const [bx, by, r] of blobs) puff(c, bx, by - r * 0.1, r * 0.86, '#e9f1fd', 'rgba(233, 241, 253, 0)');
  for (const [bx, by, r] of blobs) puff(c, bx - r * 0.2, by - r * 0.35, r * 0.5, '#ffffff', 'rgba(255, 255, 255, 0)');
  c.restore();
}

// Needles are drawn one by one along drooping, uneven branches, then snow is laid on top.
function pine(c, x, base, tall, haze) {
  const green = (light) => `hsl(${next(146, 172)}, ${32 - haze * 18}%, ${Math.max(5, light + haze * 30)}%)`;
  const needles = (px, py, way, length, count, light) => {
    for (let i = 0; i < count; i++) {
      c.strokeStyle = green(light + next(-6, 6));
      c.beginPath();
      c.moveTo(px + next(-2, 2), py + next(-1, 2));
      c.lineTo(px + way * next(-0.3, 1) * length, py + next(-0.3, 1) * length);
      c.stroke();
    }
  };
  c.lineCap = 'round';
  c.fillStyle = haze ? '#837f8c' : '#3f2b20';
  c.beginPath();
  c.moveTo(x - tall * 0.032, base + 2);
  c.lineTo(x - tall * 0.006, base - tall * 0.9);
  c.lineTo(x + tall * 0.006, base - tall * 0.9);
  c.lineTo(x + tall * 0.032, base + 2);
  c.fill();
  // A dark, ragged core so the sky does not show straight through.
  c.lineWidth = Math.max(0.7, tall * 0.006);
  for (let i = 0; i < tall * 2.2; i++) {
    const k = next();
    const wide = tall * 0.17 * (1 - k);
    needles(x + next(-wide, wide), base - tall * (0.12 + k * 0.8), next() < 0.5 ? -1 : 1, tall * 0.04, 1, 10);
  }
  const levels = 14;
  for (let level = 0; level < levels; level++) {
    const up = level / levels;
    const y = base - tall * (0.09 + up * 0.86 + next(-0.018, 0.018));
    const reach = tall * (0.31 * (1 - up) + 0.03) * next(0.82, 1.14);
    for (const side of [-1, 0.5, 0.15, -0.55, 1]) {
      const length = reach * Math.abs(side) * next(0.75, 1.15);
      const way = Math.sign(side);
      const droop = length * next(0.18, 0.5);
      const at = (k) => [x + way * length * k, y + next(-1, 1) + droop * k * k - length * 0.08 * k ** 4 - length * 0.04 * k];
      const lit = way < 0 ? 23 : 13; // the light comes from the left
      c.lineWidth = Math.max(0.6, tall * 0.0045);
      for (let i = 0; i < length * 1.1; i++) {
        const k = next();
        const [px, py] = at(k);
        needles(px, py, way, tall * 0.05 * (1 - k * 0.55), 5, lit);
      }
      for (let k = next(0.1, 0.5); k < 1.02; k += next(0.2, 0.42)) {
        if (next() < 0.18) continue; // some branches have shed their snow
        const [px, py] = at(k);
        clump(c, px, py - tall * 0.004, tall * 0.016 * (1.3 - k * 0.5) * next(0.55, 1.35), way * next(0.1, 0.5));
        needles(px, py + tall * 0.008, way, tall * 0.028, 4, lit); // needles hang out from under it
      }
    }
  }
  // The top shoot, narrowing to a point.
  for (let i = 0; i < tall * 1.4; i++) {
    const k = next();
    needles(x, base - tall * (0.88 + k * 0.105), next() < 0.5 ? -1 : 1, tall * 0.045 * (1 - k * 0.8), 1, 17);
  }
  clump(c, x, base - tall * 0.978, tall * 0.007, 0);
}

// A bank of wind-blown snow: smooth crest, soft shading, no hard outline.
function drift(c, from, to, ground, high, top) {
  const crest = (x) => {
    const k = (x - from) / (to - from);
    const swell = Math.sin(Math.min(1, k * 1.3) * Math.PI * 0.5) ** 1.7;
    return ground - high * swell * (0.8 + 0.14 * Math.sin(k * 8 + high) + 0.06 * Math.sin(k * 23 + high * 2));
  };
  const shape = () => {
    c.beginPath();
    c.moveTo(from, ground);
    for (let x = from; x <= to; x += 4) c.lineTo(x, crest(x));
    c.lineTo(to, crest(to));
    c.lineTo(to, ground);
    c.closePath();
  };
  const fill = c.createLinearGradient(0, ground - high, 0, ground);
  fill.addColorStop(0, '#fdfeff');
  fill.addColorStop(0.5, top);
  fill.addColorStop(1, '#bccfec');
  c.save();
  c.shadowColor = 'rgba(120, 150, 200, 0.55)';
  c.shadowBlur = 5;
  shape();
  c.fillStyle = fill;
  c.fill();
  c.restore();
  c.save();
  shape();
  c.clip();
  // Hollows, wind ripples and grain.
  for (let i = 0; i < 40; i++) {
    const x = next(from, to);
    const y = next(crest(x), ground);
    puff(c, x, y, next(5, 20), 'rgba(132, 163, 214, 0.1)', 'rgba(132, 163, 214, 0)');
    puff(c, x - 6, y - 5, next(3, 11), 'rgba(255, 255, 255, 0.35)', 'rgba(255, 255, 255, 0)');
  }
  c.lineWidth = 1;
  for (let i = 0; i < 16; i++) {
    const x = next(from, to - 40);
    const y = next(crest(x) + 5, ground - 3);
    const long = next(18, 55);
    c.strokeStyle = 'rgba(140, 170, 218, 0.28)';
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + long * 0.5, y - next(2, 5), x + long, y + next(-1, 2));
    c.stroke();
  }
  for (let i = 0; i < (to - from) * high * 0.16; i++) {
    c.fillStyle = next() < 0.6 ? 'rgba(255, 255, 255, 0.9)' : 'rgba(122, 152, 202, 0.25)';
    c.fillRect(next(from, to), next(ground - high, ground), 1, 1);
  }
  c.restore();
  return crest;
}

// A low heap of snow with soft edges, round the foot of something.
function mound(c, x, y, wide) {
  c.save();
  c.translate(x, y);
  c.scale(1, 0.26);
  puff(c, 2, wide * 0.25, wide, 'rgba(176, 197, 232, 0.9)', 'rgba(176, 197, 232, 0)');
  puff(c, 0, -wide * 0.1, wide * 0.8, 'rgba(240, 246, 255, 0.7)', 'rgba(240, 246, 255, 0)');
  c.restore();
}

// A shadow stretching away from the light across the snow.
function shadowOn(c, x, y, wide, strength) {
  c.save();
  c.translate(x + wide * 0.35, y);
  c.scale(1, 0.17);
  puff(c, 0, 0, wide, `rgba(83, 112, 170, ${strength})`, 'rgba(83, 112, 170, 0)');
  c.restore();
}

// Dry winter grass poking through.
function tuft(c, x, y) {
  c.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const lean = next(-7, 7);
    c.strokeStyle = `hsl(${next(28, 42)}, 30%, ${next(28, 46)}%)`;
    c.beginPath();
    c.moveTo(x + next(-3, 3), y);
    c.quadraticCurveTo(x + lean * 0.3, y - next(5, 9), x + lean, y - next(6, 15));
    c.stroke();
  }
  mound(c, x, y + 1, 9);
}
// A rolled ball of snow: not quite round, lit from the upper left, with a grainy surface.
function ball(c, x, y, radius) {
  const outline = () => {
    c.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const r = radius * (1 + 0.035 * Math.sin(a * 3 + radius) + 0.022 * Math.sin(a * 7 + radius * 3));
      c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    c.closePath();
  };
  const fill = c.createRadialGradient(x - radius * 0.45, y - radius * 0.5, radius * 0.1, x - radius * 0.1, y - radius * 0.1, radius * 1.25);
  fill.addColorStop(0, '#ffffff');
  fill.addColorStop(0.5, '#e9f0fb');
  fill.addColorStop(0.82, '#b6c8e8');
  fill.addColorStop(1, '#8fa6d2');
  outline();
  c.fillStyle = fill;
  c.fill();
  c.save();
  outline();
  c.clip();
  for (let i = 0; i < radius * radius * 0.55; i++) {
    const px = x + next(-1, 1) * radius;
    const py = y + next(-1, 1) * radius;
    c.fillStyle = next() < 0.55 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(112, 138, 188, 0.28)';
    c.fillRect(px, py, next(0.6, 1.5), next(0.6, 1.5));
  }
  for (let i = 0; i < 9; i++) puff(c, x + next(-0.8, 0.8) * radius, y + next(-0.8, 0.8) * radius, next(2, radius * 0.25), 'rgba(140, 166, 212, 0.16)', 'rgba(140, 166, 212, 0)');
  // Light bounced up from the snow on the ground.
  puff(c, x + radius * 0.2, y + radius * 0.95, radius * 0.7, 'rgba(236, 244, 255, 0.55)', 'rgba(236, 244, 255, 0)');
  c.restore();
}

// A lump of coal with one small glint.
function coal(c, x, y, size) {
  puff(c, x + 0.6, y + 1, size * 1.5, 'rgba(90, 115, 165, 0.45)', 'rgba(90, 115, 165, 0)');
  c.fillStyle = '#17181f';
  c.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = size * next(0.75, 1.2);
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.75)';
  c.fillRect(x - size * 0.45, y - size * 0.55, 0.9, 0.9);
}

// A forked stick, thinner towards the end, with snow lying on it.
function twig(c, x, y, side) {
  c.lineCap = 'round';
  const limbs = [[0, 0, 11, -5, 3.2], [11, -5, 21, -15, 2.2], [21, -15, 25, -23, 1.2], [21, -15, 29, -16, 1.1], [12, -6, 17, -1, 1.1]];
  for (const [ax, ay, bx, by, thick] of limbs) {
    c.strokeStyle = '#4a3122';
    c.lineWidth = thick;
    c.beginPath();
    c.moveTo(x + side * ax, y + ay);
    c.lineTo(x + side * bx, y + by);
    c.stroke();
    c.strokeStyle = 'rgba(190, 150, 110, 0.55)';
    c.lineWidth = thick * 0.3;
    c.stroke();
  }
  mound(c, x + side * 16, y - 12, 5);
}

// Knitted wool: a filled shape with rows of stitches.
function wool(c, path, box) {
  c.save();
  c.shadowColor = 'rgba(60, 80, 130, 0.45)';
  c.shadowBlur = 3;
  c.shadowOffsetY = 2;
  c.fillStyle = '#b52f3d';
  path();
  c.fill();
  c.restore();
  c.save();
  path();
  c.clip();
  c.lineWidth = 0.8;
  const [left, top, wide, tall] = box;
  for (let px = left; px < left + wide; px += 2.4) {
    for (let py = top; py < top + tall; py += 2.6) {
      c.strokeStyle = next() < 0.5 ? 'rgba(255, 150, 150, 0.5)' : 'rgba(80, 8, 20, 0.45)';
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px + 1.2, py + 1.8);
      c.lineTo(px + 2.4, py);
      c.stroke();
    }
  }
  const round = c.createLinearGradient(left, 0, left + wide, 0);
  round.addColorStop(0, 'rgba(255, 190, 180, 0.3)');
  round.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
  round.addColorStop(1, 'rgba(40, 0, 15, 0.5)');
  c.fillStyle = round;
  c.fillRect(left, top, wide, tall);
  c.restore();
}

function snowman(c, x, ground) {
  twig(c, x - 14, ground - 33, -1);
  twig(c, x + 14, ground - 33, 1);
  ball(c, x, ground - 20, 22);
  puff(c, x + 2, ground - 38, 13, 'rgba(90, 118, 172, 0.4)', 'rgba(90, 118, 172, 0)'); // shade under the head
  ball(c, x, ground - 50, 14.5);
  for (const [dx, dy] of [[-5, -54], [4.5, -54]]) coal(c, x + dx, ground + dy, 1.9);
  for (const [dx, dy] of [[-4.5, -45], [-2, -43.5], [1, -43], [4, -43.5], [6.5, -45]]) coal(c, x + dx, ground + dy, 0.8);
  for (const dy of [-27, -18, -9]) coal(c, x - 1, ground + dy, 2.1);
  // Scarf: the hanging end first, then the band round the neck, then its fringe.
  wool(c, () => {
    c.beginPath();
    c.moveTo(x + 3, ground - 38);
    c.quadraticCurveTo(x + 12, ground - 28, x + 8, ground - 16);
    c.lineTo(x + 16, ground - 17);
    c.quadraticCurveTo(x + 19, ground - 30, x + 11, ground - 40);
    c.closePath();
  }, [x + 3, ground - 41, 18, 27]);
  c.strokeStyle = '#a82a38';
  c.lineWidth = 1;
  for (let i = 0; i <= 5; i++) {
    c.beginPath();
    c.moveTo(x + 8.5 + i * 1.5, ground - 16 - i * 0.2);
    c.lineTo(x + 8 + i * 1.6 + next(-0.8, 0.8), ground - 11 - next(0, 1.5));
    c.stroke();
  }
  wool(c, () => {
    c.beginPath();
    c.moveTo(x - 13, ground - 42);
    c.quadraticCurveTo(x, ground - 36, x + 13, ground - 42);
    c.lineTo(x + 14, ground - 36);
    c.quadraticCurveTo(x, ground - 28, x - 14, ground - 36);
    c.closePath();
  }, [x - 15, ground - 43, 30, 15]);
  // Carrot, pointing left and a little down.
  const nose = c.createLinearGradient(0, ground - 52, 0, ground - 45);
  nose.addColorStop(0, '#ffb25a');
  nose.addColorStop(0.5, '#e8741f');
  nose.addColorStop(1, '#a9480f');
  c.fillStyle = nose;
  c.beginPath();
  c.moveTo(x + 1, ground - 52);
  c.quadraticCurveTo(x - 9, ground - 50.5, x - 17, ground - 45.5);
  c.quadraticCurveTo(x - 8, ground - 45.5, x + 1, ground - 46);
  c.quadraticCurveTo(x + 4, ground - 49, x + 1, ground - 52);
  c.fill();
  c.strokeStyle = 'rgba(120, 50, 8, 0.6)';
  c.lineWidth = 0.6;
  for (const along of [3, 7, 11]) {
    c.beginPath();
    c.moveTo(x - along, ground - 50.5 + along * 0.25);
    c.lineTo(x - along + 1.5, ground - 48.5 + along * 0.2);
    c.stroke();
  }
  // Felt hat, a little askew, with snow settled on top.
  c.save();
  c.translate(x + 1, ground - 62);
  c.rotate(0.11);
  const felt = c.createLinearGradient(-12, 0, 12, 0);
  felt.addColorStop(0, '#4a4f66');
  felt.addColorStop(0.35, '#2b2e40');
  felt.addColorStop(1, '#12131d');
  c.fillStyle = felt;
  c.beginPath();
  c.ellipse(0, 0, 14, 3.2, 0, 0, Math.PI * 2);
  c.fill();
  c.fillRect(-8.5, -16, 17, 16);
  c.beginPath();
  c.ellipse(0, -16, 8.5, 2.2, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#b52f3d';
  c.fillRect(-8.5, -5.5, 17, 3.5);
  mound(c, -2, -17, 8);
  c.restore();
}
const snowmanLayer = document.createElement('canvas');
let glints = []; // ice crystals that twinkle on the snow

// A snowy mountain at the right edge, behind the foreground.
function mountain(c, ground) {
  const outline=()=>{c.beginPath();c.moveTo(82,ground);c.lineTo(174,ground-46);c.lineTo(216,ground-102);c.quadraticCurveTo(240,ground-145,257,ground-194);c.quadraticCurveTo(266,ground-213,280,ground-213);c.quadraticCurveTo(293,ground-213,305,ground-196);c.quadraticCurveTo(350,ground-152,371,ground-142);c.quadraticCurveTo(386,ground-150,400,ground-186);c.quadraticCurveTo(409,ground-198,423,ground-188);c.quadraticCurveTo(446,ground-158,470,ground-79);c.lineTo(485,ground);c.closePath();};
  const gradient=c.createLinearGradient(166,ground-213,410,ground);gradient.addColorStop(0,'#eaf1fa');gradient.addColorStop(.5,'#bfcfe3');gradient.addColorStop(1,'#8ea6c7');outline();c.fillStyle=gradient;c.fill();
  c.save();outline();c.clip();c.fillStyle='#9cb2ce';c.beginPath();c.moveTo(280,ground-213);c.quadraticCurveTo(293,ground-213,305,ground-196);c.lineTo(346,ground-159);c.lineTo(409,ground-135);c.lineTo(485,ground);c.lineTo(346,ground);c.lineTo(281,ground-101);c.closePath();c.fill();
  c.fillStyle='#f8fbff';c.beginPath();c.moveTo(216,ground-102);c.quadraticCurveTo(240,ground-145,257,ground-194);c.quadraticCurveTo(266,ground-213,280,ground-213);c.quadraticCurveTo(293,ground-213,305,ground-196);c.lineTo(346,ground-159);c.lineTo(318,ground-162);c.lineTo(298,ground-147);c.lineTo(278,ground-163);c.lineTo(263,ground-135);c.lineTo(254,ground-147);c.lineTo(233,ground-112);c.closePath();c.fill();
  c.fillStyle='#eff5fc';c.beginPath();c.moveTo(371,ground-142);c.quadraticCurveTo(386,ground-150,400,ground-186);c.quadraticCurveTo(409,ground-198,423,ground-188);c.lineTo(443,ground-155);c.lineTo(425,ground-164);c.lineTo(415,ground-151);c.lineTo(401,ground-160);c.lineTo(389,ground-144);c.closePath();c.fill();c.restore();
}
function cottage(c,x,ground,scale=.77) {
 c.save();c.translate(x,ground);c.scale(scale,scale);
 shadowOn(c,0,0,48,.3);c.fillStyle='#b28764';c.fillRect(-42,-48,74,48);
 c.fillStyle='#795d48';c.beginPath();c.moveTo(32,-48);c.lineTo(53,-59);c.lineTo(53,-10);c.lineTo(32,0);c.closePath();c.fill();
 for(let y=-44;y<0;y+=8){c.strokeStyle='rgba(65,45,34,.45)';c.lineWidth=.8;c.beginPath();c.moveTo(-42,y);c.lineTo(32,y);c.lineTo(53,y-10);c.stroke();}
 c.fillStyle='#76514a';c.fillRect(23,-83,12,29);c.fillStyle='#eff5fc';c.fillRect(21,-85,16,4);
 c.fillStyle='#51433d';c.beginPath();c.moveTo(-49,-48);c.lineTo(-5,-86);c.lineTo(39,-48);c.closePath();c.fill();
 c.fillStyle='#67514a';c.beginPath();c.moveTo(-5,-86);c.lineTo(18,-95);c.lineTo(60,-59);c.lineTo(39,-48);c.closePath();c.fill();
 const roof=c.createLinearGradient(0,-96,0,-42);roof.addColorStop(0,'#ffffff');roof.addColorStop(.8,'#eaf2fc');roof.addColorStop(1,'#bfcfe7');c.fillStyle=roof;c.beginPath();c.moveTo(-54,-48);c.lineTo(-8,-91);c.quadraticCurveTo(0,-96,18,-100);c.lineTo(64,-60);c.lineTo(43,-46);c.quadraticCurveTo(35,-44,29,-50);c.lineTo(-5,-81);c.lineTo(-44,-45);c.quadraticCurveTo(-51,-43,-54,-48);c.fill();
 const pane=(a,b,w,h)=>{c.fillStyle='#513d32';c.fillRect(a-2,b-2,w+4,h+4);c.fillStyle='#ffe0a1';c.fillRect(a,b,w,h);c.strokeStyle='#684733';c.lineWidth=1.3;c.beginPath();c.moveTo(a+w/2,b);c.lineTo(a+w/2,b+h);c.moveTo(a,b+h/2);c.lineTo(a+w,b+h/2);c.stroke();};pane(-33,-34,17,16);pane(10,-34,15,16);c.fillStyle='#533c30';c.fillRect(-10,-34,16,34);c.fillStyle='#966e50';c.fillRect(-8,-32,12,31);c.fillStyle='#e6bd69';c.beginPath();c.arc(1,-15,1.4,0,Math.PI*2);c.fill();mound(c,-2,1,27);c.restore();
}
const bulbs: {x:number;y:number;color:string;phase:number}[]=[];
const groundForHouse=()=>SCENE.height-22-48*.77;
function garland(c,trees,backTrees=[]) {
 bulbs.length=0;const colors=['#ffd65c','#ff726c','#9effd6','#a6c9ff'];
 const cable=(points)=>{c.strokeStyle='rgba(35,65,50,.8)';c.lineWidth=.8;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();points.forEach(([x,y],i)=>bulbs.push({x,y,color:colors[i%colors.length],phase:i*.87+x*.05}));};
 for(const [x,base,tall] of [...backTrees,...trees]){const rows=Math.max(3,Math.round(tall/25));const count=Math.max(3,Math.round(tall/21));for(let row=0;row<rows;row++){const k=.12+row*.82/rows,y=base-tall*(1-k),span=tall*.25*k;const points=[];for(let i=0;i<=count;i++){let u=i/count;points.push([x-span+2*span*u,y+7*Math.sin(Math.PI*u)]);}cable(points);}}
 for(let i=0;i<trees.length-1;i++){const [x,base,tall]=trees[i],[nx,nb,nt]=trees[i+1];const pts=[];for(let j=0;j<=12;j++){const u=j/12;pts.push([x+(nx-x)*u,(base-tall*.58)*(1-u)+(nb-nt*.58)*u+18*Math.sin(Math.PI*u)]);}cable(pts);}
}
function glowBulbs(t) {
 for(const light of bulbs){const x=width-SCENE.width+light.x,y=height-SCENE.height+light.y;g.globalAlpha=.86+.14*Math.sin(t*2+light.phase)**2;puff(g,x,y,3.15,light.color,'rgba(255,255,255,0)');g.fillStyle=light.color;g.beginPath();g.arc(x,y,.84,0,Math.PI*2);g.fill();g.fillStyle='#ffffff';g.beginPath();g.arc(x-.16,y-.15,.34,0,Math.PI*2);g.fill();}g.globalAlpha=1;
}

function paintScene(ratio) {
  seed = 1;
  scene.width = SCENE.width * ratio;
  scene.height = SCENE.height * ratio;
  const c = scene.getContext('2d');
  c.scale(ratio, ratio);
  const ground = SCENE.height;
  mountain(c,ground);
  // A hazy forest far behind.
  const distantTrees=[];
  for (let x = 150; x < 425; x += next(13, 26)) {const y=ground-next(14,24),h=next(50,88);distantTrees.push([x,y,h]);pine(c,x,y,h,1);}
  cottage(c,125,ground-22,.77);
  // A deep drift at the cottage, just below its windows.
  const cabinSnow=c.createLinearGradient(0,ground-35,0,ground);
  cabinSnow.addColorStop(0,'#ffffff');cabinSnow.addColorStop(.58,'#e7f0fc');cabinSnow.addColorStop(1,'#bccfeb');
  c.fillStyle=cabinSnow;c.beginPath();c.moveTo(58,ground);
  c.quadraticCurveTo(66,ground-18,91,ground-29);c.quadraticCurveTo(111,ground-35,126,ground-33);
  c.quadraticCurveTo(150,ground-33,169,ground-30);c.quadraticCurveTo(205,ground-26,217,ground);
  c.closePath();c.fill();
  pine(c, 184, ground - 18, 112, 0.55);
  pine(c, 388, ground - 36, 140, 0.45);
  drift(c, 60, SCENE.width, ground, 52, '#e2ecfb');
  for (const [x, y, wide] of [[325, 31, 90], [232, 25, 66], [396, 21, 50]]) shadowOn(c, x, ground - y, wide, 0.5);
  pine(c, 325, ground - 30, 228, 0);
  pine(c, 232, ground - 24, 164, 0);
  pine(c, 396, ground - 20, 118, 0);
  const front = drift(c, 0, SCENE.width, ground, 36, '#eef4fe');
  // Snow banked round each trunk, so the trees stand in it instead of on it.
  for (const [x, y, size] of [[325, 29, 17], [232, 24, 13], [396, 21, 10]]) mound(c, x, ground - y, size * 1.5);
  for (const x of [196, 284, 356, 411]) tuft(c, x, front(x) + next(4, 9));
  // Keep the snowman apart from the tree cluster, by the right edge of the desktop.
  snowmanLayer.width = 150 * ratio; snowmanLayer.height = 130 * ratio;
  const snowmanContext = snowmanLayer.getContext('2d');
  snowmanContext.scale(ratio,ratio);
  shadowOn(snowmanContext, 63, 110, 34, .55);
  snowman(snowmanContext, 63, 110);
  mound(snowmanContext, 63, 110, 30);
  garland(c,[[184,ground-18,112],[232,ground-24,164],[325,ground-30,228],[396,ground-20,118]], [...distantTrees,[388,ground-36,140]]);
  // A star on the tallest pine.
  const [sx, sy] = [325, ground - 30 - 228 * 0.985];
  puff(c, sx, sy, 15, 'rgba(255, 214, 90, 0.35)', 'rgba(255, 214, 90, 0)');
  c.fillStyle = '#ffcd3c';
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    c.lineTo(sx + Math.cos(angle) * (i % 2 ? 3.5 : 8), sy + Math.sin(angle) * (i % 2 ? 3.5 : 8));
  }
  c.fill();
  glints = Array.from({ length: 28 }, () => {
    const x = next(70, SCENE.width - 6);
    return { x, y: next(front(x) + 3, ground - 3), phase: next(0, 20) };
  });
}

function twinkle(t) {
  g.fillStyle = '#ffffff';
  for (const glint of glints) {
    const shine = Math.max(0, Math.sin(t * 1.7 + glint.phase)) ** 14;
    if (shine < 0.05) continue;
    const x = width - SCENE.width + glint.x;
    const y = height - SCENE.height + glint.y;
    g.globalAlpha = shine;
    g.fillRect(x - 3, y - 0.5, 6, 1);
    g.fillRect(x - 0.5, y - 3, 1, 6);
  }
  g.globalAlpha = 1;
}
function newDrop(anywhere) {
  // For snow, near flakes are few, big and fast; far ones small, faint and slow.
  const depth = Math.random() ** 2;
  const size = type === 'snow' ? kind.size[0] + depth * (kind.size[1] - kind.size[0]) : rand(...(kind.size as [number, number]));
  return {
    x: rand(0, width),
    y: anywhere ? rand(0, height) : -size * 2,
    size,
    speed: type === 'snow' ? kind.speed[0] + depth * (kind.speed[1] - kind.speed[0]) + rand(-5, 5) : rand(...(kind.speed as [number, number])),
    depth,
    crystal: depth > 0.6 && Math.random() < 0.55,
    phase: rand(0, Math.PI * 2),
    spin: rand(-2, 2),
    color: kind.colors?.[Math.floor(Math.random() * kind.colors.length)],
  };
}

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  // One canvas pixel per point, not per screen pixel: a quarter of the work on a Retina display.
  canvas.width = width;
  canvas.height = height;
  const count = Math.round(kind.count * amount * Math.min(2, (width * height) / (1920 * 1080)));
  if (type === 'snow') paintScene(window.devicePixelRatio);
  settled = Array.from({ length: Math.ceil(width / STEP) + 1 }, (_, i) => type === "snow" ? 15 + 2 * Math.sin(i * .13) + snowHills(i * STEP) : 0);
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
  if (now - last < 49) return; // 20 frames a second is enough for weather
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  g.clearRect(0, 0, width, height);
  g.lineWidth = 1;
  if (type === 'fireworks') return fireworks(t, dt);
  if (type === 'snow') { g.drawImage(snowmanLayer, Math.max(0,width-SCENE.width-115), height-130, 150,130); twinkle(t); glowBulbs(t); }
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
  if (type === 'snow') { drawSettled(); drawPowder(dt); }
}

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
