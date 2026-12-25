// The 3D Mochi. It reads its mood from the classes on #creature, the same ones
// that drive the 2D drawing, so the rest of the app does not care which is shown.

import * as THREE from '../../node_modules/three/build/three.module.js';

const creature = document.getElementById('creature');
const canvas = document.getElementById('pet3d');
const WIDTH = 220;
const HEIGHT = 180;

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.setSize(WIDTH, HEIGHT);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, WIDTH / HEIGHT, 0.1, 50);
camera.position.set(0, 1.9, 8.2);
camera.lookAt(0, 1.02, 0);
// Draw everything lower, so the feet meet the bottom of the window: that is the floor of the screen.
camera.setViewOffset(WIDTH, HEIGHT, 0, -21, WIDTH, HEIGHT);

// Sky light from above, warm sun from the upper left (as in the snow scene), cool light from behind.
scene.add(new THREE.HemisphereLight(0xf0f6ff, 0x767c99, 1.7));
const sun = new THREE.DirectionalLight(0xfff2e2, 2.1);
sun.position.set(-3, 4, 3);
scene.add(sun);
const backLight = new THREE.DirectionalLight(0xbcd4ff, 1.6);
backLight.position.set(3, 2, -3);
scene.add(backLight);

// ---- materials and helpers ----

// Matte, soft surfaces with a faint glow round the edges, like plush.
function toon(color, extra) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...extra });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
      outgoingLight += diffuseColor.rgb * rim * 0.3;
      #include <opaque_fragment>`);
  };
  return material;
}
const flat = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
const INK = 0x2d3142;
const ink = flat(INK);
const white = flat(0xffffff);
// The cartoon outline is switched off: shading and fur give the shapes their edges.
const outlineMaterial = flat(INK, { side: THREE.BackSide, visible: false });
const eyeGloss = new THREE.MeshStandardMaterial({ color: 0x15131f, roughness: 0.06, metalness: 0.2 });

function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// A slightly bigger inside-out copy makes the dark outline.
function outlined(m, thickness = 0.035) {
  m.geometry.computeBoundingSphere();
  const shell = new THREE.Mesh(m.geometry, outlineMaterial);
  shell.scale.setScalar(1 + thickness / m.geometry.boundingSphere.radius);
  m.add(shell);
  return m;
}

const tube = (points, radius, material, parent) => mesh(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 24, radius, 8),
  material, parent,
);

// ---- body ----

const pet = new THREE.Group(); // moves: hop, waddle
scene.add(pet);
const body = new THREE.Group(); // squashes and turns
body.position.y = 0.16;
pet.add(body);

// Half outline of the body, bottom to top, as (radius, height).
const PROFILE = [[0, 0], [0.55, 0.01], [0.95, 0.09], [1.14, 0.3], [1.16, 0.56], [1.05, 0.9], [0.84, 1.2], [0.56, 1.42], [0.28, 1.53], [0, 1.56]]
  .map(([r, y]) => new THREE.Vector2(r, y));
const outline = new THREE.SplineCurve(PROFILE).getPoints(60).map((p) => p.set(Math.max(0, p.x), p.y));

function radiusAt(y) {
  for (let i = 1; i < outline.length; i++) {
    const a = outline[i - 1];
    const b = outline[i];
    if (y <= b.y) return a.x + (b.x - a.x) * ((y - a.y) / (b.y - a.y || 1));
  }
  return 0;
}

// Depth of the body's front surface, used to stick the face onto it.
const front = (x, y, lift = 0) => Math.sqrt(Math.max(0, radiusAt(y) ** 2 - x * x)) + lift;

const skinGeometry = new THREE.LatheGeometry(outline, 64);
const position = skinGeometry.getAttribute('position');
skinGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(position.count * 3), 3));

// Where the second colour of a style goes, from 0 (none) to 1 (all), at a point on the body.
const scatter = (x, y, z, size) => Math.abs(Math.sin(Math.floor(x / size) * 127.1 + Math.floor(y / size) * 311.7 + Math.floor(z / size) * 74.7) * 43758.5453) % 1;
const banded = (value) => THREE.MathUtils.smoothstep(Math.sin(value), -0.25, 0.25);
const PATTERNS = {
  fade: (x, y) => THREE.MathUtils.smoothstep(y, 0.2, 1.45),
  halves: (x) => THREE.MathUtils.smoothstep(x, -0.12, 0.12),
  spots: (x, y, z) => (scatter(x + 0.17, y, z + 0.11, 0.34) > 0.74 ? 1 : 0),
  speckle: (x, y, z) => (scatter(x, y, z, 0.11) > 0.82 ? 1 : 0),
  bands: (x, y) => banded(y * 13),
  stripes: (x, y, z) => banded(Math.atan2(x, z) * 11) * THREE.MathUtils.smoothstep(y, 0.25, 0.6),
  swirl: (x, y, z) => banded(Math.atan2(x, z) * 3 + y * 7),
  rainbow: () => 0,
};

function paintSkin(main, belly, second, pattern) {
  const base = new THREE.Color(main);
  const pale = new THREE.Color(belly);
  const other = new THREE.Color(second || main);
  const colors = skinGeometry.getAttribute('color');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const inBelly = z > 0 ? 1 - THREE.MathUtils.smoothstep(Math.hypot(x / 0.7, (y - 0.2) / 0.38), 0.55, 1.15) : 0;
    const color = base.clone();
    if (pattern === 'rainbow') color.setHSL((y / 1.6 + 0.95) % 1, 0.85, 0.7);
    else if (pattern) color.lerp(other, PATTERNS[pattern](x, y, z));
    color.lerp(pale, pattern ? inBelly * 0.6 : inBelly);
    colors.setXYZ(i, color.r, color.g, color.b);
  }
  colors.needsUpdate = true;
}
const skin = mesh(skinGeometry, toon(0xffffff, { vertexColors: true }), body);
const shell = new THREE.Mesh(skinGeometry, outlineMaterial);
shell.scale.set(1.035, 1.03, 1.035);
shell.position.y = -0.022;
body.add(shell);

const limb = toon(0x8fd6b1);
const footShape = new THREE.SphereGeometry(0.26, 24, 16).scale(1.15, 0.62, 1.2);
const feet = [-0.46, 0.46].map((x) => outlined(mesh(footShape, limb, pet, x, 0.15, 0.78)));

// Little arms, each hanging from a shoulder so it can swing.
const armShape = new THREE.SphereGeometry(0.17, 20, 14).scale(0.75, 1.45, 0.75).translate(0, -0.18, 0);
const arms = [-1, 1].map((side) => {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 1.02, 0.72, 0.3);
  body.add(shoulder);
  outlined(mesh(armShape, limb, shoulder), 0.028);
  return shoulder;
});

// Two soft shine spots on the head.
const shine = flat(0xffffff, { transparent: true, opacity: 0.12, depthWrite: false }); // fur is not glossy
for (const [x, y, w, h] of [[-0.45, 1.24, 0.14, 0.075], [-0.66, 1.05, 0.05, 0.045]]) {
  const spot = mesh(new THREE.SphereGeometry(1, 16, 10).scale(w, h, 0.02), shine, body, x, y, front(x, y, 0.02));
  spot.rotation.set(-0.55, -0.45, 0.55);
}

// ---- sprout ----

const sprout = new THREE.Group();
sprout.position.y = 1.52;
body.add(sprout);
tube([[0, 0, 0], [0, 0.22, 0], [0.07, 0.4, 0]], 0.035, ink, sprout);

const leafMaterial = toon(0x6cc24a);
const veinMaterial = flat(0x3f8f36);
function leaf(length, angle) {
  const holder = new THREE.Group();
  holder.position.set(0.07, 0.39, 0);
  holder.rotation.z = angle;
  sprout.add(holder);
  const shape = new THREE.SphereGeometry(0.5, 24, 16).scale(length, length * 0.5, length * 0.2).translate(length * 0.5, 0, 0);
  outlined(mesh(shape, leafMaterial, holder), 0.025);
  tube([[0.02, 0, length * 0.1], [length * 0.45, 0.02, length * 0.11], [length * 0.82, 0, length * 0.07]], 0.012, veinMaterial, holder);
}
leaf(0.55, 0.35);
leaf(0.4, Math.PI - 0.5);

// ---- face ----

const face = new THREE.Group();
face.position.z = 0.045; // in front of the fur
body.add(face);

const groups = (names) => Object.fromEntries(names.map((name) => {
  const group = new THREE.Group();
  face.add(group);
  return [name, group];
}));
const eyes = groups(['open', 'closed', 'joy', 'hearts', 'dizzy', 'wink']);
const mouths = groups(['smile', 'frown', 'o', 'grin', 'yawn']);
const cheeks = [];
const brows = new THREE.Group();
face.add(brows);

