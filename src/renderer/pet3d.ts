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
function toon(color, extra?: THREE.MeshStandardMaterialParameters) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...extra });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
      outgoingLight += diffuseColor.rgb * rim * 0.3;
      #include <opaque_fragment>`);
  };
  return material;
}
const flat = (color, extra?: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ color, ...extra });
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
  if (kind === 'panda') { parent.add(group); (kinds[kind] ||= []).push(group); }
  return group;
}

// Most animals have a head on a body of their own. The shared round shape is then the head,
// drawn smaller and higher, and `trunk` below it holds the body, legs and tail.
const ROUND = ['sprout', 'octopus', 'crab', 'butterfly', 'bee'];
const SWIM = ['dolphin', 'whale', 'shark', 'seal'];
const BIRD = ['penguin', 'chick', 'duck', 'owl'];
const planOf = (kind) => (ROUND.includes(kind) ? 'round' : SWIM.includes(kind) ? 'swim' : BIRD.includes(kind) ? 'bird' : 'sit');
const HEAD = 0.76;
const trunk = new THREE.Group();
pet.add(trunk);
const chest = mesh(skinGeometry, skin.material, trunk, 0, 0.13, 0); // the same colours and pattern as the head
chest.scale.set(0.68, 0.57, 0.66);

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
// Dragon: little horns, wings and a pointed tail.
for (const side of [-1, 1]) {
  const horn = part('dragon');
  horn.position.set(side * 0.48, 1.38, 0.1);
  horn.rotation.z = -side * 0.5;
  outlined(mesh(new THREE.ConeGeometry(0.14, 0.42, 16), cream, horn, 0, 0.17, 0), 0.025);

  const wing = part('dragon', trunk);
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
for (const [id] of PETS.filter(([id]) => id === 'panda')) {
  animalDetails(id,
    (hex, x, y, w, h, tilt = 0, z = 0) => {
      if (id === 'raccoon' && z <= -.3) return; // the flat tail's rings
      add(id, ball(1, w, h, Math.min(w, h, .2)), paint(hex), [x,y,z],
        { turn: [0,0,tilt], edge: Math.min(.024, w*.25), parent: z <= -.3 && planOf(id) !== 'round' ? trunk : body });
    },
    (hex, x, y, w, h, tilt) => patch(id, paint(hex), x, y, w, h, .022, tilt),
    (hex, x, y, w, h, tilt, z = 0) =>
      add(id, new THREE.ConeGeometry(w, h, 16), paint(hex), [x,y,z], { turn: [0,0,tilt] }),
    (hex, points, z, smooth) => {
      const [first, ...rest] = points.map(([x, y]) => new THREE.Vector2(x, y));
      const shape = smooth ? new THREE.Shape().moveTo(first.x, first.y).splineThru(rest) : new THREE.Shape([first, ...rest]);
      const depth = { depth: 0.08, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.03, bevelSegments: 4 };
      if (id === 'dolphin' && z < -.3) return; // its tail is built with the body below
      const low = z <= -.3 && planOf(id) !== 'round';
      if (id === 'raccoon' || id === 'squirrel') return; // round tails are built with the body below
      const made = add(id, new THREE.ExtrudeGeometry(shape, depth), paint(hex), [0, 0, z], { parent: low ? trunk : body });
      if (id === 'turtle') made.visible = false; // the 3D shell is built below
    }
  );
}

patch('dolphin', paper, 0, 0.66, 0.38, 0.22, -0.01); // pale chin round the mouth
beak('penguin', 0.69);
patch('duck', orange, 0, 0.8, 0.2, 0.095, 0.035);
// Faces and muzzles that only the 3D pet has room for.
patch('cow', rose, 0, 0.64, 0.36, 0.2, -0.01);
patch('horse', paint('#f0d3b0'), 0, 0.64, 0.34, 0.21, -0.01);
patch('zebra', paint('#5c5870'), 0, 0.62, 0.3, 0.19, -0.01);
patch('hamster', paper, 0, 0.64, 0.36, 0.22, -0.01);
patch('squirrel', paper, 0, 0.64, 0.33, 0.2, -0.01);
patch('monkey', paint('#f2c9a4'), 0, 0.66, 0.44, 0.26, -0.01);
patch('hedgehog', ink, 0, 0.81, 0.085, 0.06, 0.02);
for (const s of [-1, 1]) {
  patch('monkey', paint('#f2c9a4'), s * 0.36, 0.95, 0.27, 0.27, -0.04);
  patch('hamster', paper, s * 0.62, 0.66, 0.22, 0.19, -0.02); // full cheeks
  patch('raccoon', paint('#77728a'), s * 0.42, 0.9, 0.29, 0.22, -0.038, s * 0.35);
}
beak('chick', 0.69);
beak('owl', 0.69);
[[-0.14, 1.6, 0.5], [0, 1.68, 0], [0.14, 1.6, -0.5]].forEach(([x, y, lean]) => add('chick', ball(0.07, 0.7, 2.2, 0.7), limb, [x, y, 0.1], { turn: [0, 0, lean], edge: 0.018 }));

patch('pig', rose, 0, 0.72, 0.17, 0.11, 0.05);
for (const s of [-1, 1]) patch('pig', ink, s * 0.065, 0.72, 0.03, 0.045, 0.1);
patch('koala', dark, 0, 0.73, 0.12, 0.16, 0.03);
patch('mouse', rose, 0, 0.7, 0.07, 0.05, 0.02);
patch('deer', ink, 0, 0.7, 0.085, 0.06, 0.02);
for (const [x, y] of [[-0.3, 1.32], [0.05, 1.42], [0.36, 1.28]]) patch('deer', paper, x, y, 0.07, 0.06, 0.01);
add('unicorn', new THREE.ConeGeometry(0.11, 0.62, 16), toon(0xffd25a), [0, 1.78, 0.2], { turn: [0.15, 0, 0] });
['#ff8fb1', '#ffc857', '#6fd3a8', '#6fb4ff'].forEach((colour, i) => add('unicorn', ball(0.2 - i * 0.015), toon(colour),
  [-0.2 - i * 0.24, 1.55 - i * i * 0.07 - i * 0.07, 0.1]));

for (const [x, y, z, r] of [[0, 1.57, 0, 0.3], [-0.38, 1.45, 0.1, 0.25], [0.38, 1.45, 0.1, 0.25], [-0.2, 1.45, 0.42, 0.21], [0.2, 1.45, 0.42, 0.21], [-0.68, 1.27, 0, 0.2], [0.68, 1.27, 0, 0.2]]) {
  add('sheep', ball(r), paper, [x, y, z], { edge: 0.02 });
}

stripe('bee', dark, 0.34, 0.075);
stripe('bee', dark, 1.27, 0.06);
add('bee', new THREE.ConeGeometry(0.11, 0.3, 14), ink, [1.2, 0.34, -0.3], { turn: [0, 0, -Math.PI / 2], edge: 0 });

// ---- bodies ----

// A limb or tail: balls strung along a curve, thinning from one end to the other.
function chain(parent, points, from, to, material) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i <= 18; i++) {
    const r = from + (to - from) * (i / 18);
    mesh(new THREE.SphereGeometry(r, 16, 12), material, parent).position.copy(curve.getPoint(i / 18));
  }
}
const tuft = (kind, material, at, r, sy = 1.3) => outlined(mesh(new THREE.SphereGeometry(r, 20, 14).scale(1, sy, 1), material, part(kind, trunk), ...at), 0.02);
const tail = (kind, points, from, to, material: THREE.Material = limb) => chain(part(kind, trunk), points, from, to, material);
const UP = [[0.45, 0.3, -0.35], [1.05, 0.3, -0.35], [1.25, 0.72, -0.3], [1.08, 1.05, -0.25]];
const DOWN = [[0.45, 0.6, -0.4], [0.95, 0.62, -0.35], [1.12, 0.4, -0.3], [1.15, 0.2, -0.2]];
const brown = toon(0x5a3a2a);
const snow = toon(0xfff6e8);
tail('cat', UP, 0.13, 0.085);
tail('tiger', UP, 0.14, 0.09);
for (const at of [[1.1, 0.42, -0.34], [1.25, 0.74, -0.3]]) tuft('tiger', ink, at as [number, number, number], 0.13, 0.45);
tail('puppy', [[0.45, 0.45, -0.35], [0.95, 0.6, -0.3], [1.12, 0.92, -0.25]], 0.14, 0.08);
tail('monkey', [[0.45, 0.3, -0.35], [1.15, 0.25, -0.3], [1.4, 0.7, -0.25], [1.1, 0.95, -0.2], [0.98, 0.72, -0.2]], 0.085, 0.07);
tail('lion', DOWN, 0.085, 0.06); tuft('lion', toon(0xd56832), [1.16, 0.2, -0.2], 0.15);
tail('cow', DOWN, 0.075, 0.05); tuft('cow', brown, [1.16, 0.2, -0.2], 0.14);
tail('giraffe', DOWN, 0.07, 0.045); tuft('giraffe', brown, [1.16, 0.2, -0.2], 0.13);
tail('elephant', DOWN, 0.08, 0.04);
tail('horse', DOWN, 0.12, 0.2, brown);
tail('zebra', DOWN, 0.09, 0.06); tuft('zebra', ink, [1.16, 0.22, -0.2], 0.15, 1.6);
tail('unicorn', DOWN, 0.13, 0.2, toon(0xff8fb1));
tail('mouse', [[0.45, 0.2, -0.35], [1.1, 0.14, -0.2], [1.42, 0.4, -0.2], [1.25, 0.68, -0.2]], 0.055, 0.03, rose);
tail('pig', [[0.55, 0.5, -0.4], [0.9, 0.52, -0.3], [0.92, 0.74, -0.3], [0.74, 0.7, -0.3], [0.86, 0.55, -0.2]], 0.055, 0.035);
tail('dragon', UP, 0.17, 0.05);
outlined(mesh(new THREE.ConeGeometry(0.17, 0.3, 4).scale(1, 1, 0.45), limb, part('dragon', trunk), 1.06, 1.14, -0.25), 0.025);
tail('fox', [[0.45, 0.28, -0.35], [0.95, 0.3, -0.35], [1.22, 0.62, -0.3]], 0.15, 0.3); tuft('fox', snow, [1.28, 0.86, -0.28], 0.23);
tail('axolotl', [[0.45, 0.3, -0.35], [1.0, 0.28, -0.3], [1.45, 0.45, -0.25]], 0.2, 0.04);
for (const kind of ['bunny', 'sheep', 'deer']) tuft(kind, snow, [0.98, 0.56, -0.3], 0.23, 1);
for (const kind of ['bear', 'panda', 'hamster', 'koala', 'hedgehog']) tuft(kind, kind === 'panda' ? dark : limb, [0.8, 0.34, -0.35], 0.16, 1);
for (const [id] of PETS.filter(([id]) => id === 'panda')) {
  if (planOf(id) !== 'sit') continue;
  for (const side of [-1, 1]) { // folded back legs
    const haunch = mesh(new THREE.SphereGeometry(0.33, 24, 16).scale(0.85, 1.05, 1.2), id === 'panda' ? dark : limb, part(id, trunk), side * 0.68, 0.36, -0.05);
    outlined(haunch, 0.025);
  }
}
tail('raccoon', [[0.45, 0.3, -0.35], [1.0, 0.3, -0.3], [1.3, 0.68, -0.25], [1.3, 1.02, -0.2]], 0.2, 0.15);
for (const at of [[1.1, 0.4, -0.29], [1.3, 0.72, -0.24]]) tuft('raccoon', dark, at as [number, number, number], 0.21, 0.42);
tail('squirrel', [[0.45, 0.25, -0.4], [1.1, 0.35, -0.45], [1.25, 1.0, -0.45], [0.92, 1.42, -0.4]], 0.18, 0.32);
const carapace = part('turtle', trunk); // a domed shell behind, its rim showing all round
outlined(mesh(new THREE.SphereGeometry(1, 40, 24).scale(1.04, 0.72, 0.42), paint('#4f8a57'), carapace, 0, 0.66, -0.36), 0.03);
mesh(new THREE.TorusGeometry(1, 0.06, 10, 48).scale(1.02, 0.71, 1), paint('#c9b267'), carapace, 0, 0.66, -0.3);
chain(part('giraffe', trunk), [[0, 0.75, -0.05], [0, 1.0, -0.02], [0, 1.25, 0]], 0.36, 0.28, limb);
chain(part('elephant', face), [[0, 0.52, front(0, 0.52, 0.06)], [0.02, 0.3, 1.2], [0.14, 0.1, 1.24], [0.36, 0.14, 1.2]], 0.13, 0.075, paint('#97acd5'));
// Swimmers: the body narrows into a tail that lifts to one side, with a fin at the end.
const FINS = {
  dolphin: [[0, -0.06], [-0.34, 0.3], [-0.06, 0.24], [0.08, 0.14], [0.2, 0.3], [0.46, 0.42], [0.2, -0.04]],
  whale: [[0, -0.06], [-0.44, 0.34], [-0.1, 0.34], [0.06, 0.18], [0.24, 0.38], [0.56, 0.44], [0.22, -0.04]],
  shark: [[0, -0.08], [-0.02, 0.5], [0.34, 0.66], [0.2, 0.26], [0.42, -0.1], [0.14, -0.04]],
  seal: [[0, -0.08], [-0.16, 0.26], [0.04, 0.2], [0.12, 0.3], [0.34, 0.24], [0.16, -0.04]],
};
for (const [id, points] of Object.entries(FINS)) {
  const group = part(id, trunk);
  chain(group, [[0.2, 0.42, -0.3], [0.85, 0.24, -0.25], [1.22, 0.4, -0.2], [1.28, 0.7, -0.2]], 0.38, 0.1, limb);
  const [first, ...rest] = points.map(([x, y]) => new THREE.Vector2(x, y));
  const fin = new THREE.ExtrudeGeometry(new THREE.Shape([first, ...rest]), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3 });
  outlined(mesh(fin, limb, group, 1.24, 0.72, -0.22), 0.015);
}
// Muzzles and beaks that make a face read as its animal.
for (const kind of ['cat', 'puppy', 'fox', 'tiger', 'lion', 'bear', 'mouse', 'seal']) patch(kind, snow, 0, 0.62, 0.34, 0.2, -0.012);
add('dolphin', ball(1, 0.24, 0.1, 0.3), paint('#cfe6f7'), [0, 0.5, front(0, 0.5, 0.08)], { edge: 0.015 });

