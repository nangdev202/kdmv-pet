// Effects drawn around the pet, on their own see-through canvas so they suit every pet, 2D or 3D.
const petEffects = (() => {
  const W = 220;
  const H = 200;
  const canvas = document.createElement('canvas');
  canvas.id = 'effects';
  canvas.width = W * 2;
  canvas.height = H * 2;
  document.getElementById('creature').appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);

  const random = (from, to) => from + Math.random() * (to - from);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  // Beside the pet, so that its face stays clear.
  const beside = () => W / 2 + pick([-1, 1]) * random(52, 100);

  function glyph(text, x, y, size, color) {
    ctx.font = `${size}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(40,40,70,0.35)'; // shows up on light and dark desktops
    ctx.lineWidth = 2;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  }

  function dot(x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, radius), 0, Math.PI * 2);
    ctx.fill();
  }

  // Things that appear, move and fade: how often, how to make one, how to draw it.
  const rising = (every, chars, colors) => ({
    every,
    make: () => ({ x: beside(), y: random(100, 170), rise: random(22, 40), life: random(1.6, 2.6), size: random(13, 22), char: pick(chars), color: pick(colors) }),
    draw: (p) => glyph(p.char, p.x + Math.sin(p.age * 3 + p.size) * 6, p.y - p.rise * p.age, p.size, p.color),
  });
  const STYLES = {
    sparkles: {
      every: 0.12,
      make: () => ({ x: beside() + random(-12, 12), y: random(30, 165), life: random(0.7, 1.3), size: random(10, 22), color: pick(['#ffd84d', '#fff3b0', '#8fd8ff']) }),
      draw: (p) => glyph('✦', p.x, p.y, p.size * Math.sin(Math.PI * p.age / p.life), p.color),
    },
    hearts: rising(0.3, ['♥'], ['#ff5c8a', '#ff8fb1', '#e8436f']),
    notes: rising(0.35, ['♪', '♫', '♬'], ['#7c6cff', '#2fbfa5', '#ff9f43']),
    bubbles: {
      every: 0.2,
      make: () => ({ x: beside(), y: random(130, 180), rise: random(25, 50), life: random(1.8, 3), size: random(4, 10) }),
      draw: (p) => {
        const x = p.x + Math.sin(p.age * 2.5 + p.size) * 5;
        const y = p.y - p.rise * p.age;
        ctx.strokeStyle = '#6cc7ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.stroke();
        dot(x - p.size / 3, y - p.size / 3, p.size / 5, '#ffffff');
      },
    },
    fire: {
      every: 0.025,
      make: () => ({ x: W / 2 + random(-70, 70), y: random(172, 188), rise: random(28, 60), life: random(0.5, 0.9), size: random(4, 9) }),
      draw: (p) => dot(p.x, p.y - p.rise * p.age, p.size * (1 - p.age / p.life), `hsl(${50 - 50 * p.age / p.life}, 100%, 55%)`),
    },
    stars: {
      always: (time) => {
        for (let i = 0; i < 6; i++) {
          const turn = time * 1.6 + i * Math.PI / 3;
          const near = (Math.sin(turn) + 1) / 2; // smaller and fainter round the back
          ctx.globalAlpha = 0.35 + 0.65 * near;
          glyph('★', W / 2 + Math.cos(turn) * 92, 118 + Math.sin(turn) * 30, 12 + 10 * near, '#ffcf33');
        }
      },
    },
    electric: {
      every: 0.08,
      make: () => {
        const side = pick([-1, 1]);
        let x = W / 2 + side * random(55, 80);
        let y = random(45, 130);
        const points = [[x, y]];
        for (let i = 0; i < 4; i++) points.push([x += side * random(-4, 12), y += random(5, 14)]);
        return { points, life: 0.18 };
      },
      draw: (p) => {
        for (const [width, color] of [[4, '#4db8ff'], [1.5, '#ffffff']] as [number, string][]) {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.beginPath();
          p.points.forEach(([x, y]) => ctx.lineTo(x, y));
          ctx.stroke();
        }
      },
    },
    rainbow: {
      always: (time) => {
        for (let i = 0; i < 36; i++) {
          const turn = i * Math.PI / 18 + time * 1.2;
          dot(W / 2 + Math.cos(turn) * 86, 172 + Math.sin(turn) * 17, 4 + Math.sin(turn) * 1.5, `hsl(${i * 10}, 95%, 60%)`);
        }
      },
    },
  };

  let style = null;
  let parts = [];
  let timer = null;
  let last = 0;
  let due = 0;

  function frame() {
    const now = performance.now() / 1000;
    const dt = Math.min(0.1, now - last);
    last = now;
    ctx.clearRect(0, 0, W, H);
    for (due += dt; style.every && due >= style.every; due -= style.every) parts.push({ ...style.make(), age: 0 });
    parts = parts.filter((p) => (p.age += dt) < p.life);
    for (const p of parts) {
      ctx.globalAlpha = Math.min(1, 3 * (1 - p.age / p.life));
      style.draw(p);
    }
    ctx.globalAlpha = 1;
    style.always?.(now);
    ctx.globalAlpha = 1;
  }

  // Nothing runs while there is no effect to show.
  function set(name) {
    const next = STYLES[name] || null;
    if (next === style) return;
    style = next;
    parts = [];
    due = 0;
    clearInterval(timer);
    ctx.clearRect(0, 0, W, H);
    if (!style) return;
    last = performance.now() / 1000;
    timer = setInterval(frame, 1000 / 30);
  }

  return { set, names: Object.keys(STYLES) };
})();
