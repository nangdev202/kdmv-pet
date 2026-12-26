const test=require('node:test'),assert=require('node:assert/strict');
const {cloudWindVector}=require('../out/renderer/cloud-motion');
test('wind FROM northeast drifts into southwest and changes direction without fake readings',()=>{
 const ne=cloudWindVector(42,21.8);assert.ok(ne.x<0&&ne.y>0);
 const west=cloudWindVector(270,20);assert.ok(west.x>0&&Math.abs(west.y)<.0001);
 assert.deepEqual(cloudWindVector(null,null),{x:0,y:0});
 assert.deepEqual(cloudWindVector(405,12),{x:0,y:0});
 const strong=cloudWindVector(180,120);assert.ok(Math.hypot(strong.x,strong.y)<=8.00001);
});
