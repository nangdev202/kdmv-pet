const test = require('node:test');
const assert = require('node:assert');
const { make, upcoming } = require('../out/countdowns');

const now = new Date(2026, 11, 25, 22, 0).getTime();

test('a countdown needs a title and a day that is still to come', () => {
  assert.strictEqual(make('', '2027-01-05', now), null);
  assert.strictEqual(make('x', '2026-12-24', now), null);
  assert.strictEqual(make('x', '2027-02-30', now), null);
  assert.strictEqual(make('Birthday', '2026-12-25', now).title, 'Birthday');
});

test('the soonest comes first, and passed days are left out', () => {
  const list = upcoming([{ id: 'a', title: 'Trip', date: '2026-12-27' }, { id: 'b', title: 'Old', date: '2026-01-01' }], now);
  assert.deepStrictEqual(list.map((c) => [c.title, c.when]).slice(0, 3), [['🎄 Christmas', 'Today!'], ['Trip', '2 days'], ['🎆 New Year', '7 days']]);
  assert.ok(!list.some((c) => c.title === 'Old'));
});
