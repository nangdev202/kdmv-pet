const test=require('node:test'),assert=require('node:assert/strict');
const {createNoticeSpacing,NOTICE_GAP_MS}=require('../out/notice-spacing');
test('all automatic notices share an exact one-minute cooldown after the last speech ends',()=>{
 let now=0;const seen:any[]=[];
 const q=createNoticeSpacing({now:()=>now,valid:()=>true,show:(item,id)=>seen.push({item,id,at:now})});
 q.enqueue('water');q.enqueue('meal');q.enqueue('temperature');assert.equal(seen.length,1);
 now=14_000;q.finished(seen[0].id);now=73_999;q.pump();assert.equal(seen.length,1);
 now=74_000;q.pump();assert.equal(seen.length,2);
 now=90_000;q.finished(seen[1].id);now=149_999;q.pump();assert.equal(seen.length,2);
 now=150_000;q.pump();assert.equal(seen.length,3);assert.equal(NOTICE_GAP_MS,60_000);
});
test('stale battery and expired care questions are discarded, not delivered after waiting',()=>{
 let now=0,plugged=false;const shown:any[]=[];
 const q=createNoticeSpacing({now:()=>now,valid:(n)=>n!=='battery'||!plugged,show:(n,id)=>shown.push({n,id})});
 q.enqueue('meal');q.enqueue('battery');q.enqueue('water');q.finished(shown[0].id);plugged=true;now=60_000;q.pump();
 assert.deepEqual(shown.map(x=>x.n),['meal','water']);
});
test('startup postponement and stale completion do not shorten the one-minute gap',()=>{
 let now=0;const shown:any[]=[];
 const q=createNoticeSpacing({now:()=>now,valid:()=>true,show:(n,id)=>shown.push({n,id})});
 q.postpone();q.enqueue('water');now=59_999;q.pump();assert.equal(shown.length,0);
 now=60_000;q.pump();assert.equal(shown.length,1);
 q.enqueue('meal');assert.equal(q.finished(99),false);assert.equal(shown.length,1);
 q.finished(shown[0].id);now=119_999;q.pump();assert.equal(shown.length,1);
 now=120_000;q.pump();assert.equal(shown.length,2);
});
