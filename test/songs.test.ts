const test = require('node:test');
const assert = require('node:assert');
const { SONGS, CHRISTMAS, arrange } = require('../out/renderer/songs');

test('the voice has something to say on every note', () => {
  for (const [id, [, , , lines]] of Object.entries(SONGS) as [string, any][]) {
    for (const [text, notes, said] of lines) {
      assert.strictEqual(said.split(' ').length, notes.split(' ').length, `${id}: ${text}`);
      assert.match(said, id.startsWith('km') ? /^[\p{Script=Khmer} ]+$/u : /^[a-z' ]+$/, id);
    }
  }
});

test('every song has words and notes that can be played', () => {
  for (const id of Object.keys(SONGS)) {
    const { words, notes, seconds } = arrange(id);
    assert.ok(words.length && seconds > 4 && seconds < 30, id);
    for (const [at, length, pitch] of notes) assert.ok(at >= 0 && length > 0 && pitch > 0, id);
    assert.ok(words.every(([, text]) => text), id);
  }
  assert.ok(CHRISTMAS.length >= 5);
});