// A line drawn on the body, from (x, y) points.
const onSkin = (points, parent, radius = 0.032) => tube(points.map(([x, y]) => [x, y, front(x, y, 0.025)]), radius, ink, parent);

const EYE_X = 0.37;
const EYE_Y = 0.84;
const blinkers = [];

const heart = new THREE.Shape();
heart.moveTo(0, -0.14);
heart.bezierCurveTo(-0.24, 0.02, -0.15, 0.18, 0, 0.06);
heart.bezierCurveTo(0.15, 0.18, 0.24, 0.02, 0, -0.14);
const heartGeometry = new THREE.ShapeGeometry(heart, 16);
const red = flat(0xff5d7a);
const iris = flat(0x4f8f86);

// A blush that fades out at the edges.
function glow(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gradient = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'transparent');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
}
const blush = glow('rgba(255, 120, 150, 0.95)');

for (const side of [-1, 1]) {
  const x = side * EYE_X;
  const open = new THREE.Group();
  open.position.set(x, EYE_Y, front(x, EYE_Y, -0.01));
  open.rotation.y = side * 0.33;
  eyes.open.add(open);
  mesh(new THREE.SphereGeometry(0.17, 28, 20).scale(0.9, 1.15, 0.45), eyeGloss, open);
  mesh(new THREE.SphereGeometry(0.11, 20, 12).scale(0.95, 0.6, 0.25), iris, open, 0, -0.09, 0.064);
  mesh(new THREE.SphereGeometry(0.058, 14, 10), white, open, 0.045, 0.07, 0.072);
  mesh(new THREE.SphereGeometry(0.026, 10, 8), white, open, -0.055, -0.055, 0.092);
  blinkers.push(open);

  onSkin([[x - 0.14, EYE_Y], [x, EYE_Y - 0.09], [x + 0.14, EYE_Y]], eyes.closed);
  onSkin([[x - 0.14, EYE_Y - 0.06], [x, EYE_Y + 0.08], [x + 0.14, EYE_Y - 0.06]], eyes.joy);
  const love = mesh(heartGeometry, red, eyes.hearts, x, EYE_Y, front(x, EYE_Y, 0.07));
  love.rotation.y = side * 0.33;
  onSkin([[x + side * 0.16, EYE_Y + 0.27], [x - side * 0.14, EYE_Y + 0.19]], brows, 0.028);

  const cheekX = side * 0.66;
  const cheek = mesh(new THREE.PlaneGeometry(0.42, 0.28), blush, face, cheekX, 0.6, front(cheekX, 0.6, 0.035));
  cheeks.push(cheek);
  for (const flip of [1, -1]) onSkin([[x - 0.11, EYE_Y - 0.11 * flip], [x + 0.11, EYE_Y + 0.11 * flip]], eyes.dizzy, 0.03);
  // Winking: the left eye stays open, the right one smiles.
  if (side > 0) onSkin([[x - 0.14, EYE_Y - 0.06], [x, EYE_Y + 0.08], [x + 0.14, EYE_Y - 0.06]], eyes.wink);
  else {
    const winker = new THREE.Group();
    winker.position.set(x, EYE_Y, front(x, EYE_Y, -0.01));
    winker.rotation.y = side * 0.33;
    eyes.wink.add(winker);
    mesh(new THREE.SphereGeometry(0.17, 28, 20).scale(0.9, 1.15, 0.45), eyeGloss, winker);
    mesh(new THREE.SphereGeometry(0.058, 14, 10), white, winker, 0.045, 0.07, 0.072);
  }
  cheek.rotation.y = side * 0.6;
}

onSkin([[-0.14, 0.62], [0, 0.53], [0.14, 0.62]], mouths.smile);
onSkin([[-0.14, 0.54], [0, 0.62], [0.14, 0.54]], mouths.frown);

const mouthRed = flat(0x7a3b52);
function openMouth(parent, geometry, y) {
  const holder = new THREE.Group();
  holder.position.set(0, y, front(0, y, 0.03));
  parent.add(holder);
  outlined(mesh(geometry, mouthRed, holder), 0.022);
  return holder;
}
const yawnMouth = openMouth(mouths.yawn, new THREE.SphereGeometry(0.16, 24, 16).scale(0.85, 1.15, 0.25), 0.54);
const oMouth = openMouth(mouths.o, new THREE.SphereGeometry(0.095, 20, 14).scale(0.9, 1.1, 0.25), 0.57);
const grinMouth = openMouth(mouths.grin, new THREE.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.95, 0.3), 0.63);

// ---- pet shapes ----

// Every shape shares the body and face; these are the parts that differ.
const inner = toon(0xff9fb2);
const kinds = { sprout: [sprout] };

function part(kind, parent = body) {
  const group = new THREE.Group();
  group.visible = false;
  parent.add(group);
  (kinds[kind] ||= []).push(group);
  return group;
}

for (const side of [-1, 1]) {
  const catEar = part('cat');
  catEar.position.set(side * 0.62, 1.3, 0.05);
  catEar.rotation.z = -side * 0.42;
  outlined(mesh(new THREE.ConeGeometry(0.33, 0.56, 24).scale(1, 1, 0.6), limb, catEar, 0, 0.2, 0), 0.03);
  mesh(new THREE.ConeGeometry(0.17, 0.32, 20).scale(1, 1, 0.3), inner, catEar, 0, 0.15, 0.18);

  const longEar = part('bunny');
  longEar.position.set(side * 0.38, 1.42, -0.05);
  longEar.rotation.z = -side * 0.2;
  longEar.scale.y = 0.85; // stays inside the picture when jumping
  outlined(mesh(new THREE.SphereGeometry(0.2, 24, 16).scale(0.9, 2.3, 0.55), limb, longEar, 0, 0.4, 0), 0.03);
  mesh(new THREE.SphereGeometry(0.11, 16, 12).scale(0.8, 2.7, 0.35), inner, longEar, 0, 0.4, 0.11);

  const roundEar = part('bear');
  roundEar.position.set(side * 0.72, 1.3, 0.05);
  outlined(mesh(new THREE.SphereGeometry(0.27, 24, 16).scale(1, 1, 0.6), limb, roundEar), 0.03);
  mesh(new THREE.SphereGeometry(0.14, 16, 12).scale(1, 1, 0.35), inner, roundEar, 0, -0.02, 0.15);

  // Whiskers.
  const whiskers = part('cat', face);
  for (const [y, tip] of [[0.66, 0.71], [0.55, 0.5]]) {
    tube([[side * 0.74, y, front(0.74, y, 0.04)], [side * 1.06, (y + tip) / 2, front(0.74, y, 0.02)], [side * 1.34, tip, front(0.74, y, -0.12)]], 0.012, ink, whiskers);
  }
}

const catTail = part('cat');
const tailPoints = [[0.9, 0.25, -0.45], [1.3, 0.35, -0.4], [1.42, 0.75, -0.3], [1.3, 1.05, -0.2]];
tube(tailPoints, 0.105, ink, catTail);
tube(tailPoints, 0.078, limb, catTail).position.z = 0.04;
const puff = part('bunny');
outlined(mesh(new THREE.SphereGeometry(0.24, 20, 14), toon(0xffffff), puff, 1.1, 0.35, -0.3), 0.028);
const stub = part('bear');
outlined(mesh(new THREE.SphereGeometry(0.17, 20, 14), limb, stub, 1.13, 0.35, -0.3), 0.028);

// Fox: tall dark-tipped ears and a bushy tail with a white tip.
const cream = toon(0xfff6e8);
for (const side of [-1, 1]) {
  const ear = part('fox');
  ear.position.set(side * 0.6, 1.32, 0.05);
  ear.rotation.z = -side * 0.36;
  outlined(mesh(new THREE.ConeGeometry(0.34, 0.72, 24).scale(1, 1, 0.55), limb, ear, 0, 0.27, 0), 0.03);
  mesh(new THREE.ConeGeometry(0.17, 0.4, 20).scale(1, 1, 0.3), cream, ear, 0, 0.19, 0.17);
  mesh(new THREE.ConeGeometry(0.13, 0.26, 20).scale(1.05, 1, 0.62), ink, ear, 0, 0.52, 0);
}
const brush = part('fox');
brush.position.set(1.18, 0.55, -0.4);
brush.rotation.z = -0.6;
outlined(mesh(new THREE.SphereGeometry(0.28, 24, 16).scale(1, 1.9, 0.9), limb, brush), 0.03);
outlined(mesh(new THREE.SphereGeometry(0.17, 20, 14).scale(1, 1.3, 0.9), cream, brush, 0, 0.45, 0.02), 0.02);

