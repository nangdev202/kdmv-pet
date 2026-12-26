const test = require('node:test');
const assert = require('node:assert');
const { heardWake } = require('../out/speech');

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

test('a Khmer sentence with app names is cut into a part for each voice', () => {
  const { byScript } = require('../out/speech');
  assert.deepStrictEqual(byScript('ប្រើច្រើន៖ Google Chrome 1.1 GB, Code 46%។'), [
    { khmer: true, text: 'ប្រើច្រើន៖' },
    { khmer: false, text: 'Google Chrome 1.1 GB, Code 46%' },
  ]);
  assert.deepStrictEqual(byScript('សួស្តី'), [{ khmer: true, text: 'សួស្តី' }]);
});

test('Po wakes on both greetings and common speech spellings', () => {
  for (const phrase of ['Hey Po', 'Hi Po.', 'Hey Poe!', 'Hi Poh']) assert.strictEqual(heardWake(phrase,'Po'),'');
  assert.strictEqual(heardWake('Hey Po, what time is it?', 'Po'), 'what time is it?');
  for (const phrase of ['Hey people', 'Hi people', 'hello there']) assert.strictEqual(heardWake(phrase,'Po'),null);
});

test('Po detects its greeting in a longer clip', () => { assert.strictEqual(heardWake('hello, hey Po!', 'Po'), ''); });

test('Po recognises its name alone and observed mispronunciations', () => { for(const greeting of ['Po', 'Poe', 'Hey Ho!', 'Hey Bo', 'Hi Paul', 'ប៉ូ']) assert.strictEqual(heardWake(greeting,'Po'),''); });

test('standalone Po calls recognise speech spelling variations without matching unrelated sentences',()=>{
 for(const phrase of ['Paul','Pole','pooh','Bo','HeyPo','Heybo','Po Po','ប៉ូ'])assert.equal(heardWake(phrase,'Po'),'');
 for(const phrase of ['Paul went home','Power','people','please pour water'])assert.equal(heardWake(phrase,'Po'),null);
});
