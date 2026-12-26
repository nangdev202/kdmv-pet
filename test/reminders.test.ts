const test = require('node:test');
const assert = require('node:assert');
const { make, check, after, view } = require('../out/reminders');

// Friday 25 December 2026, noon.
const now = new Date(2026, 11, 25, 12, 0).getTime();
const at = (...parts: [month: number, day: number, hour?: number, minute?: number]) => new Date(2026, ...parts).getTime();

test('a reminder needs a title and a time', () => {
  assert.ok(make({ title: ' ', time: '13:00' }, now).error);
  assert.ok(make({ title: 'x', time: '25:00' }, now).error);
  assert.ok(make({ title: 'x', time: '13:00', repeat: 'hourly' }, now).error);
  assert.ok(make({ title: 'x', time: '11:00', date: '2026-12-25' }, now).error);
  assert.strictEqual(make({ title: 'x', time: '13:30' }, now).record.at, at(11, 25, 13, 30));
  assert.strictEqual(make({ title: 'x', time: '09:00' }, now).record.at, at(11, 26, 9, 0));
});

test('repeats move on to their next time', () => {
  const next = (repeat, when) => after({ at: when, repeat }, when);
  assert.strictEqual(next('daily', now), at(11, 26, 12, 0));
  assert.strictEqual(next('weekdays', now), at(11, 28, 12, 0), 'the weekend is skipped');
  assert.strictEqual(next('weekly', now), new Date(2027, 0, 1, 12, 0).getTime());
  assert.strictEqual(next('once', now), null);
  const january = { at: new Date(2027, 0, 31, 8, 0).getTime(), repeat: 'monthly', day: 31 };
  const february = after(january, january.at);
  assert.strictEqual(february, new Date(2027, 1, 28, 8, 0).getTime());
  assert.strictEqual(after({ ...january, at: february }, february), new Date(2027, 2, 31, 8, 0).getTime());
  assert.strictEqual(after({ at: now, clock: '12:00' }, now), at(11, 26, 12, 0), 'an old daily alarm still repeats');
});

test('an early warning comes once, then the reminder itself', () => {
  const { record } = make({ title: 'Call', time: '12:30', early: 10 }, now);
  assert.deepStrictEqual(check([record], now).soon, []);
  const warned = check([record], at(11, 25, 12, 20));
  assert.strictEqual(warned.soon.length, 1);
  assert.strictEqual(check(warned.keep, at(11, 25, 12, 21)).soon.length, 0);
  const done = check(warned.keep, at(11, 25, 12, 30));
  assert.deepStrictEqual([done.due.length, done.keep.length], [1, 0]);
  assert.strictEqual(view(record, now).when, 'Today 12:30 · warns 10 min before');
});


test('20 percent reminder warns with one fifth left, once, and resets on repeat',()=>{
 const {record}=make({title:'Exercise',time:'13:00',repeat:'daily',earlyPercent:20},now);
 assert.equal(check([record],now+47*60000).soon.length,0);
 const warning=check([record],now+48*60000);
 assert.equal(warning.soon.length,1);
 assert.equal(check(warning.keep,now+49*60000).soon.length,0);
 const done=check(warning.keep,now+60*60000);
 assert.equal(done.due.length,1);
 assert.equal(done.keep[0].startAt,record.at);
 assert.equal(done.keep[0].warned,false);
});


test('countdown display uses real percentage remaining',()=>{
 const {remainingPercent}=require('../out/reminders');const r={startAt:now,at:now+10*60000};
 assert.equal(remainingPercent(r,now),100);assert.equal(remainingPercent(r,now+8*60000),20);
 assert.equal(remainingPercent(r,now+10*60000),0);assert.equal(remainingPercent({at:r.at},now),null);
});
