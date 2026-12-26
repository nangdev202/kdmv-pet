const test=require('node:test'),assert=require('node:assert/strict');
const {reindeerGait,period}=require('../out/renderer/reindeer-gait');
test('2D gallop articulates four separate legs with three stable-length bones and smooth loop',()=>{
 let xs=[],folds=[];
 for(let t=0;t<period;t+=.0125){
  const pose=reindeerGait(t); assert.equal(pose.legs.length,4);
  for(const leg of pose.legs){
   assert.ok(Math.abs(Math.hypot(leg.knee.x-leg.hx,leg.knee.y-leg.hy)-10)<1e-8);
   assert.ok(Math.abs(Math.hypot(leg.hock.x-leg.knee.x,leg.hock.y-leg.knee.y)-11)<1e-8);
   assert.ok(Math.abs(Math.hypot(leg.hoof.x-leg.hock.x,leg.hoof.y-leg.hock.y)-8)<1e-8);
  }
  xs.push(pose.legs[2].hoof.x);folds.push(Math.abs(pose.legs[2].lower-pose.legs[2].middle));
 }
 assert.ok(Math.max(...xs)-Math.min(...xs)>20);
 assert.ok(Math.max(...folds)>.9);
 assert.ok(Math.abs(reindeerGait(0).legs[2].hoof.x-reindeerGait(period).legs[2].hoof.x)<1e-8);
 assert.notEqual(reindeerGait(0,0).legs[2].hoof.x,reindeerGait(0,1).legs[2].hoof.x);
 const dt=.0001,f=t=>reindeerGait(t).legs[2].hoof.x;
 assert.ok(Math.abs((f(dt)-f(0))/dt-(f(period)-f(period-dt))/dt)<.5);
});
test('sleigh and seated rider follow the delayed team motion; reins stay on mitten',()=>{
 const {sleighGait,reindeerGait,period}=require('../out/renderer/reindeer-gait');
 const rotate=(x,y,px,py,a)=>({x:px+(x-px)*Math.cos(a)-(y-py)*Math.sin(a),y:py+(x-px)*Math.sin(a)+(y-py)*Math.cos(a)});
 const heights=[];
 for(let t=0;t<period;t+=.01){
   const p=sleighGait(t),avg=[0,1,2].reduce((sum,i)=>sum+reindeerGait(t-.16,i).bob,0)/3;
   assert.ok(Math.abs(p.bob-1.1*avg)<1e-8);
   const local=rotate(p.wrist.x,p.wrist.y,52,4,p.torso),global=rotate(local.x,local.y,43,14,p.pitch);
   assert.ok(Math.hypot(global.x+p.surge-p.handWorld.x,global.y+p.bob-p.handWorld.y)<1e-8);
   assert.ok(Math.abs(p.pitch)<.12);heights.push(p.bob);
 }
 assert.ok(Math.max(...heights)-Math.min(...heights)>4);
 assert.ok(Math.abs(sleighGait(0).handWorld.y-sleighGait(period).handWorld.y)<1e-8);
});
