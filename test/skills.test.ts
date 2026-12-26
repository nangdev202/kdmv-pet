const test = require('node:test');
const assert = require('node:assert');
const PETS = require('../out/renderer/pets');
const { SKILLS, PET_SKILLS, FEELINGS } = require('../out/renderer/skills');

test('every pet has the expected number of unique, defined skills', () => {
  for (const [kind] of PETS) {
    const skills = PET_SKILLS[kind];
    assert.strictEqual(new Set(skills).size, kind === 'panda' ? 20 : 12, kind);
    for (const skill of skills) assert.ok(SKILLS[skill], `${kind}: ${skill}`);
  }
});

test('panda keeps its new movement and water skills', () => {
  for (const skill of ['running','sprinting','climbing','waterplay']) assert.ok(PET_SKILLS.panda.includes(skill), skill);
});

test('every feeling has a label, a length and words in both languages', () => {
  for (const [name, [label, ms, english, khmer]] of Object.entries(FEELINGS) as [string, any][]) {
    assert.ok(label && ms > 0 && english && /\p{Script=Khmer}/u.test(khmer), name);
  }
});

test('approved Panda model contains at least 37 distinct animations and the new gestures', () => {
  const fs = require('node:fs');
  const models = JSON.parse(fs.readFileSync('models/models.json','utf8'));
  const glb = fs.readFileSync('models/'+models.panda);
  const model = JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
  const names = new Set(model.animations.map(a=>a.name));
  assert.ok(names.size >= 37);
  for(const name of ['Nod','ShakeHead','LookAround']) assert.ok(names.has(name),name);
  for(const skill of ['nodding','shakinghead','lookingaround']) assert.ok(PET_SKILLS.panda.includes(skill),skill);
});


test('manual gestures have at least five seconds and preserve full long animations',()=>{
 const {actionDuration,SKILLS,FEELINGS}=require('../out/renderer/skills');
 for(const name of [...Object.keys(SKILLS),...Object.keys(FEELINGS)])assert.ok(actionDuration(name)>=5000,name);
 const {FEED_CYCLES,FEED_CYCLE_MS}=require('../out/renderer/skills');
 assert.equal(FEED_CYCLES,2);
 assert.equal(actionDuration('feed'),FEED_CYCLES*FEED_CYCLE_MS+200);
 assert.equal(actionDuration('climbing'),9600);
 assert.equal(actionDuration('waterplay'),10700);
});

test('Po opens on the second click and closes immediately on the third or a later single click',()=>{
 const {petPanelClick}=require('../out/renderer/skills');
 let opened=false,blocked=false;
 const click=(detail:number)=>{
   const r=petPanelClick(opened,detail,blocked);
   blocked=r.blocked;
   if(r.action==='open')opened=true;
   if(r.action==='close')opened=false;
   return r.action;
 };
 assert.equal(click(1),'none');
 assert.equal(click(2),'open');
 assert.equal(click(3),'close');
 assert.equal(click(4),'none');
 assert.equal(click(1),'none');
 assert.equal(click(2),'open');
 assert.equal(click(1),'close');
 assert.equal(click(2),'none');
 assert.equal(click(1),'none');
 assert.equal(click(2),'open');
});

test('new seated play and belly scratch clips preserve all original animations and last 7–10 seconds',()=>{
 const fs=require('node:fs');
 const previous=fs.readFileSync('models/po_animated_ik_longstep.glb');
 const active=fs.readFileSync('models/'+JSON.parse(fs.readFileSync('models/models.json','utf8')).panda);
 const glb=(bytes:Buffer)=>JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
 const old=glb(previous),next=glb(active);
 assert.deepEqual(next.animations.slice(0,old.animations.length),old.animations);
 const {actionDuration}=require('../out/renderer/skills');
 for(const [name,action] of [['PlayFeet','playfeet'],['ScratchBelly','scratchbelly']]){
  const clip=next.animations.find(a=>a.name===name);
  assert.ok(clip);
  const len=next.accessors[clip.samplers[0].input].max[0];
  assert.ok(len>=7&&len<=10);
  assert.equal(actionDuration(action),len*1000);
  assert.ok(PET_SKILLS.panda.includes(action));
 }
});

test('stable climb returns the root to the precise starting position and retains the existing seated clips',()=>{
 const fs=require('node:fs'),active=fs.readFileSync('models/'+JSON.parse(fs.readFileSync('models/models.json','utf8')).panda);
 const n=active.readUInt32LE(12),j=JSON.parse(active.subarray(20,20+n).toString());
 const prior=fs.readFileSync('models/po_animated_ik_longstep_seated.glb'),original=JSON.parse(prior.subarray(20,20+prior.readUInt32LE(12)).toString());
 assert.deepEqual(j.animations.slice(0,original.animations.length),original.animations);
 const a=j.animations.find(a=>a.name==='ClimbStable');
 assert.ok(a);
 const c=a.channels.find(c=>j.nodes[c.target.node].name==='root_02'&&c.target.path==='translation');
 const acc=j.accessors[a.samplers[c.sampler].output],view=j.bufferViews[acc.bufferView],offset=28+n+(view.byteOffset||0)+(acc.byteOffset||0);
 const at=i=>[0,1,2].map(k=>active.readFloatLE(offset+(i*3+k)*4));
 assert.deepEqual(at(0),at(acc.count-1));
 assert.ok(at(Math.floor(acc.count/2)).some((v,i)=>Math.abs(v-at(0)[i])>.01));
});

test('the new dizzy skeletal animation lasts at least three seconds and leaves previous clips unchanged',()=>{
 const fs=require('node:fs'),parse=(b:Buffer)=>JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
 const old=parse(fs.readFileSync('models/po_animated_ik_longstep_seated_climb.glb'));
 const next=parse(fs.readFileSync('models/'+JSON.parse(fs.readFileSync('models/models.json','utf8')).panda));
 assert.deepEqual(next.animations.slice(0,old.animations.length),old.animations);
 const clip=next.animations.find(a=>a.name==='Dizzy');
 assert.ok(clip);
 assert.ok(next.accessors[clip.samplers[0].input].max[0]>=3);
});