// Finishing touches: legs and paws of their own colour, toes, a fluffy chest and collars.
const leg = toon(0xffffff);
for (const arm of arms) (arm.children[0] as THREE.Mesh).material = leg;
const paw = toon(0xffffff);
for (const foot of feet) foot.material = paw;
const toes = feet.map((foot) => [-0.085, 0.085].map((x) => tube([[x, 0.11, 0.25], [x, 0.05, 0.3], [x, -0.03, 0.31]], 0.011, ink, foot))).flat();
const bibPaint = toon(0xffffff);
const bib = mesh(new THREE.SphereGeometry(0.42, 32, 20).scale(0.92, 1.05, 0.3), bibPaint, trunk, 0, 0.6, 0.64);
bib.rotation.x = -0.2;
const HOOVED = ['horse', 'zebra', 'cow', 'giraffe', 'deer', 'sheep'];
const collars = [['cat', 0xe0444f], ['puppy', 0x3f8fd6]].map(([kind, colour]) => {
  const collar = part(kind as string);
  mesh(new THREE.TorusGeometry(radiusAt(0.33) + 0.012, 0.06, 12, 56).rotateX(Math.PI / 2), toon(colour as number), collar, 0, 0.33, 0);
  outlined(mesh(new THREE.SphereGeometry(0.105, 20, 14), toon(0xffcc33, { metalness: 0.4, roughness: 0.3 }), collar, 0, 0.22, front(0, 0.33, 0.1)), 0.014);
  return collar;
});
function finish(kind: string, worn: string, colors: Record<string, string>) {
  const sits = planOf(kind) === 'sit';
  const bird = planOf(kind) === 'bird';
  if (sits) leg.color.set(kind === 'panda' ? 0x4a4e69 : colors.skin).lerp(new THREE.Color(0xffffff), kind === 'panda' ? 0 : 0.12);
  else leg.color.copy(limb.color);
  if (bird) paw.color.set(0xffa52e);
  else if (kind === 'panda') paw.color.set(0x3b3f57);
  else if (HOOVED.includes(kind)) paw.color.set(0x5a4636);
  else if (planOf(kind) === 'round') paw.color.copy(limb.color);
  else paw.color.set(colors.belly);
  for (const line of toes) line.visible = sits && !HOOVED.includes(kind);
  for (const foot of feet) for (const layer of foot.children) if (coats.includes(layer)) layer.visible = false; // paws are smooth
  bibPaint.color.set(colors.belly);
  bib.visible = sits || bird;
  for (const collar of collars) if (worn === 'ninja' || worn === 'bowtie') collar.visible = false;
}

// ---- downloaded models ----