// Dragon: little horns, wings and a pointed tail.
for (const side of [-1, 1]) {
  const horn = part('dragon');
  horn.position.set(side * 0.48, 1.38, 0.1);
  horn.rotation.z = -side * 0.5;
  outlined(mesh(new THREE.ConeGeometry(0.14, 0.42, 16), cream, horn, 0, 0.17, 0), 0.025);

  const wing = part('dragon');
  wing.position.set(side * 0.9, 0.9, -0.35);
  wing.scale.x = side;
  const sail = new THREE.Shape();
  sail.moveTo(0, -0.1);
  sail.lineTo(0.15, 0.45);
  sail.lineTo(0.85, 0.65);
  sail.quadraticCurveTo(0.62, 0.42, 0.72, 0.22);
  sail.quadraticCurveTo(0.45, 0.22, 0.46, -0.02);
  sail.quadraticCurveTo(0.22, 0.08, 0, -0.1);
  mesh(new THREE.ShapeGeometry(sail, 12), toon(0xff9fb2, { side: THREE.DoubleSide }), wing);
  tube([[0, -0.1, 0.01], [0.15, 0.45, 0.01], [0.85, 0.65, 0.01]], 0.035, ink, wing);
}
const dragonTail = part('dragon');
const spine = [[0.9, 0.22, -0.4], [1.3, 0.2, -0.3], [1.5, 0.45, -0.2], [1.52, 0.72, -0.15]];
tube(spine, 0.1, ink, dragonTail);
tube(spine, 0.074, limb, dragonTail).position.z = 0.04;
outlined(mesh(new THREE.ConeGeometry(0.17, 0.3, 4).scale(1, 1, 0.45), limb, dragonTail, 1.52, 0.86, -0.12), 0.025);

