const test = require('node:test');
const assert = require('node:assert');
const { toKhmer, sayNumbers } = require('../out/khmer');
const { greeting } = require('../out/extras');
const { hasKhmer } = require('../out/speech');

test('built-in messages are said in Khmer and keep their numbers', () => {
  for (let hour = 0; hour < 24; hour++) assert.ok(hasKhmer(toKhmer(greeting(hour, 'Mochi', 2))), `hour ${hour}`);
  assert.match(toKhmer('🪫 Battery at 17%. Please plug me in!'), /17%/);
  assert.ok(hasKhmer(toKhmer("🌙 It's late. Time to sleep, okay? I'll see you tomorrow.")));
  assert.strictEqual(toKhmer('call mum'), 'call mum');
});

test('numbers are written out for the Khmer voice', () => {
  assert.strictEqual(sayNumbers('17%'), 'ដប់ប្រាំពីរភាគរយ');
  assert.strictEqual(sayNumbers('២០'), 'ម្ភៃ');
  assert.strictEqual(sayNumbers('105'), 'មួយរយប្រាំ');
});