// These pets use a model from models/ instead of the shapes above (see models/README.md).
// It keeps its own animation and takes the theme's colours; it has no face, but wears accessories.
type Downloaded = { anchors: Record<string, THREE.Group>; holder: THREE.Group; mixer: THREE.AnimationMixer; clips: Record<string, THREE.AnimationAction>; playing?: THREE.AnimationAction; paints: Paint[]; eyes: THREE.Object3D[]; hands: THREE.Object3D[]; mouth?: THREE.Object3D; jaw?:THREE.Object3D; jawClosed?:THREE.Quaternion; jawOpen?:THREE.Quaternion; jawLevel?:number; sleepStage: string; sleepSide: boolean; fadeUntil: number; manualRevision?:string; yaw: number; climbProp?: THREE.Group; dustOffDone?: boolean; head?: THREE.Object3D; headRoot?: THREE.Object3D; headLift?: number; headBase?:THREE.Quaternion; jawBase?:THREE.Quaternion; gaitFeet?: THREE.Object3D[]; gaitAnchor?: { foot:number; direction:number; x:number; state:string }; gaitOffset?: number; gaitRate?:number; gaitFloor?:number; gaitTravel?:{x:number;state:string;direction:number} };
// A model's material and how it came, so that a style can be put on and taken off again.
type Paint = { material: THREE.MeshStandardMaterial; part: string; color: THREE.Color; roughness: number; metalness: number };
const downloaded: Record<string, Downloaded> = {};
const FACING = -0.4; // the way every model is turned
async function loadModel(kind: string) {
  const loaderPath: string = './vendor/loaders/GLTFLoader.js';
  const dataPath: string = `./models/${kind}.js`;
  const [{ GLTFLoader }, { default: data, turn }] = await Promise.all([import(loaderPath), import(dataPath)]);
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer, '');
  const model: THREE.Group = gltf.scene;
  // Turned three-quarters to the viewer and sized to the picture.
  const turned = new THREE.Group();
  turned.add(model);
  turned.rotation.y = FACING + THREE.MathUtils.degToRad(turn);
  const mixer = new THREE.AnimationMixer(model);
  // The animations for what the pet is doing, found by their names; one with a single clip uses it for all.
  const clip = (...patterns: RegExp[]) => patterns.map((p) => gltf.animations.find((a) => p.test(a.name))).find(Boolean);
  // Names often carry a prefix, such as "AnimalArmature|Idle".
  const still = clip(/(^|\|)idle$/i, /(?<!sit\d?)_idle$/i) || gltf.animations[0];
  const jumps = clip(/(^|\|)jump$/i, /jump_toidle$/i);
  const clips: Record<string, THREE.AnimationAction> = {};
  for (const [state, found] of Object.entries({
    idle: still, walk: clip(/walk_inplace$/i, /walk$/i) || jumps || still, run: clip(/run_inplace$/i, /run$/i, /gallop$/i) || jumps || still,
    jump: jumps || still, sleep: clip(/sit\d?_idle$/i, /head_?low$/i, /sleep/i) || still,
    sad: clip(/(^|\|)sad$/i), happy: clip(/(^|\|)happy$/i), angry: clip(/(^|\|)angry$/i),
    curious: clip(/(^|\|)curious$/i), surprised: clip(/(^|\|)surprised$/i),
    ...Object.fromEntries(['Sprint','Climb','WaterPlay','Sit','Eat','Talk','Laugh','Cry','TurnLeft','TurnRight','Love','Shy','Yawn','Stretch','Wave','Think','Spin','LieDown','WakeUp','SideSleep','SideLieDown','SideWakeUp','Dance','Sing','Nod','ShakeHead','LookAround','PlayFeet','ScratchBelly','Dizzy'].map(name => [name.toLowerCase(), clip(new RegExp('^'+name+'$', 'i'))])),
  })) if (found) clips[state] = mixer.clipAction(found);
  if (kind === 'panda' && clips.wakeup) {
    const wake = clips.wakeup.getClip();
    const fps = 20;
    const upright = THREE.AnimationUtils.subclip(wake, 'StandFromSeat', Math.round(wake.duration * .62 * fps), Math.ceil(wake.duration * fps) + 1, fps);
    clips.stand = mixer.clipAction(upright);
    clips.stand.setLoop(THREE.LoopOnce, 1);
    clips.stand.clampWhenFinished = true;
  }
  if (kind === 'panda' && clips.idle && clips.love && clips.wave) {
    // A short, stationary dust-off made from the authored arm and body poses.
    const idleClip = clips.idle.getClip(), loveClip = clips.love.getClip(), waveClip = clips.wave.getClip();
    const moments = [0,.28,.60,.82,1.05,1.25,1.5,1.74,2.0,2.28,2.55,2.85,3.2];
    const pulses = [0,.8,.2,.9,.1,.8,.2,.85,.1,.65,.15,.5,0];
    const tracks = idleClip.tracks.map(track => {
      const isArm = /(?:upperarm|lowerarm|hand_|spine_|head_)/.test(track.name) && track.name.endsWith('.quaternion');
      const src = loveClip.tracks.find(t=>t.name===track.name);
      const wave = waveClip.tracks.find(t=>t.name===track.name);
      const sample = (tr: THREE.KeyframeTrack, t: number) => Array.from(tr.createInterpolant().evaluate(t));
      if (!isArm || !src || !wave) return track.clone();
      const values: number[] = [];
      moments.forEach((t,i)=>{
        const base = new THREE.Quaternion().fromArray(sample(track, Math.min(t,idleClip.duration)));
        const to = new THREE.Quaternion().fromArray(sample(i<7 ? src : wave, i<7 ? .5 : .35));
        base.slerp(to,pulses[i]); values.push(...base.toArray());
      });
      return new THREE.QuaternionKeyframeTrack(track.name,moments,values);
    });
    clips.dustoff = mixer.clipAction(new THREE.AnimationClip('DustOff',3.2,tracks));
    clips.dustoff.setLoop(THREE.LoopOnce,1); clips.dustoff.clampWhenFinished = true;
  }
  // Keep the seated lower body and use the existing sad/cry upper-body animation.
  if (kind==='panda' && clips.sit) for(const mood of ['sad','cry']) {
    if(!clips[mood])continue;
    const seat=clips.sit.getClip(),upper=clips[mood].getClip(),duration=upper.duration;
    const tracks=seat.tracks.map(track=>{
      const match=upper.tracks.find(t=>t.name===track.name);
      if(match && /spine|neck|head|jaw|upperarm|lowerarm|hand_|eye|lip/.test(track.name))return match.clone();
      const result=track.clone();result.times=result.times.map(t=>t*duration/seat.duration);return result;
    });
    clips['seated'+mood]=mixer.clipAction(new THREE.AnimationClip('Seated'+mood,duration,tracks));
  }
  if(clips.waterplay){clips.waterplay.setLoop(THREE.LoopOnce,1);clips.waterplay.clampWhenFinished=true;}
  const stableClimb=kind==='panda'?clip(/^ClimbStable$/i):undefined;
  if(stableClimb)clips.climb=mixer.clipAction(stableClimb);
  if(clips.climb){clips.climb.setLoop(THREE.LoopOnce,1);clips.climb.clampWhenFinished=true;}
  clips.idle?.play();
  mixer.update(0);
  turned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(turned, true);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const fit = Math.min(3 / size.x, 2 / size.y);
  turned.scale.setScalar(fit);
  const floor = planOf(kind) === 'swim' ? 0.3 : 0.03; // swimmers float
  turned.position.set(-centre.x * fit, floor - box.min.y * fit, -centre.z * fit);
  const holder = new THREE.Group();
  if(kind==='panda'){
    const pond=new THREE.Group();pond.name='Panda pond';pond.position.set(0,0,.85);pond.visible=false;
    mesh(new THREE.CylinderGeometry(.64,.68,.11,48),toon(0x377c91),pond,0,.052,0);
    const water=mesh(new THREE.CircleGeometry(.63,48),new THREE.MeshStandardMaterial({color:0x5ac4e4,transparent:true,opacity:.89,roughness:.28,metalness:.08}),pond,0,.112,0);water.rotation.x=-Math.PI/2;
    for(let i=0;i<4;i++){const wave=mesh(new THREE.TorusGeometry(1,.010,5,40),new THREE.MeshBasicMaterial({color:0xc6f6ff,transparent:true,opacity:.5}),pond);wave.name='pondRipple'+i;wave.rotation.x=Math.PI/2;}
    for(let i=0;i<16;i++){const drop=mesh(new THREE.SphereGeometry(.023,8,6),toon(0x8cdef5),pond);drop.name='pondDrop'+i;}
    turned.add(pond);
    const stump=new THREE.Group(); stump.name='Climb stump'; stump.position.set(0,.07,.49); stump.visible=false;
    mesh(new THREE.CylinderGeometry(.30,.32,.14,12),toon(0x755036),stump);
    mesh(new THREE.CylinderGeometry(.295,.295,.008,24),toon(0xc79a64),stump,0,.074,0);
    for(let k=1;k<=3;k++){const ring=mesh(new THREE.TorusGeometry(k*.085,.005,5,32),toon(0x96683b),stump,0,.079,0);ring.rotation.x=Math.PI/2;}
    turned.add(stump);
  }
  holder.add(turned);
  holder.visible = false;
  const paints: Downloaded['paints'] = [];
  const smoothing: string = './vendor/utils/BufferGeometryUtils.js';
  const { mergeVertices } = await import(smoothing);
  model.traverse((object) => {
    const part = object as THREE.Mesh;
    if (!part.isMesh) return;
    part.frustumCulled = false; // its bones move it outside its resting bounds
    const materials = [part.material].flat() as THREE.MeshStandardMaterial[];
    const plain = materials.every((material) => !material.map);
    // Untextured low-poly models get smooth shading instead of flat facets.
    if (plain && part.geometry.getAttribute('position').count < 20000) {
      part.geometry.deleteAttribute('normal');
      part.geometry = mergeVertices(part.geometry);
      part.geometry.computeVertexNormals();
    }
    for (const material of materials) {
      material.flatShading = false;
      if (plain) Object.assign(material, { metalness: 0, roughness: 0.7 });
      if (material.map) material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      paints.push({ material, part: material.name, color: material.color.clone(), roughness: material.roughness, metalness: material.metalness });
    }
  });
  if(kind==='panda'){const nose=model.getObjectByName('C_nose_main_050');if(nose){for(const sign of [-1,1]){const mark=mesh(new THREE.SphereGeometry(1,12,8),toon(0x100805),nose,sign*.024,-.046,-.0006);mark.scale.set(.011,.006,.002);mark.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(sign*.30,-.95,.022).normalize());}}}
  // Standing eating uses the authored chewing, hand and head tracks with the
  // idle standing lower body. The original seated Eat clip is kept intact.
  if(kind==='panda'&&clips.sit&&clips.sleep){
    const seat=clips.sit.getClip(),sleepClip=clips.sleep.getClip();
    const tracks=seat.tracks.map(track=>{
      const sleepy=/eye_lid|eye_0|C_jaw/i.test(track.name);
      const match=sleepClip.tracks.find(t=>t.name===track.name);
      return (sleepy&&match?match:track).clone();
    });
    clips.seatedsleep=mixer.clipAction(new THREE.AnimationClip('SeatedSleep',seat.duration,tracks));
  }
  if(kind==='panda'&&clips.eat&&clips.idle){
    const eat=clips.eat.getClip(),idle=clips.idle.getClip();
    const tracks=eat.tracks.map(track=>{
      const upper=/spine|neck|head|jaw|lip|eye|upperarm|lowerarm|hand_/i.test(track.name);
      return (upper?track:idle.tracks.find(t=>t.name===track.name)||track).clone();
    });
    clips.eatstanding=mixer.clipAction(new THREE.AnimationClip('EatStanding',eat.duration,tracks));
  }
  const jaw=model.getObjectByName('C_jaw_034');
  const jawTrack=clips.talk?.getClip().tracks.find(t=>t.name.includes('C_jaw_034')&&t.name.endsWith('.quaternion'));
  const jawIdle=clips.idle?.getClip().tracks.find(t=>t.name.includes('C_jaw_034')&&t.name.endsWith('.quaternion'));
  const jawClosed=jawIdle?new THREE.Quaternion().fromArray(jawIdle.values,0):jaw?.quaternion.clone();
  let jawOpen=jawClosed?.clone();
  if(jawTrack&&jawClosed&&jawOpen)for(let i=0;i<jawTrack.values.length;i+=4){
    const candidate=new THREE.Quaternion().fromArray(jawTrack.values,i);
    if(jawClosed.angleTo(candidate)>jawClosed.angleTo(jawOpen))jawOpen.copy(candidate);
  }
  const anchors = fitAnchors(holder); // before it joins the pet, so that its own space is the world's
  pet.add(holder);
  downloaded[kind] = { anchors, holder, mixer, clips, playing: clips.idle, paints,
    eyes: [model.getObjectByName('L_eye_041'), model.getObjectByName('R_eye_040')].filter(Boolean),
    hands: [model.getObjectByName('hand_l_070'), model.getObjectByName('hand_r_0138')].filter(Boolean), mouth:model.getObjectByName('C_lip_upper_mid_026'),jaw,jawClosed,jawOpen,jawLevel:0,
    sleepStage: 'awake', sleepSide: false, fadeUntil: 0, yaw: 0, head: model.getObjectByName('head_00'), headRoot: turned, headLift: 0, gaitFeet:[model.getObjectByName('Toe_L_0206'),model.getObjectByName('Toe_R_0221')].filter(Boolean),gaitOffset:0,gaitRate:1 };
  for (const a of [clips.liedown, clips.wakeup, clips.sideliedown, clips.sidewakeup, clips.spin, clips.playfeet, clips.scratchbelly, clips.dizzy].filter(Boolean)) {
    a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
  }
  for(const action of [clips.eat,clips.eatstanding].filter(Boolean)){
    action.setLoop(THREE.LoopRepeat,(window as any).FEED_CYCLES||2);
    action.clampWhenFinished=true;
  }
  mixer.addEventListener('finished', (e) => {
    const entry = downloaded[kind];
    if (entry.playing !== e.action) return;
    if (e.action === clips.liedown || e.action === clips.sideliedown) entry.sleepStage = 'asleep';
    if (e.action === clips.wakeup || e.action === clips.sidewakeup) entry.sleepStage = 'awake';
    if (e.action === clips.dustoff) entry.dustOffDone = true;
  });
  solid.push(holder);
  styleKey = ''; // dress it
}
// The build lists which pets have a model. Each is loaded when its pet is first worn.
const available = new Set<string>();
const loading = new Set<string>();
const list: string = './models/index.js';
import(list).then(({ default: kinds }) => {
  for (const kind of kinds) available.add(kind);
  styleKey = '';
  if (!available.has('panda') && creature.dataset.kind==='panda') creature.dataset.load='failed';
}).catch(error => { console.warn('Po model list', error); creature.dataset.load='failed'; });
setTimeout(() => { if (creature.dataset.load==='pending') creature.dataset.load='failed'; }, 20000);
function fetchModel(kind: string) {
  if (!available.has(kind) || loading.has(kind) || creature.dataset.models === 'false') return;
  loading.add(kind);
  loadModel(kind).catch((error) => {
    console.error(`model ${kind}:`, error);
    if (creature.dataset.kind===kind) creature.dataset.load='failed';
  });
}