// The other pets are built from the same few shapes.
const dark = toon(0x4a4e69);
const orange = toon(0xffa52e);
const rose = toon(0xff9fb2);
const paper = toon(0xffffff);
const ball = (radius, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(radius, 24, 16).scale(sx, sy, sz);

// Adds a shape to a pet, outlined unless the thickness is 0.
function add(kind, geometry, material, at, { turn = [0, 0, 0], edge = 0.025, parent = body } = {}) {
  const m = mesh(geometry, material, part(kind, parent), ...at);
  m.rotation.set(...turn);
  if (edge) outlined(m, edge);
  return m;
}
// Something lying flat against the front of the body, such as a nose or an eye patch.
const patch = (kind, material, x, y, w, h, lift = 0, tilt = 0) => add(kind, ball(1, w, h, 0.045), material,
  [x, y, front(x, y, lift)], { turn: [-0.15, x * 0.8, tilt], edge: 0, parent: face });
const beak = (kind, y) => add(kind, new THREE.ConeGeometry(0.11, 0.2, 16).scale(1.2, 1, 0.8), orange,
  [0, y, front(0, y, 0.07)], { turn: [Math.PI / 2, 0, 0], edge: 0.018 });
const stripe = (kind, material, y, thickness) => add(kind,
  new THREE.TorusGeometry(radiusAt(y) + 0.005, thickness, 10, 48).rotateX(Math.PI / 2), material, [0, y, 0], { edge: 0 });

for (const s of [-1, 1]) {
  add('panda', ball(0.25, 1, 1, 0.6), dark, [s * 0.68, 1.33, 0.05]);
  patch('panda', dark, s * 0.4, 0.82, 0.24, 0.29, -0.035, s * 0.45);

  add('frog', ball(0.29), limb, [s * 0.5, 1.36, 0.12]);
  add('frog', ball(0.17, 1, 1, 0.6), paper, [s * 0.5, 1.42, 0.36], { edge: 0 });
  add('frog', ball(0.075, 1, 1, 0.5), ink, [s * 0.5, 1.42, 0.47], { edge: 0 });

  patch('penguin', paper, s * 0.33, 0.84, 0.31, 0.34, -0.02);

  add('pig', new THREE.ConeGeometry(0.26, 0.4, 20).scale(1, 1, 0.45), limb, [s * 0.66, 1.34, 0.15], { turn: [0.35, 0, -s * 0.7] });

  add('koala', ball(0.42, 1, 1, 0.55), limb, [s * 0.92, 1.18, -0.05]);
  add('koala', ball(0.24, 1, 1, 0.3), paper, [s * 0.92, 1.18, 0.19], { edge: 0 });

  add('mouse', ball(0.46, 1, 1, 0.25), limb, [s * 0.74, 1.4, -0.05]);
  add('mouse', ball(0.3, 1, 1, 0.2), rose, [s * 0.74, 1.4, 0.07], { edge: 0 });

  add('unicorn', new THREE.ConeGeometry(0.19, 0.42, 16).scale(1, 1, 0.6), limb, [s * 0.66, 1.37, 0], { turn: [0, 0, -s * 0.5] });

  add('owl', new THREE.ConeGeometry(0.2, 0.5, 16).scale(1, 1, 0.55), limb, [s * 0.66, 1.37, 0.05], { turn: [0, 0, -s * 0.75] });
  patch('owl', paper, s * 0.37, 0.84, 0.3, 0.31, -0.02);

  // Three frilly gills on each side.
  [[1.3, 0.55], [1.05, 0], [0.8, -0.45]].forEach(([y, lean]) => add('axolotl', ball(0.1, 3.2, 0.9, 0.7), rose,
    [s * (radiusAt(y) + 0.2), y, 0], { turn: [0, 0, s * lean] }));

  add('deer', ball(0.14, 2.3, 0.9, 0.5), limb, [s * 0.9, 1.16, 0], { turn: [0, 0, s * 0.3] });
  const antler = part('deer');
  const wood = toon(0x9a6a43);
  tube([[s * 0.3, 1.42, 0], [s * 0.45, 1.76, 0], [s * 0.66, 2.02, 0]], 0.055, wood, antler);
  tube([[s * 0.44, 1.74, 0], [s * 0.3, 1.96, 0]], 0.042, wood, antler);

  add('sheep', ball(0.16, 2, 0.85, 0.6), dark, [s * 0.99, 1.08, 0.1], { turn: [0, 0, -s * 0.35] });

  add('bee', ball(0.4, 0.75, 1.15, 0.12), toon(0xdff1ff), [s * 1.12, 1.24, -0.4], { turn: [0, 0, -s * 0.7] });
  const feeler = part('bee');
  tube([[s * 0.2, 1.48, 0.1], [s * 0.3, 1.84, 0.1], [s * 0.48, 1.98, 0.1]], 0.028, ink, feeler);
  mesh(ball(0.085), ink, feeler, s * 0.48, 1.98, 0.1);

  // Curling arms along the ground.
  for (const [reach, depth] of [[1.3, 0.35], [1.15, -0.35]]) {
    const arm = part('octopus');
    tube([[s * 0.8, 0.25, depth], [s * reach, 0.06, depth], [s * (reach + 0.22), 0.14, depth], [s * (reach + 0.16), 0.3, depth]], 0.1, limb, arm);
    mesh(ball(0.1), limb, arm, s * (reach + 0.16), 0.3, depth);
  }
}

const animalPaint = new Map();
function paint(hex) {
  if (!animalPaint.has(hex)) animalPaint.set(hex, toon(hex));
  return animalPaint.get(hex);
}
for (const [id] of PETS) {
  animalDetails(id,
    (hex, x, y, w, h, tilt = 0, z = 0) =>
      add(id, ball(1, w, h, Math.min(w, h, .2)), paint(hex), [x,y,z],
        { turn: [0,0,tilt], edge: Math.min(.024, w*.25) }),
    (hex, x, y, w, h, tilt) => patch(id, paint(hex), x, y, w, h, .022, tilt),
    (hex, x, y, w, h, tilt, z = 0) =>
      add(id, new THREE.ConeGeometry(w, h, 16), paint(hex), [x,y,z], { turn: [0,0,tilt] })
  );
}

beak('penguin', 0.69);
beak('chick', 0.69);
beak('owl', 0.69);
[[-0.14, 1.6, 0.5], [0, 1.68, 0], [0.14, 1.6, -0.5]].forEach(([x, y, lean]) => add('chick', ball(0.07, 0.7, 2.2, 0.7), limb, [x, y, 0.1], { turn: [0, 0, lean], edge: 0.018 }));

patch('pig', rose, 0, 0.72, 0.17, 0.11, 0.05);
for (const s of [-1, 1]) patch('pig', ink, s * 0.065, 0.72, 0.03, 0.045, 0.1);
patch('koala', dark, 0, 0.73, 0.12, 0.16, 0.03);
patch('mouse', rose, 0, 0.7, 0.07, 0.05, 0.02);
patch('deer', ink, 0, 0.7, 0.085, 0.06, 0.02);
for (const [x, y] of [[-0.3, 1.32], [0.05, 1.42], [0.36, 1.28]]) patch('deer', paper, x, y, 0.07, 0.06, 0.01);
const mouseTail = part('mouse');
tube([[0.95, 0.2, -0.4], [1.5, 0.15, -0.3], [1.65, 0.5, -0.2], [1.45, 0.75, -0.2]], 0.045, rose, mouseTail);

add('unicorn', new THREE.ConeGeometry(0.11, 0.62, 16), toon(0xffd25a), [0, 1.78, 0.2], { turn: [0.15, 0, 0] });
['#ff8fb1', '#ffc857', '#6fd3a8', '#6fb4ff'].forEach((colour, i) => add('unicorn', ball(0.2 - i * 0.015), toon(colour),
  [-0.2 - i * 0.24, 1.55 - i * i * 0.07 - i * 0.07, 0.1]));

for (const [x, y, z, r] of [[0, 1.57, 0, 0.3], [-0.38, 1.45, 0.1, 0.25], [0.38, 1.45, 0.1, 0.25], [-0.2, 1.45, 0.42, 0.21], [0.2, 1.45, 0.42, 0.21], [-0.68, 1.27, 0, 0.2], [0.68, 1.27, 0, 0.2]]) {
  add('sheep', ball(r), paper, [x, y, z], { edge: 0.02 });
}

stripe('bee', dark, 0.34, 0.075);
stripe('bee', dark, 1.27, 0.06);
add('bee', new THREE.ConeGeometry(0.11, 0.3, 14), ink, [1.2, 0.34, -0.3], { turn: [0, 0, -Math.PI / 2], edge: 0 });

// ---- accessories and themes ----

const accessories = {};
function accessory(name, parent) {
  const group = new THREE.Group();
  group.visible = false;
  parent.add(group);
  accessories[name] = group;
  return group;
}

const pink = toon(0xff7a9c);
const bow = accessory('bow', body);
bow.position.set(0.62, 1.36, front(0.62, 1.36, 0.12));
bow.rotation.set(-0.4, 0.4, -0.35);
for (const side of [-1, 1]) {
  outlined(mesh(new THREE.SphereGeometry(0.17, 20, 14).scale(1.15, 0.8, 0.5), pink, bow, side * 0.17, 0, 0), 0.025);
}
outlined(mesh(new THREE.SphereGeometry(0.085, 16, 12), pink, bow, 0, 0, 0.04), 0.022);

const glasses = accessory('glasses', face);
const rimShape = new THREE.TorusGeometry(0.235, 0.028, 10, 36);
for (const side of [-1, 1]) {
  const lens = mesh(rimShape, ink, glasses, side * EYE_X, EYE_Y, front(side * EYE_X, EYE_Y, 0.14));
  lens.rotation.y = side * 0.28;
}
tube([[-0.14, EYE_Y + 0.03, front(0, EYE_Y, 0.15)], [0, EYE_Y + 0.08, front(0, EYE_Y, 0.17)], [0.14, EYE_Y + 0.03, front(0, EYE_Y, 0.15)]], 0.024, ink, glasses);

const hat = accessory('hat', body);
hat.position.set(-0.5, 1.34, 0.1);
hat.rotation.z = 0.42;
outlined(mesh(new THREE.ConeGeometry(0.3, 0.62, 28), toon(0x6f8cff), hat, 0, 0.3, 0), 0.028);
mesh(new THREE.SphereGeometry(0.09, 16, 12), toon(0xffd25a), hat, 0, 0.64, 0);
const band = mesh(new THREE.TorusGeometry(0.29, 0.045, 10, 32), toon(0xffd25a), hat, 0, 0.02, 0);
band.rotation.x = Math.PI / 2;

const phones = accessory('headphones', body);
const plastic = toon(0x4a4e69);
tube([[-1.02, 0.95, 0], [-0.82, 1.45, 0], [0, 1.72, -0.05], [0.82, 1.45, 0], [1.02, 0.95, 0]], 0.06, plastic, phones);
for (const side of [-1, 1]) {
  outlined(mesh(new THREE.SphereGeometry(0.25, 24, 16).scale(0.6, 1, 1), plastic, phones, side * 1.04, 0.92, 0), 0.028);
  mesh(new THREE.SphereGeometry(0.13, 16, 12).scale(0.5, 1, 1), pink, phones, side * 1.19, 0.92, 0);
}

const nightcap = new THREE.Group();
nightcap.position.set(0.42, 1.36, 0.05);
nightcap.rotation.z = -0.75;
body.add(nightcap);
const capCloth = toon(0x5b6bd8);
outlined(mesh(new THREE.ConeGeometry(0.4, 0.75, 28), capCloth, nightcap, 0, 0.34, 0), 0.028);
outlined(mesh(new THREE.TorusGeometry(0.37, 0.07, 10, 32).rotateX(Math.PI / 2), toon(0xffffff), nightcap, 0, 0.02, 0), 0.02);
outlined(mesh(new THREE.SphereGeometry(0.12, 16, 12), toon(0xffffff), nightcap, 0, 0.75, 0), 0.025);

const santa = accessory('santa', body);
santa.position.set(-0.3, 1.4, 0.08);
santa.rotation.z = 0.5;
const red2 = toon(0xe0444f);
const fur = toon(0xffffff);
outlined(mesh(new THREE.ConeGeometry(0.42, 0.72, 28), red2, santa, 0, 0.34, 0), 0.028);
outlined(mesh(new THREE.TorusGeometry(0.39, 0.085, 10, 32).rotateX(Math.PI / 2), fur, santa, 0, 0.02, 0), 0.02);
outlined(mesh(new THREE.SphereGeometry(0.13, 16, 12), fur, santa, 0, 0.73, 0), 0.025);

const crown = accessory('crown', body);
crown.position.set(0, 1.55, 0.25);
crown.rotation.x = 0.15;
const gold = toon(0xffcc33);
outlined(mesh(new THREE.CylinderGeometry(0.33, 0.3, 0.16, 28), gold, crown, 0, 0.04, 0), 0.025);
for (let i = 0; i < 5; i++) {
  const angle = (i / 5) * Math.PI * 2;
  outlined(mesh(new THREE.ConeGeometry(0.09, 0.22, 12), gold, crown, Math.sin(angle) * 0.26, 0.22, Math.cos(angle) * 0.26), 0.018);
}
mesh(new THREE.SphereGeometry(0.06, 12, 8), toon(0xe0444f), crown, 0, 0.04, 0.33);

const wizard = accessory('wizard', body);
wizard.position.set(-0.22, 1.44, 0.05);
wizard.rotation.z = 0.28;
const night = toon(0x3d3a8c);
outlined(mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.05, 32), night, wizard), 0.022);
outlined(mesh(new THREE.ConeGeometry(0.33, 0.7, 28), night, wizard, 0, 0.36, 0), 0.028);
mesh(new THREE.SphereGeometry(0.065, 12, 8), gold, wizard, 0.04, 0.28, 0.25);

// ---- dressed for the weather ----

const scarf = new THREE.Group();
body.add(scarf);
const wool = toon(0xe0444f);
outlined(mesh(new THREE.TorusGeometry(radiusAt(0.3) + 0.01, 0.1, 12, 48).rotateX(Math.PI / 2), wool, scarf, 0, 0.3, 0), 0.012);
const tailEnd = mesh(new THREE.CapsuleGeometry(0.11, 0.2, 6, 12), wool, scarf, 0.55, 0.18, front(0.55, 0.28, 0.08));
tailEnd.rotation.z = 0.25;
outlined(tailEnd, 0.022);

const umbrella = new THREE.Group();
pet.add(umbrella);
const canopy = toon(0x5b6bd8, { side: THREE.DoubleSide });
const dome = mesh(new THREE.SphereGeometry(1.05, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.3), canopy, umbrella, 0.3, 1.45, 0.1);
dome.rotation.z = -0.18;
tube([[1.18, 0.75, 0.45], [0.85, 1.55, 0.3], [0.49, 2.5, 0.1]], 0.03, ink, umbrella);

// What the body feels like: roughness, metalness, how solid, and how much it glows.
const SURFACES = {
  fur: [0.82, 0, 1, 0], smooth: [0.7, 0, 1, 0], glossy: [0.18, 0.05, 1, 0],
  metal: [0.24, 0.6, 1, 0.12], jelly: [0.08, 0, 0.68, 0.18], glow: [0.55, 0, 1, 0.45],
};
function setSurface(name, tint) {
  const [roughness, metalness, opacity, glow] = SURFACES[name] || SURFACES.fur;
  for (const material of [skin.material, limb]) {
    Object.assign(material, { roughness, metalness, opacity });
    if (material.transparent !== opacity < 1) {
      material.transparent = opacity < 1;
      material.needsUpdate = true;
    }
    material.emissive.set(tint).multiplyScalar(glow);
  }
  for (const layer of coats) layer.visible = name === 'fur' || !SURFACES[name];
}

