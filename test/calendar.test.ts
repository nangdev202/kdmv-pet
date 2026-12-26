const test=require('node:test'),assert=require('node:assert/strict');
const {fixedHoliday,cleanEvents,dueEvents}=require('../out/calendar');
test('fixed holidays use local calendar date not the internet',()=>{assert.equal(fixedHoliday(new Date(2026,11,25,9)),'Christmas');assert.equal(fixedHoliday(new Date(2026,11,26,9)),null);});
test('calendar cache excludes expired and duplicate events and notifies once',()=>{
  const now=new Date(2026,11,26,8);const event={id:'a',title:'Family breakfast',start:+now+5*60000,end:+now+3600000,allDay:false};
  const list=cleanEvents([event,event,{...event,id:'old',start:+now-2*86400000,end:+now-2*86400000}],+now);
  assert.equal(list.length,1);assert.equal(dueEvents(list,now,[]).length,1);assert.equal(dueEvents(list,now,['a:'+event.start]).length,0);
});