// Without a style a model keeps its own colours. A ready-made style recolours it, eyes, hooves and horns aside.
function paintModel(paints: Paint[], colors: Record<string, string>) {
  const style = window.findStyle(creature.dataset.style || '');
  const surface = style?.surface || (creature.dataset.surface !== 'auto' ? creature.dataset.surface : '');
  for (const { material, part, color, roughness, metalness } of paints) {
    material.color.copy(color);
    const keep = /eye|hoo?f|horn|nose|pupil|black/i.test(part);
    // Parts named as body or belly, as on the fish, take the theme's colours even without a style.
    if (/^(top|body|skin)$/i.test(part)) material.color.set(colors.skin);
    if (/^(bottom|belly)$/i.test(part)) material.color.set(colors.belly);
    if (style && !keep) {
      // A texture is tinted, so that its detail still shows.
      if (material.map) material.color.set(0xffffff).lerp(new THREE.Color(style.color), 0.7);
      else if (/light|bottom|belly|muzzle|white$/i.test(part) && part !== 'White') material.color.set(style.second);
      else if (/dark|hair/i.test(part)) material.color.set(style.color).multiplyScalar(0.45);
      else material.color.set(style.color);
    }
    const finish = !keep && SURFACES[surface];
    const [rough, metal, opacity, glow] = finish || [roughness, metalness, 1, 0];
    Object.assign(material, { roughness: rough, metalness: metal, opacity });
    if (material.transparent !== opacity < 1) {
      material.transparent = opacity < 1;
      material.needsUpdate = true;
    }
    // A little light of its own lifts the plain models out of the shade.
    material.emissive.copy(material.color).multiplyScalar(material.map ? 0 : Math.max(glow, 0.1));
  }
}

// Shows the model in place of the built pet, or the built pet if there is none.
function wearModel(kind: string, colors: Record<string, string>) {
  fetchModel(kind);
  for (const [name, { holder }] of Object.entries(downloaded)) holder.visible = name === kind;
  if (downloaded[kind]) paintModel(downloaded[kind].paints, colors);
  const used = Boolean(downloaded[kind]) && creature.dataset.models !== 'false'; // Settings can switch models off
  if (downloaded[kind]) downloaded[kind].holder.visible = used;
  body.visible = !used;
  if (used) trunk.visible = false;
  for (const foot of feet) foot.visible &&= !used;
  if (!used) return;
  for (const arm of arms) arm.visible = false;
}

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

const shades = accessory('shades', face);
const tint = toon(0x1c1d2b, { roughness: 0.15, metalness: 0.4 });
for (const side of [-1, 1]) {
  const lens = mesh(new THREE.SphereGeometry(0.22, 24, 16).scale(1.15, 0.9, 0.3), tint, shades, side * EYE_X, EYE_Y, front(side * EYE_X, EYE_Y, 0.14));
  lens.rotation.y = side * 0.28;
}
tube([[-0.14, EYE_Y + 0.05, front(0, EYE_Y, 0.16)], [0, EYE_Y + 0.1, front(0, EYE_Y, 0.18)], [0.14, EYE_Y + 0.05, front(0, EYE_Y, 0.16)]], 0.028, tint, shades);

const cap = accessory('cap', body);
cap.position.set(0, 1.34, 0.08);
cap.rotation.x = -0.12;
const denim = toon(0x3f6fd8);
outlined(mesh(new THREE.SphereGeometry(0.62, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), denim, cap), 0.028);
mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 32).scale(1.25, 1, 1), denim, cap, 0, 0.03, 0.56);
mesh(new THREE.SphereGeometry(0.07, 12, 8), denim, cap, 0, 0.47, 0);

const flower = accessory('flower', body);
flower.position.set(0.6, 1.4, front(0.6, 1.4, 0.14));
flower.rotation.set(-0.45, 0.4, 0);
const petal = toon(0xff8fc0);
for (let i = 0; i < 5; i++) {
  const angle = (i / 5) * Math.PI * 2;
  outlined(mesh(new THREE.SphereGeometry(0.13, 16, 12).scale(1, 1, 0.45), petal, flower, Math.cos(angle) * 0.15, Math.sin(angle) * 0.15, 0), 0.016);
}
mesh(new THREE.SphereGeometry(0.09, 16, 12), toon(0xffd25a), flower, 0, 0, 0.06);

const halo = accessory('halo', body);
mesh(new THREE.TorusGeometry(0.45, 0.055, 12, 48).rotateX(Math.PI / 2), toon(0xffe26b, { emissive: 0xc79a1a }), halo, 0, 1.86, 0.1).rotation.x = 0.28;

const bowtie = accessory('bowtie', body);
bowtie.position.set(0, 0.36, front(0, 0.36, 0.1));
const red3 = toon(0xe0444f);
for (const side of [-1, 1]) {
  const wing = mesh(new THREE.ConeGeometry(0.15, 0.3, 18).scale(1, 1, 0.45), red3, bowtie, side * 0.17, 0, 0);
  wing.rotation.z = (side * Math.PI) / 2;
}
mesh(new THREE.SphereGeometry(0.075, 14, 10), red3, bowtie, 0, 0, 0.03);

// The ninja outfit: headband with trailing knot, a scarf below the mouth and something on the back.
const ninja = accessory('ninja', body);
const ninjaCloth = toon(0x252a41);
const steel = toon(0xdfe5f0, { roughness: 0.3, metalness: 0.5 });
// In three parts, so that on a model each can go where it belongs.
const [ninjaHead, ninjaNeck, ninjaBack] = [0, 1, 2].map(() => {
  const group = new THREE.Group();
  ninja.add(group);
  return group;
});
const wood = toon(0x9a6a3a);
// A wrap of cloth that follows the body between two heights, rounded at its edges.
function wrap(parent: THREE.Group, from: number, to: number, lift: number) {
  const side = Array.from({ length: 9 }, (_, i) => {
    const y = from + ((to - from) * i) / 8;
    return new THREE.Vector2(radiusAt(y) + lift + Math.sin((Math.PI * i) / 8) * 0.025, y);
  });
  side.unshift(new THREE.Vector2(radiusAt(from), from));
  side.push(new THREE.Vector2(radiusAt(to), to));
  mesh(new THREE.LatheGeometry(side, 64), ninjaCloth, parent);
}
wrap(ninjaHead, 1.09, 1.27, 0.055);
wrap(ninjaNeck, 0.25, 0.49, 0.06);
const plate = mesh(new THREE.CapsuleGeometry(0.085, 0.3, 6, 16).rotateZ(Math.PI / 2).scale(1, 1, 0.45), steel, ninjaHead, 0, 1.18, front(0, 1.18, 0.13));
plate.rotation.x = -0.45;
mesh(new THREE.OctahedronGeometry(0.055), ninjaCloth, plate, 0, 0, 0.045);
// Flat strips of cloth: the two ends of the knot, and the end of the scarf.
function strip(x, y, z, length, tilt, parent = ninjaHead) {
  const end = mesh(new THREE.CapsuleGeometry(0.075, length, 6, 12).scale(1, 1, 0.35).translate(0, -length / 2, 0), ninjaCloth, parent, x, y, z);
  end.rotation.z = tilt;
  return outlined(end, 0.015);
}
mesh(new THREE.SphereGeometry(0.12, 16, 12), ninjaCloth, ninjaHead, 0.9, 1.17, 0.05);
strip(0.93, 1.18, 0.05, 0.5, 1.95);
strip(0.93, 1.15, 0.12, 0.42, 1.25);
strip(-0.55, 0.4, front(0.55, 0.3, 0.12), 0.24, -0.3, ninjaNeck);

