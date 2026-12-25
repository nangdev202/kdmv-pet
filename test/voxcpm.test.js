const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { findHome } = require('../src/voxcpm');

const interpreter = process.platform === 'win32' ? ['.venv-voice', 'Scripts', 'python.exe'] : ['.venv-voice', 'bin', 'python'];

function project(name) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'mochi-voice-'));
  fs.mkdirSync(path.join(home, ...interpreter.slice(0, -1)), { recursive: true });
  fs.writeFileSync(path.join(home, ...interpreter), '');
  fs.writeFileSync(path.join(home, 'package.json'), JSON.stringify({ name }));
  const app = path.join(home, 'dist', 'build-x', 'KdmvPets', 'resources', 'app');
  fs.mkdirSync(app, { recursive: true });
  return { home, app };
}

test('a built app finds the voice setup in the KdmvPets project above it', (t) => {
  const { home, app } = project('kdmvpets');
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  assert.strictEqual(findHome(app), home);
});

test('a voice setup in some other folder is never run', (t) => {
  const { home, app } = project('something-else');
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  assert.strictEqual(findHome(app), app);
});