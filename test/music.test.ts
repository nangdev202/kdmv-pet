const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const music = require('../out/music');

test('only the songs in the folder are listed and read', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'songs-'));
  for (const name of ['b.mp3', 'a ច្រៀង.m4a', 'notes.txt', '.hidden.mp3']) fs.writeFileSync(path.join(folder, name), name);
  assert.deepStrictEqual(await music.list(folder), ['a ច្រៀង.m4a', 'b.mp3']);
  assert.strictEqual(String(await music.read(folder, 'b.mp3')), 'b.mp3');
  assert.strictEqual(await music.read(folder, 'notes.txt'), null);
  assert.strictEqual(await music.read(folder, '../b.mp3'), null);
  assert.deepStrictEqual(await music.list(path.join(folder, 'missing')), []);
  assert.strictEqual(music.title('b.mp3'), 'b');
  fs.rmSync(folder, { recursive: true });
});