const gears = {};
function gear(name, x, y, z, tilt = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.z = tilt;
  group.visible = false;
  group.scale.setScalar(1.12);
  ninjaBack.add(group);
  gears[name] = group;
  return group;
}
// A sword pointing up: the handle shows over the head, the sheath below.
function sword(parent, tilt) {
  const blade = new THREE.Group();
  blade.rotation.z = tilt;
  parent.add(blade);
  outlined(mesh(new THREE.CylinderGeometry(0.075, 0.06, 1.5, 12), ninjaCloth, blade, 0, -0.35, 0), 0.015);
  mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 20), gold, blade, 0, 0.42, 0);
  outlined(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.52, 12), ink, blade, 0, 0.7, 0), 0.012);
  for (const y of [0.56, 0.7, 0.84]) mesh(new THREE.TorusGeometry(0.063, 0.018, 8, 16).rotateX(Math.PI / 2), steel, blade, 0, y, 0);
  mesh(new THREE.SphereGeometry(0.075, 12, 8), gold, blade, 0, 0.98, 0);
}
sword(gear('katana', 0.3, 1.1, -0.72), -0.7);
const twins = gear('twin', 0, 1.1, -0.72);
for (const side of [-1, 1]) {
  const holder = new THREE.Group();
  holder.position.x = side * 0.3;
  twins.add(holder);
  sword(holder, -side * 0.7);
}
const stick = gear('staff', 0, 1.05, -0.75, -0.85);
outlined(mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.9, 12), wood, stick), 0.015);
for (const y of [-1.4, 1.4]) mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.2, 12), gold, stick, 0, y, 0);

const kunai = gear('kunai', -0.62, 1.22, -0.55, 0.5);
for (const i of [-1, 0, 1]) {
  const knife = new THREE.Group();
  knife.rotation.z = i * 0.42;
  kunai.add(knife);
  mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 20), steel, knife, 0, 0.3, i * 0.02);
  mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10), ninjaCloth, knife, 0, 0.45, i * 0.02);
  outlined(mesh(new THREE.ConeGeometry(0.1, 0.36, 4), steel, knife, 0, 0.72, i * 0.02), 0.012);
}

const points = new THREE.Shape();
for (let i = 0; i < 8; i++) {
  const [angle, r] = [(i / 8) * Math.PI * 2 + Math.PI / 2, i % 2 ? 0.14 : 0.48];
  points[i ? 'lineTo' : 'moveTo'](Math.cos(angle) * r, Math.sin(angle) * r);
}
points.holes.push(new THREE.Path().absarc(0, 0, 0.065, 0, Math.PI * 2, true));
const star = gear('shuriken', 0.93, 1.5, -0.4, -0.3);
outlined(mesh(new THREE.ExtrudeGeometry(points, { depth: 0.06, bevelEnabled: false }), steel, star), 0.015);

const fan = gear('fan', -0.55, 1.2, -0.6, 0.55);
outlined(mesh(new THREE.CircleGeometry(0.82, 32, Math.PI * 0.15, Math.PI * 0.7), toon(0xfff3e2, { side: THREE.DoubleSide }), fan), 0.012);
mesh(new THREE.RingGeometry(0.62, 0.72, 32, 1, Math.PI * 0.15, Math.PI * 0.7), ninjaCloth, fan, 0, 0, 0.01);
for (let i = 0; i <= 6; i++) {
  const angle = Math.PI * (0.15 + (0.7 * i) / 6);
  tube([[0, 0, 0.02], [Math.cos(angle) * 0.84, Math.sin(angle) * 0.84, 0.02]], 0.018, wood, fan);
}

// ---- accessories on a model ----

// Accessories are made to fit the built-in head. For a model each of these places gets an anchor,
// scaled and turned so that the same coordinates land on the model's head, neck or back.
const PLACES: Record<string, THREE.Group[]> = {
  head: [bow, hat, phones, santa, crown, wizard, cap, flower, halo, ninjaHead],
  face: [glasses, shades],
  neck: [bowtie, ninjaNeck],
  back: [ninjaBack],
};
const homes = new Map(Object.values(PLACES).flat().map((group) => [group, group.parent]));

// Finds the head, neck and back of a model, from its bones or else from its shape.
function fitAnchors(holder: THREE.Group): Record<string, THREE.Group> {
  holder.updateMatrixWorld(true);
  const bones: THREE.Object3D[] = [];
  const points: { at: THREE.Vector3; bone?: THREE.Object3D }[] = [];
  holder.traverse((object) => {
    const part = object as THREE.SkinnedMesh;
    if ((object as THREE.Bone).isBone) bones.push(object);
    if (!part.isMesh) return;
    part.skeleton?.update();
    const count = part.geometry.getAttribute('position').count;
    const joints = part.geometry.getAttribute('skinIndex');
    const weights = part.geometry.getAttribute('skinWeight');
    for (let i = 0; i < count; i += Math.max(1, Math.floor(count / 6000))) {
      const at = part.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(part.matrixWorld);
      let strongest = 0;
      if (joints) for (let k = 1; k < 4; k++) if (weights.getComponent(i, k) > weights.getComponent(i, strongest)) strongest = k;
      points.push({ at, bone: part.skeleton?.bones[joints.getComponent(i, strongest)] });
    }
  });
  const named = (pattern: RegExp) => bones.find((bone) => pattern.test(bone.name) && !/^fx/i.test(bone.name));
  const headBone = named(/head/i) || named(/^face/i);
  const neckBone = named(/neck/i);
  const backBone = named(/^torso$|spine_?0?[34]|ribcage|spine2|^back$/i);

  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), FACING);
  const unturn = turn.clone().invert();
  const boxOf = (list: THREE.Vector3[]) => new THREE.Box3().setFromPoints(list.map((p) => p.clone().applyQuaternion(unturn)));
  const inHead = (bone?: THREE.Object3D) => {
    for (let b = bone; b; b = b.parent) {
      if (/ear|horn|antler/i.test(b.name)) return false; // they would make the head look bigger than it is
      if (b === headBone) return true;
    }
    return false;
  };
  const whole = boxOf(points.map((p) => p.at));
  const size = whole.getSize(new THREE.Vector3());
  let skull = headBone ? points.filter((p) => inHead(p.bone)).map((p) => p.at) : [];
  if (skull.length < 8) { // no bones: the front upper part of the model
    skull = points.map((p) => p.at).filter((p) => {
      const q = p.clone().applyQuaternion(unturn);
      return q.z > whole.max.z - size.z * 0.28 && q.y > whole.min.y + size.y * 0.55;
    });
  }
  // The head's size without the few points that stick far out: horns, tufts, a mane.
  const local = (skull.length ? skull : points.map((p) => p.at)).map((p) => p.clone().applyQuaternion(unturn));
  const span = (axis: 'x' | 'y' | 'z', trim: number) => {
    const values = local.map((p) => p[axis]).sort((a, b) => a - b);
    const last = values.length - 1;
    return [values[Math.round(last * trim)], values[Math.round(last * (1 - trim))]];
  };
  const [[left, right], [chin, crest], [rear, nose]] = [span('x', 0.08), span('y', 0.05), span('z', 0.03)];
  const width = THREE.MathUtils.clamp(right - left, 0.4, 1.7);
  const centre = new THREE.Vector3((left + right) / 2, (chin + crest) / 2, (rear + nose) / 2).applyQuaternion(turn);

  // Puts the built-in point `from` onto the model's point `to`.
  const anchor = (to: THREE.Vector3, from: THREE.Vector3, scale: number, rotation: THREE.Quaternion, bone?: THREE.Object3D, long = scale) => {
    const group = new THREE.Group();
    group.scale.set(scale, scale, long); // `long`: front to back, for a head longer than it is wide
    group.quaternion.copy(rotation);
    group.position.copy(from).multiply(group.scale).negate().applyQuaternion(rotation).add(to);
    holder.add(group);
    group.updateMatrixWorld(true);
    bone?.attach(group); // follows the animation from here on
    return group;
  };
  const top = new THREE.Vector3(centre.x, crest, centre.z);
  const fitted = Math.max(width / 1.65, 0.3);
  const length = THREE.MathUtils.clamp((nose - rear) / 1.85, fitted, fitted * 1.6);
  const neckAt = neckBone
    ? neckBone.getWorldPosition(new THREE.Vector3())
    : new THREE.Vector3(centre.x, chin, centre.z).sub(new THREE.Vector3(0, 0, width * 0.3).applyQuaternion(turn));
  // The eyes are high on the face and off to its sides, well behind the tip of a muzzle.
  const level = chin + (crest - chin) * 0.66;
  const cheeks = local.filter((p) => Math.abs(p.y - level) < (crest - chin) * 0.12 && Math.abs(p.x - (left + right) / 2) > width * 0.2).map((p) => p.z);
  const eyes = new THREE.Vector3((left + right) / 2, level, cheeks.length ? Math.max(...cheeks) : nose).applyQuaternion(turn);
  const along = centre.clone().sub(neckAt).normalize(); // a collar sits square to the neck
  const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along).multiply(turn);
  // A collar as wide as the neck is where it sits.
  const collar = neckAt.clone().lerp(centre, 0.3);
  const around = points
    .map((p) => p.at.clone().sub(collar))
    .filter((v) => Math.abs(v.dot(along)) < width * 0.12)
    .map((v) => v.addScaledVector(along, -v.dot(along)).length())
    .filter((r) => r < width * 0.8)
    .sort((a, b) => a - b);
  const girth = THREE.MathUtils.clamp(around[Math.floor(around.length * 0.8)] ?? width * 0.4, width * 0.3, width * 0.55);
  const spine = backBone ? backBone.getWorldPosition(new THREE.Vector3()) : whole.getCenter(new THREE.Vector3()).applyQuaternion(turn);
  const near = points.filter((p) => Math.hypot(p.at.x - spine.x, p.at.z - spine.z) < 0.3);
  const back = new THREE.Vector3(spine.x, near.length ? Math.max(...near.map((p) => p.at.y)) : spine.y, spine.z);
  return {
    head: anchor(top, new THREE.Vector3(0, 1.46, 0), fitted, turn, headBone, length),
    face: anchor(eyes, new THREE.Vector3(0, EYE_Y, front(EYE_X, EYE_Y, 0.08)), fitted, turn, headBone),
    neck: anchor(collar, new THREE.Vector3(0, 0.37, 0), Math.max(girth / 1.12, 0.24), tilt, neckBone || headBone),
    back: anchor(back, new THREE.Vector3(0, 0.95, -0.72), THREE.MathUtils.clamp(width * 0.75, 0.45, 0.9), turn, backBone),
  };
}