let styleKey = '';
function applyStyle() {
  const { theme = 'mint', accessory: worn = 'none', kind = 'sprout', color = '', style: chosen = '' } = creature.dataset;
  if (theme + worn + kind + color + chosen === styleKey) return;
  styleKey = theme + worn + kind + color + chosen;
  for (const [name, parts] of Object.entries(kinds)) for (const group of parts) group.visible = name === kind;
  const colors = THEMES[theme] || THEMES.mint;
  const style = window.findStyle(chosen);
  paintSkin(colors.skin, colors.belly, style?.second, style?.pattern);
  setSurface(style?.surface, colors.skin);
  limb.color.set(kind === 'panda' ? 0x4a4e69 : colors.limb);
  leafMaterial.color.set(colors.leaf);
  veinMaterial.color.set(colors.vein);
  iris.color.set(colors.iris);
  for (const [name, group] of Object.entries(accessories)) group.visible = name === worn;
}

// ---- fur ----

// Fur is drawn as thin layers above the surface; each layer keeps only the tips of the hairs
// that are still that long. The layers share the surface's geometry and colour.
const FUR = { layers: 14, length: 0.045, density: 42 };
const furCoats = new Map(); // surface material -> one material per layer
function furLayers(surface) {
  if (!furCoats.has(surface)) {
    furCoats.set(surface, Array.from({ length: FUR.layers }, (_, i) => {
      const h = (i + 1) / FUR.layers;
      const material = new THREE.MeshStandardMaterial({ vertexColors: surface.vertexColors, roughness: 0.95 });
      material.color = surface.color; // the same object, so theme changes reach the fur
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { furHeight: { value: h } });
        shader.vertexShader = 'uniform float furHeight;\nvarying vec3 vFur;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vFur = position;
          transformed += normalize(objectNormal) * ${FUR.length} * furHeight;
          transformed.y -= ${FUR.length * 0.5} * furHeight * furHeight;`, // hairs droop a little
        );
        shader.fragmentShader = 'uniform float furHeight;\nvarying vec3 vFur;\n' + shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 strand = vFur * ${FUR.density.toFixed(1)};
          float grows = fract(sin(dot(floor(strand), vec3(127.1, 311.7, 74.7))) * 43758.5453);
          if (grows < furHeight * 0.85 || length(fract(strand) - 0.5) > 0.82 - 0.42 * furHeight) discard;
          diffuseColor.rgb *= mix(0.8, 1.2, furHeight) * (0.92 + 0.16 * grows);`,
        );
      };
      return material;
    }));
  }
  return furCoats.get(surface);
}

const bare = [];
const coats = []; // the fur, so that a style can take it off
scene.traverse((object) => {
  if (object.isMesh && (object.material === skin.material || object.material === limb)) bare.push(object);
});
for (const object of bare) {
  for (const material of furLayers(object.material)) {
    const layer = mesh(object.geometry, material, object);
    coats.push(layer);
    layer.raycast = () => {}; // clicks are tested against the surface itself
  }
}

// ---- floating extras and shadow ----

function sprite(text, size, color = '#2d3142', edge = '#fff') {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 44px "Segoe UI Emoji", "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 6;
  g.strokeStyle = edge;
  g.strokeText(text, 32, 34);
  g.fillStyle = color;
  g.fillText(text, 32, 34);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  s.scale.setScalar(size);
  scene.add(s);
  return s;
}

const extras = {
  zzz: [sprite('z', 0.34, '#5b6bd8'), sprite('z', 0.42, '#5b6bd8'), sprite('Z', 0.5, '#5b6bd8')],
  dots: [0.22, 0.28, 0.36].map((size) => sprite('●', size, '#ffffff', '#2d3142')),
  food: ['🍙', '🍎', '🍰', '🍵'].map((emoji) => sprite(emoji, 0.6)),
  butterfly: [sprite('🦋', 0.5)],
  ball: [sprite('⚽', 0.45)],
  dream: ['🍙', '⭐', '🌸', '🍰'].map((emoji) => sprite(emoji, 0.42)),
  heart: [sprite('💗', 0.55)],
  notes: [sprite('♪', 0.42, '#7b5cd6'), sprite('♫', 0.46, '#e0608a')],
  tears: [sprite('💧', 0.24), sprite('💧', 0.24)],
  stars: [0, 1, 2].map(() => sprite('★', 0.28, '#ffd25a', '#c9861a')),
  listening: [sprite('👂', 0.55)],
  proud: [sprite('🏅', 0.5)],
  laughing: [sprite('😂', 0.45)],
  giggle: [sprite('🤭', 0.45)],
  whistle: [sprite('🎵', 0.45)],
  angry: [sprite('💢', 0.45)],
  hug: [sprite('🤗', 0.55)],
  hiccup: [sprite('❗', 0.4)],
  scared: [sprite('💦', 0.4)],
  confused: [sprite('?', 0.6, '#5b6bd8')],
  bored: [sprite('…', 0.6, '#5b6bd8')],
  celebrating: [sprite('🎉', 0.5), sprite('🎊', 0.45)],
  fly: [sprite('☁️', 0.45), sprite('☁️', 0.35)],
  swim: [sprite('🌊', 0.55), sprite('🌊', 0.55)],
  splash: [0, 1, 2].map(() => sprite('💦', 0.4)),
  sing: [sprite('🎤', 0.85), sprite('♪', 0.42, '#7b5cd6'), sprite('♫', 0.46, '#e0608a')],
  roar: [sprite('📢', 0.45)],
  dig: [0, 1, 2].map(() => sprite('🟤', 0.2)),
  hide: [sprite('🍃', 0.55), sprite('🍃', 0.5)],
  magic: [0, 1, 2].map(() => sprite('✨', 0.4)),
  fire: [0, 1, 2].map(() => sprite('🔥', 0.5)),
  // One or three little pictures for each of the everyday skills.
  kiss: [0, 1, 2].map(() => sprite('💋', 0.34)),
  sneeze: [sprite('💨', 0.6)],
  balloon: [sprite('🎈', 0.75)],
  skate: [sprite('🛹', 0.8)],
  read: [sprite('📖', 0.7)],
  guitar: [sprite('🎸', 0.75)],
  rainbow: [sprite('🌈', 0.95)],
  snack: [sprite('🍪', 0.5)],
  exercise: [sprite('🏋️', 0.55)],
  bubbles: [0, 1, 2].map(() => sprite('🫧', 0.4)),
  photo: [sprite('📸', 0.55)],
  yoga: [sprite('🪷', 0.6)],
  dust: [0, 1, 2].map(() => sprite('●', 0.3, '#e8e6df', '#b9b6ac')),
  bubble: [sprite('○', 0.5, '#8fc2f5', '#ffffff')],
  sparkle: [sprite('✦', 0.32, '#ffd25a', '#c9861a'), sprite('✦', 0.24, '#ffd25a', '#c9861a')],
};

