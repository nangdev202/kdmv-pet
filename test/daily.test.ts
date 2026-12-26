const test = require('node:test');
const assert = require('node:assert');
const { createDaily, DAILY_DEFAULTS, MOST_TODOS } = require('../out/daily');

function setup(extra: any = {}, start = new Date(2026, 5, 10, 10, 0).getTime()) {
  const data: any = { ...DAILY_DEFAULTS, reminderLanguage: 'en', sounds: true, settings: { replyIn: 'en' }, reminders: [], todos: [], countdowns: [], today: {}, ...extra };
  const shown: any[] = [];
  let now = start, night = false, focusDone = 0;
  const daily = createDaily({
    data: () => data, nightAsleep: () => night, show: (a: any) => shown.push(a),
    wake: () => {}, focusDone: () => focusDone++, save: () => {}, now: () => now,
  });
  return {
    data, daily, shown,
    wait(minutes: number) { now += minutes * 60000; daily.everySecond(); },
    work(minutes: number) { for (let i = 0; i < minutes * 12; i++) { now += 5000; daily.care(0); } },
    sleep() { night = true; },
    focusDone: () => focusDone,
  };
}

test('a saved reminder is announced once when due, with snooze', () => {
  const t = setup();
  assert.ok(t.daily.saveReminder({ title: 'Call home', time: '10:05' }).saved);
  t.wait(4);
  assert.strictEqual(t.shown.length, 0);
  t.wait(2);
  t.wait(2);
  assert.strictEqual(t.shown.length, 1);
  assert.deepStrictEqual([t.shown[0].snooze, t.shown[0].notify], ['Call home', true]);
  assert.deepStrictEqual(t.data.reminders, []);
});

test('a timer is a reminder that gets through at night', () => {
  const t = setup();
  t.daily.timer(3, '');
  t.sleep();
  t.shown.length = 0;
  t.wait(4);
  assert.match(t.shown[0].text, /3 minute timer/);
});

test('to-dos are limited, and finishing one is counted', () => {
  const t = setup();
  for (let i = 0; i < MOST_TODOS; i++) assert.ok(t.daily.addTodo(`task ${i}`));
  assert.ok(!t.daily.addTodo('one too many'));
  assert.strictEqual(t.daily.removeTodo('task 0', true).todos.length, MOST_TODOS - 1);
  assert.strictEqual(t.data.today.tasks, 1);
});

test('focus ends in a short break', () => {
  const t = setup();
  t.daily.startFocus('focus', 25);
  t.wait(26);
  assert.strictEqual(t.focusDone(), 1);
  assert.strictEqual(t.data.today.focus, 25);
  assert.match(t.daily.badge()[0], /^☕/);
});

test('care reminders come while working and stop in quiet mode', () => {
  const t = setup({ waterMinutes: 0, mealReminders: false });
  t.work(20);
  assert.match(t.shown[0].text, /Rest your eyes/);
  const quiet = setup({ quiet: true });
  quiet.work(70);
  assert.strictEqual(quiet.shown.length, 0);
});