// Moves the accessories onto the model in use, or back to the built-in pet.
function placeAccessories(kind: string, worn: string) {
  const model = downloaded[kind]?.holder.visible ? downloaded[kind] : null;
  for (const [place, groups] of Object.entries(PLACES)) {
    for (const group of groups) (model ? model.anchors[place] : homes.get(group)).add(group);
  }
  for (const part of [ninjaHead, ninjaNeck, ninjaBack]) part.visible = worn === 'ninja';
  if (model && planOf(kind) === 'swim') ninjaNeck.visible = false; // a fish has no neck for a scarf
}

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
  for (const material of [skin.material, limb, leg]) {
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
  const { theme = 'mint', accessory: worn = 'none', kind = 'panda', color = '', style: chosen = '' } = creature.dataset;
  const { second = '', pattern = 'none', surface = 'auto' } = creature.dataset;
  const key = [theme, worn, kind, color, chosen, second, pattern, surface, creature.dataset.models].join();
  if (key === styleKey) return;
  styleKey = key;
  for (const [name, parts] of Object.entries(kinds)) for (const group of parts) group.visible = name === kind;
  const plan = planOf(kind);
  trunk.visible = plan !== 'round';
  for (const foot of feet) foot.visible = plan !== 'swim';
  const colors = THEMES[theme] || THEMES.mint;
  const style = window.findStyle(chosen);
  paintSkin(colors.skin, colors.belly, style?.second || second, style?.pattern || (pattern === 'none' ? '' : pattern));
  setSurface(style?.surface || (surface !== 'auto' ? surface : kind === 'dolphin' ? 'glossy' : undefined), colors.skin); // dolphins are not furry
  limb.color.set(kind === 'panda' ? 0x4a4e69 : colors.limb);
  leafMaterial.color.set(colors.leaf);
  veinMaterial.color.set(colors.vein);
  iris.color.set(colors.iris);
  for (const [name, group] of Object.entries(accessories) as [string, THREE.Object3D][]) group.visible = name === worn;
  finish(kind, worn, colors);
  for (const arm of arms) arm.visible = true;
  wearModel(kind, colors);
  placeAccessories(kind, worn);
  ninjaCloth.color.set(style?.cloth || 0x252a41);
  for (const [name, group] of Object.entries(gears) as [string, THREE.Object3D][]) group.visible = name === (style?.gear || 'katana');
}

// ---- fur ----

