const test = require('node:test');
const assert = require('node:assert');
const { heardWake } = require('../src/speech');

test('the wake words are heard, however the name is spelled', () => {
  assert.strictEqual(heardWake('Hey Mochi.', 'Mochi'), '');
  assert.strictEqual(heardWake('Hey, Moji, what time is it?', 'Mochi'), 'what time is it?');
  assert.strictEqual(heardWake('hi mo chi open the calculator', 'Mochi'), 'open the calculator');
});

test('ordinary talk does not wake the pet', () => {
  for (const said of ['Mochi is tasty', 'Hey mom, come here', 'Hey Monday again', 'Hey there', 'Hey', '']) {
    assert.strictEqual(heardWake(said, 'Mochi'), null, said);
  }
});