// Shadows fade out softly: a wide one under the body and a darker one where each foot touches.
const shade = document.createElement('canvas');
shade.width = shade.height = 64;
{
  const g = shade.getContext('2d');
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(20, 28, 55, 1)');
  fade.addColorStop(0.55, 'rgba(20, 28, 55, 0.7)');
  fade.addColorStop(1, 'rgba(20, 28, 55, 0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
}
const shadeMap = new THREE.CanvasTexture(shade);
function softShadow(opacity) {
  const patch = mesh(new THREE.CircleGeometry(1, 32), flat(0xffffff, { map: shadeMap, transparent: true, opacity, depthWrite: false }), scene);
  patch.rotation.x = -Math.PI / 2;
  return patch;
}
const shadow = softShadow(0.32);
shadow.scale.set(1.3, 0.75, 1);
const footShadows = feet.map(() => softShadow(0.45));
const footPlace = new THREE.Vector3();

// ---- animation ----

const wave = (t, period) => Math.sin((t / period) * Math.PI * 2);
const pulse = (age, length) => Math.sin(Math.min(1, age / length) * Math.PI); // 0, up to 1, back to 0
let classes = '';
let since = 0; // when the mood last changed

function show(list, on, place) {
  list.forEach((s, i) => {
    s.visible = on;
    if (on) place(s, i);
  });
}

// Moves a value part of the way to its goal; the same speed at any frame rate.
const ease = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
const pose = { x: 0, lift: 0, tilt: 0, sx: 1, sy: 1, turn: 0, nod: 0 };
let previous = 0;
let shownEye = 'open';
let eyeSince = 0;

// How wide and tall each body shape is.
const BUILDS = { slim: [0.76, 1.05], normal: [1, 1], chubby: [1.14, 0.97] };

function animate(now) {
  const t = now / 1000;
  const dt = Math.min(0.05, t - previous);
  previous = t;
  if (creature.getAttribute('class') !== classes) {
    classes = creature.getAttribute('class');
    since = t;
  }
  applyStyle();
  const has = (...names) => names.some((name) => creature.classList.contains(name));
  const age = t - since;
  const asleep = has('sleeping');
  const dragged = has('dragged');
  const running = has('running');
  const walking = has('walking') && !running;
  const direction = Number(creature.dataset.direction || 0);

  // ---- face ----
  const eye = has('dizzy') ? 'dizzy' : has('wink') ? 'wink' : has('love') ? 'hearts'
    : has('happy', 'eating', 'dancing', 'jumping', 'spinning', 'proud', 'laughing', 'celebrating', 'fly', 'swim', 'hop', 'roll', 'flip', 'sing', 'magic', 'splash', 'kiss', 'guitar', 'rainbow', 'snack', 'skate', 'photo', 'giggle', 'hug', 'whistle') ? 'joy'
      : asleep || has('yawning', 'crying', 'stretching', 'shy', 'yoga', 'sneeze') ? 'closed' : 'open';
  const mouth = has('grooving') ? 'grin'
    : has('yawning') ? 'yawn'
    : has('talking', 'happy', 'love', 'excited', 'dancing', 'jumping', 'spinning', 'laughing', 'celebrating', 'fly', 'swim', 'roll', 'flip', 'magic', 'splash', 'guitar', 'rainbow', 'skate', 'photo', 'balloon', 'giggle', 'hug') ? 'grin'
      : has('sad', 'hungry', 'angry', 'crying', 'confused', 'bored') ? 'frown'
        : has('surprised', 'curious', 'eating', 'dizzy', 'running', 'scared', 'sing', 'roar', 'fire', 'kiss', 'sneeze', 'bubbles', 'exercise', 'snack', 'whistle', 'hiccup') || dragged || asleep ? 'o' : 'smile';
  if (eye !== shownEye) {
    shownEye = eye;
    eyeSince = t;
  }
  const settling = Math.min(1, 0.15 + (t - eyeSince) / 0.18);
  for (const [name, group] of Object.entries(eyes)) {
    group.visible = name === eye;
    group.scale.y = settling;
    group.position.y = EYE_Y * (1 - settling);
  }
  for (const [name, group] of Object.entries(mouths)) group.visible = name === mouth;
  brows.visible = has('angry', 'roar', 'fire');

  // How far the eyes are open: wide, normal, half shut or mid blink.
  const wide = has('surprised', 'excited', 'curious', 'scared', 'listening') ? 1.22 : 1;
  const lids = has('sleepy') ? 0.42 + wave(t, 5) * 0.1 : has('bored') ? 0.45 : 1;
  const blink = t % 4.5 > 4.35 || (t % 11 > 10.6 && t % 11 < 10.72) ? 0.1 : 1;
  for (const open of blinkers) open.scale.set(wide, wide * lids * blink, wide);
  for (const cheek of cheeks) cheek.scale.setScalar(has('shy', 'love') ? 1.45 : 1);

  const chew = has('talking') ? 0.35 + 0.75 * Math.abs(wave(t, 0.5)) : has('eating') ? 0.35 + 0.7 * Math.abs(wave(t, 0.4)) : 1;
  // With music playing the mouth opens as far as the song is loud.
  grinMouth.scale.y = has('grooving') ? 0.15 + 1.25 * (window.petMouth || 0) : chew;
  oMouth.scale.y = chew;
  yawnMouth.scale.setScalar(0.3 + pulse(age, 2.4) * 0.9);

  // ---- body ----
  const breath = wave(t, asleep ? 4.5 : 2.8) * (asleep ? 0.03 : 0.018);
  let sx = 1 + breath;
  let sy = 1 - breath;
  let lift = 0;
  let x = 0;
  let tilt = 0;

  if (has('happy', 'love')) lift = Math.abs(wave(t, 1.2)) * 0.22;
  if (has('ball')) lift = Math.max(0, Math.sin(age * 4.2 + Math.PI / 2)) * 0.14;
  if (has('excited')) lift = Math.abs(wave(t, 0.7)) * 0.22;
  if (has('surprised') && age < 0.5) lift = pulse(age, 0.5) * 0.24;
  if (has('angry')) x = wave(t, 0.15) * 0.05;
  if (has('crying')) x = wave(t, 0.3) * 0.02;
  if (walking) {
    tilt = wave(t, 0.5) * 0.09;
    lift = Math.abs(wave(t, 0.5)) * 0.05;
  }
  if (running) {
    tilt = -direction * 0.2 + wave(t, 0.26) * 0.05;
    lift = Math.abs(wave(t, 0.26)) * 0.1;
  }
  if (has('dancing')) {
    tilt = wave(t, 1) * 0.2;
    x = wave(t, 2) * 0.18;
    lift = Math.abs(wave(t, 1)) * 0.14;
  }
  if (has('jumping')) {
    // Crouch, leap, land.
    const k = (age % 1.1) / 1.1;
    if (k < 0.2) sy = 1 - pulse(k, 0.2) * 0.2;
    else if (k < 0.85) {
      lift = pulse(k - 0.2, 0.65) * 0.23;
      sy = 1 + pulse(k - 0.2, 0.65) * 0.1;
    } else sy = 1 - pulse(k - 0.85, 0.15) * 0.18;
    sx = 2 - sy;
  }
  if (has('stretching')) {
    const k = pulse(age, 2);
    sy = 1 + k * 0.2;
    sx = 1 - k * 0.1;
  }
  if (has('yawning')) sy += pulse(age, 2.4) * 0.08;
  if (has('dizzy')) {
    tilt = wave(t, 0.9) * 0.18;
    x = wave(t + 0.22, 0.9) * 0.1;
  }
  if (has('sleepy')) tilt = wave(t, 5) * 0.07;
  if (has('listening')) {
    tilt = 0.14 + wave(t, 1.6) * 0.02; // head to one side, all ears
    sy += 0.04;
  }
  if (has('proud')) {
    sy += 0.07;
    sx -= 0.02;
  }
  if (has('laughing')) {
    lift = Math.abs(wave(t, 0.4)) * 0.07;
    tilt = wave(t, 1.6) * 0.1;
  }
  if (has('giggle')) {
    lift = Math.abs(wave(t, 0.25)) * 0.03;
    tilt = 0.08 + wave(t, 0.5) * 0.04;
  }
  if (has('angry')) x = wave(t, 0.15) * 0.03;
  if (has('hiccup')) lift = Math.max(0, wave(t, 1.15) - 0.8) * 0.7;
  if (has('hug')) {
    sx += 0.06;
    tilt = wave(t, 2) * 0.1;
  }
  if (has('scared')) {
    x = wave(t, 0.12) * 0.04;
    sy -= 0.08;
    sx += 0.03;
  }
  if (has('confused')) tilt = 0.16 + wave(t, 2.4) * 0.03;
  if (has('bored')) {
    sy -= 0.05;
    tilt = wave(t, 6) * 0.06;
  }
  if (has('celebrating')) lift = Math.abs(wave(t, 0.8)) * 0.22;
  if (asleep) {
    sy -= 0.14;
    sx += 0.08;
    tilt = 0.1;
  }
  if (dragged) {
    sx = 0.93;
    sy = 1.1;
    tilt = wave(t, 1) * 0.1;
  }
  if (has('landing')) {
    const k = pulse(age, 0.35);
    sx = 1 + 0.2 * k;
    sy = 1 - 0.25 * k;
  }

  if (has('fly')) lift = 0.18 + wave(t, 0.9) * 0.05;
  if (has('swim')) {
    tilt = wave(t, 1.2) * 0.22;
    lift = 0.08 + wave(t, 0.6) * 0.04;
  }
  if (has('hop')) {
    lift = Math.abs(wave(t, 1)) * 0.24;
    sy = 1 + (lift - 0.12) * 0.35;
    sx = 2 - sy;
  }
  if (has('sing')) {
    tilt = wave(t, 1.4) * 0.12;
    sy += 0.03 + wave(t, 0.5) * 0.03;
  }
  if (has('roar', 'fire')) {
    x = wave(t, 0.11) * 0.03;
    sx = 1.08;
    sy = 1.07;
  }
  if (has('dig')) {
    sy = 0.85 + wave(t, 0.3) * 0.07;
    sx = 2 - sy;
  }
  if (has('hide')) {
    sy = 0.45 + (age > 2.4 ? (age - 2.4) * 0.5 : 0); // peeks back up at the end
    sx = 1.14;
  }
  if (has('magic')) lift = 0.12 + wave(t, 2) * 0.05;
  if (has('splash')) lift = Math.abs(wave(t, 0.9)) * 0.14;

  if (has('kiss')) tilt = -0.12;
  if (has('sneeze')) {
    // Draws back, then bursts forward.
    const burst = age > 0.8;
    sy = burst ? 0.85 : 1 + Math.min(age, 0.8) * 0.15;
    sx = 2 - sy;
    x = burst ? wave(t, 0.1) * 0.05 * Math.max(0, 1.6 - age) : 0;
  }
  if (has('balloon')) {
    lift = 0.2 + wave(t, 2.4) * 0.05;
    tilt = wave(t, 3) * 0.1;
  }
  if (has('skate')) {
    lift = 0.12;
    tilt = -direction * 0.1 + wave(t, 0.8) * 0.06;
  }
  if (has('read')) sy -= 0.04;
  if (has('guitar')) {
    tilt = wave(t, 0.8) * 0.12;
    lift = Math.abs(wave(t, 0.8)) * 0.06;
  }
  if (has('exercise')) {
    sy = 1 - Math.abs(wave(t, 0.9)) * 0.22;
    sx = 2 - sy;
  }
  if (has('yoga')) {
    sy += 0.08 + wave(t, 3) * 0.03;
    tilt = wave(t, 6) * 0.2;
  }

  // Glide towards the new pose instead of jumping to it.
  for (const [key, goal] of Object.entries({ x, lift, tilt, sx, sy })) pose[key] = ease(pose[key], goal, 16, dt);
  pet.position.set(pose.x, pose.lift, 0);
  pet.rotation.z = pose.tilt;
  const [girth, tall] = BUILDS[creature.dataset.build] || BUILDS.normal;
  body.scale.set(pose.sx * girth, pose.sy * tall, pose.sx * girth);
  // Rolls and flips turn about the middle of the body, and shrink a little to stay in the picture.
  pet.rotation.x = 0;
  pet.scale.setScalar(1);
  if (has('roll', 'flip')) {
    const turned = Math.PI * 2 * THREE.MathUtils.smoothstep(Math.min(1, age / (has('flip') ? 1.3 : 2)), 0, 1);
    const small = 1 - 0.32 * Math.sin(turned / 2);
    const reach = 0.8 * small; // from the feet to the middle
    const rise = 0.8 - reach * Math.cos(turned);
    pet.scale.setScalar(small);
    if (has('roll')) {
      pet.rotation.z = turned;
      pet.position.set(reach * Math.sin(turned), rise, 0);
    } else {
      pet.rotation.x = -turned;
      pet.position.set(0, rise, reach * Math.sin(turned));
    }
  }

  // Turn towards the cursor or the way it is going; spin and look around.
  let look = window.petLook || { x: 0, y: 0 };
  const flight = { x: Math.sin(age * 1.6) * 1.35, y: 1.75 + Math.sin(age * 3.1) * 0.25 };
  if (has('butterfly')) look = { x: flight.x, y: -0.8 };
  // The ball bounces from one side to the other, and Mochi keeps an eye on it.
  const toss = { x: Math.sin(age * 2.1) * 1.35, y: 0.25 + Math.abs(Math.sin(age * 4.2)) * 0.9 };
  if (has('ball')) look = { x: toss.x, y: 0.6 - toss.y };
  show(extras.ball, has('ball'), (s) => {
    s.position.set(toss.x, toss.y, 1.5);
    s.material.rotation = -age * 5;
  });
  face.position.x = ease(face.position.x, has('butterfly') ? flight.x * 0.05 : 0, 8, dt);
  show(extras.butterfly, has('butterfly'), (s) => {
    s.position.set(flight.x, flight.y, 0.9);
    s.scale.set(0.5 * (0.55 + Math.abs(wave(t, 0.3)) * 0.45), 0.5, 1); // flapping
  });
  if (has('spinning') && age < 1.3) {
    pose.turn = THREE.MathUtils.smoothstep(age / 1.3, 0, 1) * Math.PI * 2;
  } else {
    if (pose.turn > Math.PI) pose.turn -= Math.PI * 2;
    const turn = walking || running ? direction * (running ? 0.9 : 0.6)
      : has('curious') ? wave(age, 3) * 0.7
        : has('shy') ? 0.6
          : asleep ? 0 : look.x * 0.35;
    pose.turn = ease(pose.turn, turn, 6, dt);
  }
  pose.nod = ease(pose.nod, asleep ? 0.12 : has('yawning') ? -0.2 : look.y * 0.12, 6, dt);
  body.rotation.set(pose.nod, pose.turn, 0);

  // ---- limbs ----
  feet.forEach((foot, i) => {
    foot.position.x = (i ? 0.46 : -0.46) * girth;
    foot.scale.x = Math.min(1, girth + 0.1);
    const period = running ? 0.26 : 0.5;
    const moving = walking || running || has('dancing');
    const step = moving ? Math.max(0, wave(t + i * period / 2, period)) * (running ? 0.26 : 0.16) : 0;
    const height = 0.15 + step - (dragged ? 0.09 + wave(t + i * 0.3, 0.6) * 0.05 : 0);
    foot.userData.height = ease(foot.userData.height ?? 0.15, height, 25, dt);
    // While stepping, the body bobs and leans but the feet stay on the floor.
    const bob = moving ? pose.lift + foot.position.x * Math.sin(pose.tilt) : 0;
    foot.position.y = foot.userData.height - bob;
  });

  arms.forEach((arm, i) => {
    const side = i ? 1 : -1;
    let out = 0.32 + wave(t, 2.8) * 0.05;
    let swing = 0;
    if (has('balloon', 'photo') && i) out = 2.2;
    if (has('exercise')) out = 1 + Math.abs(wave(t, 0.9)) * 1.6;
    if (has('yoga')) out = 2.6;
    if (has('guitar', 'read', 'snack')) swing = -0.9 + (has('guitar') && i ? wave(t, 0.3) * 0.3 : 0);
    if (has('fly')) out = 1.6 + wave(t, 0.3) * 0.9;
    if (has('swim')) out = 1.2 + wave(t + i * 0.45, 0.9);
    if (has('magic', 'sing')) out = 1.4 + wave(t + i * 0.3, 1) * 0.3;
    if (has('roar', 'fire', 'splash')) out = 1.7 + wave(t + i * 0.2, 0.3) * 0.3;
    if (has('dig')) out = 0.6 + wave(t + i * 0.15, 0.3) * 0.5;
    if (has('happy', 'love', 'surprised', 'jumping', 'celebrating')) out = 1.9 + wave(t + i * 0.3, 0.6) * 0.3;
    if (has('excited')) out = 1.8 + wave(t + i * 0.15, 0.3) * 0.6;
    if (has('dancing')) out = 1.2 + side * wave(t, 1) * 1.1;
    if (has('stretching', 'yawning')) out = 0.3 + pulse(age, 2.2) * 2.3;
    if (dragged || has('dizzy')) out = 1.3 + wave(t + i * 0.25, 0.5) * 0.6;
    if (asleep || has('sad', 'sleepy', 'bored')) out = 0.12;
    if (has('proud')) out = 0.9;
    if (has('confused') && i) out = 2.2;
    if (has('scared', 'laughing')) swing = -1;
    if (walking) swing = wave(t + i * 0.25, 0.5) * 0.7;
    if (running) {
      out = 0.7;
      swing = wave(t + i * 0.13, 0.26) * 1.2;
    }
    if (has('shy', 'crying')) {
      out = -0.1;
      swing = -1.3;
    }
    if (has('eating')) swing = -0.9;
    // A friendly wave with one hand.
    if (has('wink') && i) out = 2.1 + wave(t, 0.4) * 0.4;
    arm.rotation.z = ease(arm.rotation.z, side * out, 11, dt);
    arm.rotation.x = ease(arm.rotation.x, swing, 18, dt);
  });

  const droopy = asleep || has('sad', 'sleepy', 'hungry', 'crying', 'scared', 'bored');
  const bounce = running ? direction * 0.5 : has('excited', 'dancing') ? wave(t, 0.5) * 0.4 : wave(t, 3.4) * 0.13;
  sprout.rotation.z = ease(sprout.rotation.z, droopy ? -0.6 : bounce, 7, dt);

  shadow.scale.set((1.3 - pose.lift * 0.6) * girth, 0.75 - pose.lift * 0.4, 1);
  shadow.position.x = pose.x;
  shadow.visible = !dragged;
  pet.updateMatrixWorld();
  feet.forEach((foot, i) => {
    foot.getWorldPosition(footPlace);
    const raised = Math.max(0, footPlace.y - 0.15); // a lifted foot casts a fainter, smaller shadow
    const patch = footShadows[i];
    patch.visible = !dragged && raised < 0.3;
    patch.position.set(footPlace.x, 0.002, footPlace.z);
    patch.scale.set(0.4 - raised * 0.5, 0.34 - raised * 0.4, 1);
    patch.material.opacity = Math.max(0, 0.45 - raised * 1.5);
  });

  // ---- things floating around ----
  show(extras.zzz, asleep, (s, i) => s.position.set(0.9 + i * 0.22, 1.55 + i * 0.25 + wave(t + i * 0.4, 2.4) * 0.08, 0.5));
  show(extras.bubble, asleep, (s) => {
    s.position.set(0.3, 0.6, 1.5);
    s.scale.setScalar(0.3 + (wave(t, 4.5) + 1) * 0.15);
  });
  show(extras.dots, has('thinking'), (s, i) => s.position.set(0.85 + i * 0.24, 1.7 + i * 0.18 + wave(t + i * 0.15, 1) * 0.07, 0.5));
  const meal = ['onigiri', 'apple', 'cake', 'tea'].indexOf(creature.dataset.food || 'onigiri');
  extras.food.forEach((s, i) => {
    s.visible = has('eating') && i === Math.max(0, meal);
    s.position.set(0, 0.42 + wave(t, 0.4) * 0.04, 1.6);
  });
  // A different dream every few seconds.
  extras.dream.forEach((s, i) => {
    s.visible = asleep && Math.floor(age / 4) % extras.dream.length === i;
    s.position.set(-1.25, 1.55 + wave(t, 3) * 0.08, 0.5);
    s.material.opacity = pulse(age % 4, 4);
  });
  // Nightcap on for sleeping; it takes the party hat's or bow's place.
  nightcap.visible = asleep;
  scarf.visible = creature.dataset.weather === 'snow';
  umbrella.visible = creature.dataset.weather === 'rain' && !asleep && !dragged;
  for (const name of ['hat', 'bow', 'santa', 'crown', 'wizard']) accessories[name].visible = !asleep && creature.dataset.accessory === name;
  show(extras.heart, has('love', 'shy'), (s) => s.position.set(1.05, 1.6 + wave(t, 1.2) * 0.1, 0.5));
  show(extras.sparkle, has('happy', 'excited', 'wink'), (s, i) => {
    s.position.set(i ? 1.25 : -1.25, (i ? 1.3 : 1.65) + wave(t + i * 0.5, 1.6) * 0.1, 0.3);
    s.material.rotation = wave(t + i, 3) * 0.6;
  });
  for (const name of ['listening', 'proud', 'laughing', 'giggle', 'whistle', 'angry', 'hug', 'hiccup', 'scared', 'confused', 'bored']) {
    show(extras[name], has(name), (s) => s.position.set(1.05, 1.65 + wave(t, 1.2) * 0.08, 0.5));
  }
  show(extras.celebrating, has('celebrating'), (s, i) => s.position.set(i ? 1.15 : -1.15, 1.5 + wave(t + i * 0.4, 0.8) * 0.15, 0.4));
  const around = (name, place) => show(extras[name], has(name), place);
  // Where each one sits, and how it moves.
  const held = { read: [0, 0.42], guitar: [-0.15, 0.45], snack: [0.25, 0.6], skate: [0, 0.22], balloon: [1.1, 1.75], rainbow: [0, 1.78], exercise: [1.15, 1.6], photo: [1.2, 0.9], yoga: [0, 0.15] };
  for (const [name, [px, py]] of Object.entries(held)) {
    around(name, (s) => s.position.set(px, py + wave(t, 1.6) * 0.05, name === 'rainbow' ? -0.6 : 1.55));
  }
  around('sneeze', (s) => {
    s.visible = age > 0.8;
    s.position.set(0.5 + (age - 0.8) * 0.8, 0.6, 1.5);
  });
  around('kiss', (s, i) => {
    const k = (t * 0.7 + i / 3) % 1;
    s.position.set(0.2 + k * 1.1, 0.65 + k * 0.9, 1.4);
    s.scale.setScalar(0.2 + k * 0.25);
  });
  around('bubbles', (s, i) => {
    const k = (t * 0.5 + i / 3) % 1;
    s.position.set(0.3 + k * 0.9 + wave(t + i, 1.3) * 0.15, 0.6 + k * 1.3, 1.4);
  });
  around('fly', (s, i) => s.position.set((i ? 1 : -1) * (1.1 + wave(t, 2) * 0.15), 0.25 + i * 0.3, 0.4));
  around('swim', (s, i) => s.position.set((i ? 1 : -1) * 0.75 + wave(t, 1.2) * 0.2, 0.35, 1.5));
  around('splash', (s, i) => {
    const k = (t * 1.6 + i / 3) % 1;
    s.position.set((i - 1) * (0.5 + k * 0.8), 0.3 + pulse(k, 1) * 1.2, 1.2);
  });
  around('sing', (s, i) => {
    const k = (t * 0.6 + i * 0.5) % 1;
    if (i) s.position.set((i === 1 ? -1 : 1) * (0.9 + k * 0.3), 1 + k * 0.9, 1.3);
    else s.position.set(-0.08, 0.53 + wave(t, 1.4) * 0.03, 1.75); // the microphone, held just under the mouth
  });
  around('roar', (s) => {
    s.position.set(1.15, 1.5, 0.5);
    s.scale.setScalar(0.45 + Math.abs(wave(t, 0.4)) * 0.2);
  });
  around('dig', (s, i) => {
    const k = (t * 2 + i / 3) % 1;
    s.position.set((i - 1) * (0.7 + k * 0.6), 0.1 + pulse(k, 1) * 0.6, 1.3);
  });
  around('hide', (s, i) => s.position.set(i ? 0.6 : -0.6, 0.3 + wave(t + i, 3) * 0.04, 1.6));
  around('magic', (s, i) => {
    const angle = t * 3 + (i * Math.PI * 2) / 3;
    s.position.set(Math.cos(angle) * 1.2, 1 + Math.sin(angle * 0.7) * 0.6, Math.sin(angle));
  });
  around('fire', (s, i) => {
    const k = (t * 1.8 + i / 3) % 1;
    s.position.set(0.2 + k * 1.3, 0.55 + k * 0.25, 1.4);
    s.scale.setScalar(0.25 + k * 0.4);
  });
  show(extras.notes, has('dancing'), (s, i) => {
    const k = (t * 0.6 + i * 0.5) % 1;
    s.position.set((i ? 1 : -1) * (1.1 + k * 0.2), 1 + k * 0.9, 0.5);
  });
  show(extras.tears, has('crying'), (s, i) => {
    const k = (t * 1.4 + i * 0.5) % 1;
    s.position.set((i ? 1 : -1) * (0.45 + k * 0.35), 0.95 - k * 0.6, 1.35);
  });
  show(extras.stars, has('dizzy'), (s, i) => {
    const angle = t * 4 + (i * Math.PI * 2) / 3;
    s.position.set(Math.cos(angle) * 0.85, 1.85 + Math.sin(angle) * 0.14, Math.sin(angle) * 0.6);
  });
  show(extras.dust, running, (s, i) => {
    const k = (t * 2.2 + i / 3) % 1;
    s.position.set(-direction * (1 + k * 0.6), 0.18 + k * 0.25, 0.4);
    s.scale.setScalar(0.4 * (1 - k));
  });
}
// ---- drawing and hit testing ----

// Thirty frames a second is enough standing still; sixty only while moving across the screen.
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < (['walking', 'running', 'dragged', 'fly', 'roll', 'flip'].some((name) => creature.classList.contains(name)) ? 15 : 32) || !creature.classList.contains('three')) return;
  last = now;
  animate(now);
  renderer.render(scene, camera);
}

const raycaster = new THREE.Raycaster();
// The raycaster also finds hidden parts, so those are skipped when testing.
const solid = [skin, ...feet, ...arms, ...Object.values(kinds).flat()];
const shown = (object) => !object || (object.visible && shown(object.parent));

// Is the pointer on Mochi, not just inside the empty canvas?
window.pet3dHit = (clientX, clientY) => {
  const box = canvas.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2(
    ((clientX - box.left) / box.width) * 2 - 1,
    1 - ((clientY - box.top) / box.height) * 2,
  ), camera);
  return raycaster.intersectObjects(solid, true).some((hit) => shown(hit.object));
};

window.pet3dReady = true;
requestAnimationFrame(frame);
