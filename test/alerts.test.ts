const test = require('node:test');
const assert = require('node:assert');
const { createMonitor } = require('../out/alerts');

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

test('dawn from 5 am never triggers a bedtime message', () => {
  const {isNight} = require('../out/alerts');
  assert.equal(isNight(4),true);
  assert.equal(isNight(5),false);
  assert.equal(isNight(6),false);
  assert.equal(isNight(22),false);
  assert.equal(isNight(23),true);
  assert.deepEqual(said(createMonitor()(input(5),new Date(2026,0,5,5,13).getTime())),[]);
});

test('water reminders ask about the right part of the day', () => {
  const {waterQuestion} = require('../out/alerts');
  const {toKhmer} = require('../out/khmer');
  assert.match(toKhmer(waterQuestion(5)),/ព្រឹកនេះ.*ផឹកទឹក/);
  assert.match(toKhmer(waterQuestion(15)),/រសៀលនេះ.*ផឹកទឹក/);
  assert.match(toKhmer(waterQuestion(20)),/ល្ងាចនេះ.*ផឹកទឹក/);
  assert.match(toKhmer(waterQuestion(1)),/យប់នេះ.*ផឹកទឹក/);
});
test('custom night sleep crosses midnight; daytime naps are 5 to 15 seconds',()=>{
  const {scheduledNight,dayRestSeconds}=require('../out/alerts');
  assert.equal(scheduledNight(22,22,5),true);
  assert.equal(scheduledNight(4,22,5),true);
  assert.equal(scheduledNight(5,22,5),false);
  assert.equal(scheduledNight(21,22,5),false);
  assert.equal(scheduledNight(12,22,5),false);
  assert.equal(scheduledNight(8,8,8),false);
  assert.equal(dayRestSeconds(0),5);assert.equal(dayRestSeconds(1),15);
});

test('day and night select the appropriate sleep pose',()=>{
 const {sleepPoseForHour}=require('../out/alerts');
 assert.equal(sleepPoseForHour(11),'seated');
 assert.equal(sleepPoseForHour(22),'normal');
 assert.equal(sleepPoseForHour(5),'normal');
 assert.equal(sleepPoseForHour(6),'seated');
});
test('day nap is short, only after inactivity, stops on return and has a cooldown',()=>{
 const {createDayNapCycle}=require('../out/alerts');const nap=createDayNapCycle(()=>.5);
 assert.equal(nap.check(0,299,true),null);
 assert.equal(nap.check(1000,300,true),'start');
 assert.equal(nap.check(10999,400,true),null);
 assert.equal(nap.check(11000,400,true),'end');
 assert.equal(nap.check(12000,400,true),null);
 assert.equal(nap.check(191000,400,true),'start');
 assert.equal(nap.check(192000,0,true),'end');
});