// Fur is drawn as thin layers above the surface; each layer keeps only the tips of the hairs
// that are still that long. The layers share the surface's geometry and colour.
const FUR = { layers: 14, length: 0.038, density: 54 };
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
const coats: THREE.Object3D[] = []; // the fur, so that a style can take it off
scene.traverse((object) => {
  if (object.isMesh && (object.material === skin.material || object.material === limb || object.material === leg)) bare.push(object);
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
const bamboo = new THREE.Group();
scene.add(bamboo);
bamboo.visible = false;
const stalk = toon(0x73a842), joint = toon(0x365e25), bambooLeaf = toon(0x528f3b);
const bambooTip:THREE.Object3D[]=[];
for (let k=-1;k<4;k++) {
  const segment=mesh(new THREE.CylinderGeometry(.045,.052,.18,10), stalk,bamboo,0,k*.18-.17,0);
  const ring=mesh(new THREE.TorusGeometry(.048,.011,6,12), joint,bamboo,0,k*.18-.08,0);ring.rotation.x=Math.PI/2;
  if(k===3)bambooTip.push(segment,ring);
}
const biteVerts:number[]=[],biteFaces:number[]=[];
for(let row=0;row<2;row++)for(let i=0;i<12;i++){const a=i*Math.PI/6;biteVerts.push(.046*Math.cos(a),row?.38+.018*Math.sin(i*2.41):.28,.046*Math.sin(a));}
for(let i=0;i<12;i++){const j=(i+1)%12;biteFaces.push(i,j,j+12,i,j+12,i+12);if(i>0&&i<11)biteFaces.push(12,i+12,i+13);}
const bittenGeo=new THREE.BufferGeometry();bittenGeo.setAttribute('position',new THREE.Float32BufferAttribute(biteVerts,3));bittenGeo.setIndex(biteFaces);bittenGeo.computeVertexNormals();
const bittenEnd=mesh(bittenGeo,stalk,bamboo);bittenEnd.visible=false;
const bambooCrumb=mesh(new THREE.SphereGeometry(1,8,5),stalk,scene);bambooCrumb.scale.set(.022,.013,.012);bambooCrumb.visible=false;
const branch=mesh(new THREE.CylinderGeometry(.005,.008,.15,8),joint,bamboo,.105,.144,0);branch.rotation.z=-.95;const bud=mesh(new THREE.SphereGeometry(1,10,6),joint,bamboo,.046,.10,0);bud.scale.set(.017,.015,.012);
const leafMat=new THREE.MeshStandardMaterial({color:0x3a6c28,roughness:1,side:THREE.DoubleSide});
for(let k=0;k<3;k++){
  const x=.12+.025*k,y=.159+.018*k,dx=[.075,.043,.07][k],dy=[-.018,.065,.033][k],w=.009;
  const len=Math.hypot(dx,dy),nx=-dy/len*w,ny=dx/len*w;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([x,y,0,x+dx*.46+nx,y+dy*.46+ny,.003,x+dx,y+dy,0,x+dx*.46-nx,y+dy*.46-ny,-.003,x+dx*.45,y+dy*.45,.007],3));g.setIndex([0,1,4,1,2,4,2,3,4,3,0,4]);g.computeVertexNormals();mesh(g,leafMat,bamboo);
}
const shoot = new THREE.Group();
scene.add(shoot); shoot.visible=false;
mesh(new THREE.ConeGeometry(.11,.38,12), toon(0xc6b570), shoot,0,0,0);
for(let k=0;k<3;k++) mesh(new THREE.TorusGeometry(.06+.013*k,.006,5,12),joint,shoot,0,.09-k*.07,0).rotation.x=Math.PI/2;
const pandaTears = Array.from({length:4},()=> {
  const drop = mesh(new THREE.SphereGeometry(.045,10,8),new THREE.MeshStandardMaterial({color:0x8fdbff,roughness:.12,metalness:.05,transparent:true,opacity:.8,depthWrite:false}),scene);
  drop.visible=false; drop.scale.set(.72,1.4,.75); return drop;
});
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
  const panda = creature.dataset.kind === 'panda' && Boolean(downloaded.panda?.holder.visible);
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

  const chew = has('talking') ? .05+.95*(window.poSpeechMouth||0) : has('eating') ? 0.35 + 0.7 * Math.abs(wave(t, 0.4)) : 1;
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
  pet.position.set(pose.x, panda ? 0 : pose.lift, 0);
  pet.rotation.z = panda ? 0 : pose.tilt;
  const [girth, tall] = BUILDS[creature.dataset.build] || BUILDS.normal;
  const plan = planOf(creature.dataset.kind);
  const real = plan !== 'round';
  const head = real ? HEAD : 1;
  body.position.y = real ? 0.13 + (creature.dataset.kind === 'giraffe' ? 0.82 : 0.58) * pose.sy * tall : 0.16;
  body.scale.set(pose.sx * girth * head, pose.sy * tall * head, pose.sx * girth * head);
  trunk.scale.set(pose.sx * girth, pose.sy * tall, pose.sx * girth);
  trunk.rotation.y = pose.turn * 0.5;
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
  if (!panda && has('spinning') && !has('talking') && age < 1.3) {
    pose.turn = THREE.MathUtils.smoothstep(age / 1.3, 0, 1) * Math.PI * 2;
  } else {
    if (pose.turn > Math.PI) pose.turn -= Math.PI * 2;
    const turn = has('talking','attentive') && !asleep && !dragged ? (panda?-FACING:0) : panda && (walking || running || has('standing')) && direction ? direction * 1.12 - FACING : walking || running ? direction * (running ? 0.9 : 0.6)
      : has('curious') ? wave(age, 3) * 0.7
        : has('shy') ? 0.6
          : asleep ? 0 : look.x * 0.35;
    pose.turn = ease(pose.turn, turn, 6, dt);
  }
  pose.nod = ease(pose.nod, asleep ? 0.12 : has('talking','attentive')?0:has('yawning') ? -0.2 : look.y * 0.12, 6, dt);
  body.rotation.set(pose.nod, pose.turn, 0);
  const model = downloaded[creature.dataset.kind];
  if (model?.holder.visible) {
    // Use the actual skeletal clips, rather than adding generic cartoon bounces and squashes.
    const emotion = has('dizzy')&&panda ? 'dizzy' : has('crying') ? 'cry' : has('laughing', 'giggle') ? 'laugh'
      : has('eating', 'snack') ? 'eat' : has('yawning','exhausted','tired') ? 'yawn' : has('stretching') ? 'stretch'
      : has('shy') ? 'shy' : has('love','hug','kiss') ? 'love' : has('wave') ? 'wave'
      : has('thinking','worried') ? 'think' : has('sing') && panda ? 'sing' : has('talking','sing') ? 'talk'
      : has('sad','hungry','bored') ? 'sad' : has('angry','roar') ? 'angry'
      : has('surprised','scared') ? 'surprised' : has('curious','confused','listening') ? 'curious'
      : has('nodding') && panda ? 'nod' : has('shakinghead') && panda ? 'shakehead' : has('lookingaround') && panda ? 'lookaround'
      : has('dancing') && panda ? 'dance' : has('happy','excited','celebrating','dancing') ? 'happy' : 'idle';
    const seatedSleep=panda&&asleep&&creature.dataset.sleepPose==='seated'&&Boolean(model.clips.seatedsleep);
    if(seatedSleep){model.sleepSide=false;model.sleepStage='seated';}
    else {
      if (panda && asleep && ['awake','seated','waking'].includes(model.sleepStage)) { model.sleepSide = false; model.sleepStage = 'lying'; }
      if (panda && !asleep && (model.sleepStage === 'asleep' || model.sleepStage === 'lying')) model.sleepStage = 'waking';
      if(panda&&!asleep&&model.sleepStage==='seated')model.sleepStage='awake';
    }
    const yawDelta = THREE.MathUtils.euclideanModulo(pose.turn-model.yaw+Math.PI,2*Math.PI)-Math.PI;
    let state = asleep ? 'sleep' : running ? (panda && has('sprinting') ? 'sprint' : 'run') : walking ? 'walk' : has('jumping','hop') ? 'jump' : emotion;
    if(panda){
      if (!has('dustoff')) model.dustOffDone = false;
      const pond=model.holder.getObjectByName('Panda pond');if(pond){pond.visible=has('waterplay')&&!asleep;const wt=model.clips.waterplay?.time||0; for(let i=0;i<4;i++){const wave=pond.getObjectByName('pondRipple'+i) as THREE.Mesh;const f=(wt*.8+i*.25)%1;wave.visible=wt>2.2;wave.position.set(0,.118,-.11);wave.scale.setScalar(.10+.50*f);(wave.material as THREE.MeshBasicMaterial).opacity=.65*(1-f);}for(let i=0;i<16;i++){const drop=pond.getObjectByName('pondDrop'+i);const impact=wt>=4.35&&wt<5.05,active=wt>=4.8&&wt<9.1;const f=impact?Math.max(0,Math.min(1,(wt-4.35)/.70)):(wt*1.05+i*.125)%1;drop.visible=impact||active;const a=i*Math.PI*2/16,rad=impact?.16+.40*f:.17+.35*f;drop.position.set(Math.cos(a)*rad,.118+(impact?.36:.44)*4*f*(1-f),-.15+Math.sin(a)*rad);}}
      if(has('waterplay')&&!asleep)state='waterplay';
      const stump=model.holder.getObjectByName('Climb stump'); if(stump){stump.visible=has('climbing') && !asleep;const cap=stump.getObjectByName('Stump snow');if(cap)cap.visible=creature.dataset.weather==='snow';}
      if(has('climbing') && !asleep) state='climb';
      if(model.sleepStage==='seated')state='seatedsleep';
      else if(model.sleepStage === 'lying') state=model.sleepSide?'sideliedown':'liedown';
      else if(model.sleepStage === 'waking') state=model.sleepSide?'sidewakeup':'wakeup';
      else if(model.sleepStage === 'asleep') state=model.sleepSide?'sidesleep':'sleep';
      else if(has('standing')) {
        const rising = model.playing === model.clips.stand && model.clips.stand.time < model.clips.stand.getClip().duration - .03;
        const seated = model.playing === model.clips.sit || model.playing === model.clips.eat;
        state = model.clips.stand && (seated || rising) ? 'stand' : has('dustoff') && model.clips.dustoff && !model.dustOffDone ? 'dustoff' : 'idle';
      }
      else if(has('music-sad')) state=age%16>12?'seatedcry':'seatedsad';
      else if(has('music-calm','tired','content') && !walking && !running) state='sit';
      else if(has('sleepy') && !has('talking','attentive') && !walking && !running) state='sit';
      else if(has('music-energy')) state='dance';
      else if(has('spinning')) state='spin';
      else if((has('sitting') && !walking && !running) || (state==='idle' && !has('standing','roam-rest') && age>14)) state='sit';
      else if(state==='idle' && Math.abs(yawDelta)>.15) state=yawDelta>0?'turnleft':'turnright';
    }
    // A user-selected action must win over generic talking/idle poses.
    if(panda && !asleep && !dragged && !walking && !running){
      const explicit=creature.dataset.manualAction;
      const chosen:Record<string,string>={sitting:'sit',playfeet:'playfeet',scratchbelly:'scratchbelly',dizzy:'dizzy',standing:state==='stand'?'stand':'idle',stretching:'stretch',thinking:'think',crying:'cry',exhausted:'yawn',hug:'love',fly:'jump',wave:'wave',climbing:'climb',waterplay:'waterplay',dancing:'dance',jumping:'jump',spinning:'spin',nodding:'nod',shakinghead:'shakehead',lookingaround:'lookaround',happy:'happy',sad:'sad',laughing:'laugh',angry:'angry',shy:'shy',surprised:'surprised',curious:'curious',love:'love',celebrating:'happy',bored:'sit',yawning:'yawn',feed:creature.dataset.eatPose==='sit'?'eat':'eatstanding',play:'happy',water:'love'};
      if(explicit && chosen[explicit] && model.clips[chosen[explicit]])state=chosen[explicit];
    }
    if(panda&&state==='eat'&&creature.dataset.eatPose==='stand'&&model.clips.eatstanding)state='eatstanding';
    creature.dataset.currentPose=state;
    // AnimationMixer's property cache may skip writing an unchanged track.
    // Restore raw authored pose before evaluating it, otherwise our last
    // additive head tilt can be applied again every static/held frame.
    if(panda){if(model.head&&model.headBase)model.head.quaternion.copy(model.headBase);if(model.jaw&&model.jawBase)model.jaw.quaternion.copy(model.jawBase);}
    const next = model.clips[state] || (emotion === 'happy' ? model.clips.jump : model.clips.idle);
    const revision=creature.dataset.manualAction?creature.dataset.manualRevision:undefined;
    const manualDuration=Number(creature.dataset.manualDuration||0)/1000;
    const eating=state==='eat'||state==='eatstanding';
    const actionRate=next&&eating&&creature.dataset.manualAction==='feed'
      ? next.getClip().duration/(((window as any).FEED_CYCLE_MS||6300)/1000)
      :next&&manualDuration>0&&!['walk','run','sprint','idle','sit','stand','talk','sleep'].includes(state)?THREE.MathUtils.clamp(next.getClip().duration/manualDuration,.55,1):panda&&state==='talk'?.52:1;
    const restart=Boolean(revision&&revision!==model.manualRevision);
    model.manualRevision=revision;
    if(next && restart && next===model.playing && !['walk','run','sprint'].includes(state)){
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(actionRate).play();
    }
    if (next && next !== model.playing) {
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(actionRate).play();
      const blend = panda ? (state.endsWith('liedown')||state.endsWith('wakeup')||state==='stand'?.12:.38) : .25;
      model.playing?.crossFadeTo(next, blend, false);
      model.playing = next;
      model.fadeUntil = t+blend;
    }
    const single = model.clips.walk === model.clips.idle;
    // The measured displacement of each authored stance, in screen points per second
    // at normal build and 1x clip rate. Advance the gait by real desktop travel.
    const gait = panda && ['walk','run','sprint'].includes(state);
    const desktopMotion = (window as any).poMotion;
    const contactSpeed = state==='walk'?21.62:state==='run'?41.26:61.82;
    const travelSpeed = desktopMotion ? Math.abs(desktopMotion.speed)/(desktopMotion.scale||1) : state==='walk'?25:state==='run'?69:95;
    const targetRate=gait ? THREE.MathUtils.clamp(travelSpeed/(contactSpeed*Math.max(.55,girth)),.12,1.8) : 1;
    model.gaitRate=ease(model.gaitRate??targetRate,targetRate,18,dt);
    if (gait && desktopMotion && model.playing) {
      // Drive clip phase by actual travelled distance, not alternating estimates
      // and corrective lateral jumps. Cross-fade still advances in real time.
      const x=desktopMotion.x/(desktopMotion.scale||1);
      const last=model.gaitTravel;
      const delta=last && last.state===state && last.direction===direction ? Math.min(12,Math.abs(x-last.x)) : 0;
      model.gaitTravel={x,state,direction};
      model.playing.setEffectiveTimeScale(0);
      model.mixer.update(dt);
      model.playing.time=THREE.MathUtils.euclideanModulo(model.playing.time+delta/(contactSpeed*Math.max(.55,girth)),model.playing.getClip().duration);
      model.mixer.update(0);
    }else{
      model.gaitTravel=undefined;
      if(model.playing && model.playing.getEffectiveTimeScale()===0)model.playing.setEffectiveTimeScale(1);
      model.mixer.update(dt * (single && (walking || running || has('swim','dancing')) ? 2.4 : single && asleep ? .25 : gait ? model.gaitRate : 1));
    }
    if(panda){
      if(model.head)(model.headBase??=new THREE.Quaternion()).copy(model.head.quaternion);
      if(model.jaw)(model.jawBase??=new THREE.Quaternion()).copy(model.jaw.quaternion);
      // Replace the Talk clip's repetitive jaw motion with timed PCM energy.
      // The authored closed/open jaw quaternions keep the motion anatomically safe.
      if(model.jaw&&model.jawClosed&&model.jawOpen&&has('talking')&&!has('eating')&&!asleep){
        const target=THREE.MathUtils.clamp(window.poSpeechMouth||0,0,1);
        model.jawLevel=ease(model.jawLevel||0,target,target>(model.jawLevel||0)?14:10,dt);
        model.jaw.quaternion.copy(model.jawClosed).slerp(model.jawOpen,model.jawLevel*.9);
      }else model.jawLevel=0;
      // The stump must remain fixed on the ground while Po is stepping on it.
      if(state!=='climb'&&state!=='dizzy')model.yaw += yawDelta * (1 - Math.exp(-dt*(has('attentive')?8:4.4)));
      model.holder.rotation.set(0, model.yaw, 0);
      model.holder.scale.set(girth,tall,girth);
      // Apply a single bounded lift to the restored pose. Explicit head gestures
      // retain their authored axes and do not inherit the attention tilt.
      if (model.head && model.head.parent && model.headRoot) {
        const tiredRest=has('sleepy','tired')&&!has('talking','attentive');
        const targetLift = state==='seatedsleep' ? 5 : state==='sit' ? (tiredRest?5:-21) : state==='walk'&&tiredRest ? 3 : ['idle','talk','curious','happy','laugh','love'].includes(state) ? -12 : 0;
        model.headLift = ease(model.headLift ?? 0, targetLift, 8, dt);
        if (Math.abs(model.headLift) > .01) {
          const right = new THREE.Vector3(1,0,0).applyQuaternion(model.headRoot.getWorldQuaternion(new THREE.Quaternion()));
          right.applyQuaternion(model.head.parent.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
          model.head.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(right, THREE.MathUtils.degToRad(model.headLift)));
        }
      }
      const previousGround = model.holder.position.y;
      if(state!=='walk')model.gaitFloor=undefined;
      model.holder.position.y = 0;
      // Align the animated skin, not scenery, to the visible snow surface.
      const snowy = ['snow','rain','petals','leaves','fireworks','season'].includes(creature.dataset.weather);
      const airborne = ['jump','run','sprint'].includes(state);
      const propAction = ['climb','waterplay'].includes(state);
      if (snowy && !dragged && !propAction && !airborne) {
        pet.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        const contact = new THREE.Vector3(), point = new THREE.Vector3();
        let lowest = Infinity, found = false;
        model.holder.traverseVisible((object) => {
          const skin = object as THREE.SkinnedMesh;
          if (!skin.isSkinnedMesh) return;
          const count = skin.geometry.attributes.position.count;
          const stride = Math.max(1, Math.floor(count / 650));
          for (let i = 0; i < count; i += stride) {
            skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld);
            if (point.y < lowest) { lowest = point.y; contact.copy(point); found = true; }
          }
        });
        if (found) {
          // Paws rest on the same 3D plane as their shadow; camera perspective
          // must not pull them down towards the bottom of the window.
          const correction=THREE.MathUtils.clamp(.018-lowest,-.18,.18);
          if(state==='walk' && t>=model.fadeUntil)model.gaitFloor??=correction;
          model.holder.position.y = ease(previousGround, model.gaitFloor??correction, state==='walk' ? 12 : 12, dt);
        }
      } else if (snowy && airborne && !dragged) {
        // Preserve the jump/sprint lift above the calibrated snow baseline.
        model.holder.position.y = previousGround;
      } else if (t < model.fadeUntil && !propAction && !airborne) {
        pet.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model.holder,true);
        if (Number.isFinite(box.min.y)) model.holder.position.y = THREE.MathUtils.clamp(.03-box.min.y,-.4,.4);
      }
      // Analytic gait and displacement-driven phase keep the feet planted.
      model.gaitAnchor=undefined;
      model.gaitOffset=0;
      model.holder.position.x=0;
    }else{
      model.holder.rotation.set(pose.nod + (has('talking') ? Math.sin(t * 14) * .05 : 0), pose.turn, 0);
      model.holder.scale.set(pose.sx * girth, pose.sy * tall, pose.sx * girth);
    }
  }

  // ---- limbs ----
  feet.forEach((foot, i) => {
    foot.position.x = (i ? 1 : -1) * (plan === 'sit' ? 0.36 : 0.4) * girth;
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
    // The same two limbs are front legs, wings or flippers, as the body needs.
    const home = real ? trunk : body;
    if (arm.parent !== home) home.add(arm);
    if (plan === 'sit') arm.position.set(side * 0.35, 0.72, 0.58);
    else if (plan === 'bird') arm.position.set(side * 0.74, 0.8, 0.1);
    else if (plan === 'swim') arm.position.set(side * 0.7, 0.68, 0.25);
    else arm.position.set(side * 1.02, 0.72, 0.3);
    if (plan === 'sit') arm.scale.set(0.95, 1.45, 0.95);
    else if (plan === 'bird') arm.scale.set(0.9, 1.35, 1.7);
    else if (plan === 'swim') arm.scale.set(0.8, 1.35, 1.9);
    else arm.scale.setScalar(1);
    const rest = plan === 'sit' ? -0.32 : plan === 'swim' ? 0.45 : 0; // legs hang straight, flippers stick out
    arm.rotation.z = ease(arm.rotation.z, side * (out + rest), 11, dt);
    arm.rotation.x = ease(arm.rotation.x, swing, 18, dt);
  });

  const droopy = asleep || has('sad', 'sleepy', 'hungry', 'crying', 'scared', 'bored');
  const bounce = running ? direction * 0.5 : has('excited', 'dancing') ? wave(t, 0.5) * 0.4 : wave(t, 3.4) * 0.13;
  sprout.rotation.z = ease(sprout.rotation.z, droopy ? -0.6 : bounce, 7, dt);

  shadow.scale.set((1.3 - pose.lift * 0.6) * girth, 0.75 - pose.lift * 0.4, 1);
  shadow.position.x = pose.x;
  shadow.visible = !dragged;
  if(panda) shadow.scale.set(asleep ? 1.1 : .75, .48, 1);
  pet.updateMatrixWorld();
  feet.forEach((foot, i) => {
    foot.getWorldPosition(footPlace);
    const raised = Math.max(0, footPlace.y - 0.15); // a lifted foot casts a fainter, smaller shadow
    const patch = footShadows[i];
    patch.visible = foot.visible && !dragged && raised < 0.3;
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
  bamboo.visible = panda && has('eating','snack') && creature.dataset.food !== 'shoot';
  shoot.visible = panda && has('eating','snack') && creature.dataset.food === 'shoot';
  bambooCrumb.visible=false;
  if(panda && model?.hands.length && (bamboo.visible || shoot.visible)){
    const palm=model.hands[0], localGrip=new THREE.Vector3(.1086579,.0445381,-.0598857), localAxis=new THREE.Vector3(-.0744467,-.0135106,-.9971335);
    const grip=palm.localToWorld(localGrip.clone()), axis=palm.localToWorld(localGrip.clone().add(localAxis)).sub(grip), scale=axis.length();axis.normalize();
    bamboo.scale.set(.62*scale,.66*scale,.62*scale);bamboo.position.copy(grip).addScaledVector(axis,.0189*scale);bamboo.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
    const eatAction=model.playing===model.clips.eatstanding?model.clips.eatstanding:model.clips.eat;
    const u=Math.min(1,(eatAction?.time||0)/3.6),bitten=u>=.37;
    bambooTip.forEach(o=>o.visible=!bitten);bittenEnd.visible=bitten;
    if(bamboo.visible&&model.mouth&&u>=.37&&u<=.78){bambooCrumb.visible=true;bambooCrumb.position.copy(model.mouth.getWorldPosition(new THREE.Vector3()));bambooCrumb.position.y-=.024*scale;bambooCrumb.position.add(new THREE.Vector3(0,0,.008*scale).applyQuaternion(model.holder.quaternion));}
    shoot.position.copy(grip);shoot.quaternion.copy(bamboo.quaternion);

  }
  extras.food.forEach((s, i) => {
    s.visible = !panda && has('eating') && i === Math.max(0, meal);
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
  show(extras.tears, !panda && has('crying'), (s, i) => {
    const k = (t * 1.4 + i * 0.5) % 1;
    s.position.set((i ? 1 : -1) * (0.45 + k * 0.35), 0.95 - k * 0.6, 1.35);
  });
  pandaTears.forEach((drop,i)=>{
    const eye = model?.eyes[i%2];
    drop.visible = Boolean(panda && (has('crying') || has('music-sad') && age%16>12) && eye);
    if(drop.visible && eye){
      const phase=(t*1.4+Math.floor(i/2)*.5)%1;
      drop.position.copy(eye.getWorldPosition(new THREE.Vector3()));
      drop.position.z+=.13; drop.position.y-=.045+phase*.38;
      drop.material.opacity=.85*(1-phase*.7);
      drop.scale.set(.6+phase*.35,1.2+phase*.6,.7);
    }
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
function ready3D(ready: boolean) {
  window.pet3dReady = ready;
  if (!ready) creature.dataset.load = 'failed';
  window.dispatchEvent(new Event('po-3d-state'));
}
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  ready3D(false);
});
canvas.addEventListener('webglcontextrestored', () => ready3D(true));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !renderer.getContext().isContextLost()) ready3D(true);
});
function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < (['walking', 'running', 'dragged', 'fly', 'roll', 'flip'].some((name) => creature.classList.contains(name)) ? 15 : 32) || !creature.classList.contains('three')) return;
  last = now;
  try {
    animate(now);
    renderer.render(scene, camera);
  } catch (error) {
    console.warn('Po 3D fallback', error);
    ready3D(false);
    return;
  }
  if (creature.dataset.kind==='panda' && downloaded.panda?.holder.visible) creature.dataset.load='ready';
}

const raycaster = new THREE.Raycaster();
// The raycaster also finds hidden parts, so those are skipped when testing.
const solid = [skin, trunk, ...feet, ...arms, ...Object.values(kinds).flat()];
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

ready3D(true);
requestAnimationFrame(frame);
