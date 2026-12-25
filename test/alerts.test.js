const test = require('node:test');
const assert = require('node:assert');
const { createMonitor } = require('../src/alerts');

const settings = { autoSleep: true, breakMinutes: 0, waterMinutes: 0, pcAlerts: true, mealReminders: true };
const said = (events) => events.filter((e) => e.type === 'say').map((e) => e.text);
const input = (hour) => ({ idleSeconds: 0, hour, battery: null, memory: 0.5, focus: false, settings });

test('each meal is mentioned once a day', () => {
  const update = createMonitor();
  const noon = new Date(2026, 0, 5, 12).getTime();
  assert.match(said(update(input(12), noon))[0], /lunch/);
  assert.deepStrictEqual(said(update(input(12), noon + 60000)), []);
  assert.match(said(update(input(12), noon + 86400000))[0], /lunch/);
});

test('the bedtime nudge repeats every half hour', () => {
  const update = createMonitor();
  const night = new Date(2026, 0, 5, 23).getTime();
  assert.strictEqual(said(update(input(23), night)).length, 1);
  assert.strictEqual(said(update(input(23), night + 10 * 60000)).length, 0);
  assert.strictEqual(said(update(input(23), night + 31 * 60000)).length, 1);
});
