const test = require('node:test');
const assert = require('node:assert');
const { createDesktop, BASE_WIDTH, BASE_HEIGHT } = require('../out/desktop');

const AREA = { x: 0, y: 25, width: 1440, height: 875 };
const FLOOR = AREA.y + AREA.height - BASE_HEIGHT;

function setup(extra: any = {}) {
  const data: any = { kind: 'panda', threeD: false, size: 1, activity: 'calm', walking: false, follow: false, stayPut: true, perch: null, stats: { energy: 100, fullness: 100 }, ...extra };
  const sent: any[] = [];
  let time = 0;
  const desktop = createDesktop({
    data: () => data, busy: () => false, areas: () => [AREA], move: () => {},
    send: (channel: string, payload: any) => sent.push([channel, payload]),
    save: () => {}, now: () => time, random: () => 0.5,
  });
  desktop.start();
  const run = (ms: number, cursor = { x: 0, y: 0 }) => {
    for (let t = 0; t < ms; t += 16) { time += 16; desktop.frame(cursor); }
  };
  return { data, desktop, sent, run };
}

test('it starts near the bottom right corner', () => {
  assert.deepStrictEqual(setup().desktop.position(), { x: AREA.width - BASE_WIDTH - 40, y: FLOOR });
});

test('set down gently and high up, it stays there', () => {
  const { data, desktop, run } = setup();
  const from = desktop.position();
  desktop.dragStart({ x: from.x + 100, y: from.y + 100 });
  run(400, { x: 500, y: 200 });
  desktop.dragEnd({ x: 500, y: 200 });
  run(500);
  assert.deepStrictEqual(data.perch, { x: 400, y: 100 });
  assert.deepStrictEqual(desktop.position(), { x: 400, y: 100 });
});

test('flicked, it flies and comes to rest on the floor', () => {
  const { data, desktop, run } = setup();
  const from = desktop.position();
  desktop.dragStart({ x: from.x, y: from.y });
  for (let i = 0; i < 8; i++) run(16, { x: 800 - i * 40, y: 100 });
  desktop.dragEnd({ x: 480, y: 100 });
  run(6000);
  assert.strictEqual(data.perch, null);
  assert.strictEqual(desktop.position().y, FLOOR);
});

test('it walks on its own only when allowed', () => {
  const still = setup();
  still.run(20000);
  assert.ok(!still.sent.some(([channel, way]) => channel === 'walk' && way));
  const free = setup({ walking: true });
  const from = free.desktop.position().x;
  free.run(20000);
  assert.ok(free.desktop.position().x < from);
});

test('resizing keeps the feet and middle in place', () => {
  const { desktop } = setup();
  const before = desktop.position();
  const size = desktop.resize(0.8);
  const after = desktop.position();
  assert.ok(Math.abs(after.x + size.width / 2 - before.x - BASE_WIDTH / 2) <= 0.5);
  assert.strictEqual(after.y + size.height, before.y + BASE_HEIGHT);
});
