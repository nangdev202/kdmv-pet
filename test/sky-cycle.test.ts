const test=require('node:test');
const assert=require('node:assert');
const {skyCycle}=require('../out/renderer/sky-cycle');
test('actual UTC lunar phases match the US Naval Observatory December 2026 reference dates',()=>{
 const newMoon=skyCycle(new Date('2026-12-09T00:52:00Z')).moon;
 const half=skyCycle(new Date('2026-12-17T05:42:00Z')).moon;
 const full=skyCycle(new Date('2026-12-24T01:28:00Z')).moon;
 const last=skyCycle(new Date('2026-12-30T18:59:00Z')).moon;
 assert.ok(newMoon.illuminated<.01);
 assert.equal(newMoon.visible,false);
 assert.ok(Math.abs(half.illuminated-.5)<.035);
 assert.ok(full.illuminated>.99);
 assert.ok(Math.abs(last.illuminated-.5)<.035);
 assert.equal(half.waxing,true);assert.equal(last.waxing,false);
});
test('Phnom Penh sun follows the real clock, moving east to west and hiding at night',()=>{
 const am=skyCycle(new Date('2026-12-26T01:00:00Z'));
 const noon=skyCycle(new Date('2026-12-26T05:00:00Z'));
 const pm=skyCycle(new Date('2026-12-26T09:00:00Z'));
 const night=skyCycle(new Date('2026-12-26T15:00:00Z'));
 assert.ok(am.sun.visible&&noon.sun.visible&&pm.sun.visible);
 assert.ok(am.sun.x<noon.sun.x&&noon.sun.x<pm.sun.x);
 assert.ok(noon.sun.altitude>am.sun.altitude&&noon.sun.altitude>pm.sun.altitude);
 assert.equal(night.sun.visible,false);
 assert.equal(noon.moon.visible,false);
 assert.equal(night.moon.visible,true);
});
