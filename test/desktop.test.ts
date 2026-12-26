const test = require('node:test');
const assert = require('node:assert');
const { createDesktop, BASE_WIDTH, BASE_HEIGHT } = require('../out/desktop');

const AREA = { x: 0, y: 25, width: 1440, height: 875 };
const FLOOR = AREA.y + AREA.height - BASE_HEIGHT;

function setup(extra: any = {}, random = () => 0.5) {
  const data: any = { kind: 'panda', threeD: false, size: 1, activity: 'calm', walking: false, follow: false, stayPut: true, perch: null, stats: { energy: 100, fullness: 100 }, ...extra };
  const sent: any[] = [];
  let time = 0;
  const desktop = createDesktop({
    data: () => data, busy: () => false, areas: () => [AREA], move: () => {},
    send: (channel: string, payload: any) => sent.push([channel, payload]),
    save: () => {}, now: () => time, random,
  });
  desktop.start();
  const run = (ms: number, cursor = { x: 0, y: 0 }) => {
    for (let t = 0; t < ms; t += 16) { time += 16; desktop.frame(cursor); }
  };
  return { data, desktop, sent, run };
}

test('it starts near the bottom right corner', () => {
  assert.deepStrictEqual(setup().desktop.position(), { x: AREA.width - BASE_WIDTH - 40, y: FLOOR });
});

test('set down gently and high up, it stays there', () => {
  const { data, desktop, run } = setup();
  const from = desktop.position();
  desktop.dragStart({ x: from.x + 100, y: from.y + 100 });
  run(400, { x: 500, y: 200 });
  desktop.dragEnd({ x: 500, y: 200 });
  run(500);
  assert.deepStrictEqual(data.perch, { x: 400, y: 100 });
  assert.deepStrictEqual(desktop.position(), { x: 400, y: 100 });
});

test('flicked, it flies and comes to rest on the floor', () => {
  const { data, desktop, run } = setup();
  const from = desktop.position();
  desktop.dragStart({ x: from.x, y: from.y });
  for (let i = 0; i < 8; i++) run(16, { x: 800 - i * 40, y: 100 });
  desktop.dragEnd({ x: 480, y: 100 });
  run(6000);
  assert.strictEqual(data.perch, null);
  assert.strictEqual(desktop.position().y, FLOOR);
});

test('it walks on its own only when allowed', () => {
  const still = setup();
  still.run(20000);
  assert.ok(!still.sent.some(([channel, way]) => channel === 'walk' && way));
  const free = setup({ walking: true });
  const from = free.desktop.position().x;
  free.run(20000);
  assert.ok(free.desktop.position().x < from);
});

test('resizing keeps the feet and middle in place', () => {
  const { desktop } = setup();
  const before = desktop.position();
  const size = desktop.resize(0.8);
  const after = desktop.position();
  assert.ok(Math.abs(after.x + size.width / 2 - before.x - BASE_WIDTH / 2) <= 0.5);
  assert.strictEqual(after.y + size.height, before.y + BASE_HEIGHT);
});

test('Panda sometimes brisk-walks without changing the walking gait',()=>{
  const normal=setup({},()=>0.5),brisk=setup({},()=>0.1);
  normal.desktop.startMoving(false,true);brisk.desktop.startMoving(false,true);
  normal.run(3000);brisk.run(3000);
  assert.ok(Math.abs(brisk.desktop.motion().speed)>Math.abs(normal.desktop.motion().speed));
  assert.equal(brisk.desktop.moving(),'walk');
  assert.ok(Math.abs(brisk.desktop.motion().speed)<=33.01);
});


test('a new action cancels old flight and lands without continued movement',()=>{
  const {desktop,run}=setup();
  desktop.takeOff(5000);run(1000);
  assert.ok(desktop.position().y<FLOOR);
  desktop.cancelAction();
  const landing=desktop.position();
  assert.equal(landing.y,FLOOR);
  run(1000);
  assert.deepStrictEqual(desktop.position(),landing);
});
test('a new action cancels a prepared walk before the first step',()=>{
  const {desktop,run}=setup({threeD:true});
  desktop.startMoving(false);run(100);
  desktop.cancelAction();const stopped=desktop.position();
  run(3000);assert.deepStrictEqual(desktop.position(),stopped);
});


test('speaking freezes an active walk and resumes the same target after speech',()=>{
 const {desktop,run,sent}=setup({threeD:true});
 desktop.startMoving(false);run(2300);
 const before=desktop.position();desktop.pauseForSpeech(true);
 run(6000);assert.deepStrictEqual(desktop.position(),before);
 assert.equal(desktop.motion().speed,0);
 assert.deepStrictEqual(sent.at(-1),['walk',0]);
 desktop.pauseForSpeech(false);run(3000);
 assert.notDeepEqual(desktop.position(),before);
});
test('a spoken walking command waits until speaking finishes',()=>{
 const {desktop,run}=setup({threeD:true});
 desktop.pauseForSpeech(true);desktop.startMoving(false);
 const before=desktop.position();run(4000);assert.deepStrictEqual(desktop.position(),before);
 desktop.pauseForSpeech(false);run(3000);assert.notDeepEqual(desktop.position(),before);
});

test('outside clicks hide the panel, while clicks on its controls and non-click motion do not',()=>{
 const {outsidePanelPress}=require('../out/desktop');
 const box={left:30,right:310,top:20,bottom:240};
 assert.equal(outsidePanelPress({x:100,y:180},box,true),false);
 assert.equal(outsidePanelPress({x:30,y:240},box,true),false);
 assert.equal(outsidePanelPress({x:100,y:300},box,true),true);
 assert.equal(outsidePanelPress({x:-50,y:100},box,true),true);
 assert.equal(outsidePanelPress({x:-50,y:100},box,false),false);
});

test('opening double click cannot dismiss the panel; only a fresh press after release can',()=>{
 const {createPanelDismissal}=require('../out/desktop');
 const panel=createPanelDismissal();
 panel.open(0);
 assert.equal(panel.sample(40,true,22),false);
 assert.equal(panel.sample(100,false,22),false);
 assert.equal(panel.sample(250,true,23),false);
 assert.equal(panel.sample(350,false,23),false);
 assert.equal(panel.sample(500,false,23),false);
 assert.equal(panel.sample(550,false,24),true);
 assert.equal(panel.sample(600,false,24),false);
 panel.close();
 assert.equal(panel.sample(650,true,25),false);
 panel.open(700);
 assert.equal(panel.sample(1100,true,25),false);
 assert.equal(panel.sample(1150,false,25),false);
 assert.equal(panel.sample(1200,true,26),true);
});

test('a thrown Panda starts exactly one dizzy recovery when it settles, holds still for at least three seconds',()=>{
 const {LANDING_DIZZY_MS}=require('../out/desktop');
 const {desktop,run,sent,data}=setup({walking:true,follow:true});
 const from=desktop.position();desktop.dragStart(from);
 for(let i=0;i<8;i++)run(16,{x:800-i*40,y:100});
 desktop.dragEnd({x:480,y:100});
 assert.equal(desktop.airborne(),true);
 for(let n=0;n<500&&!desktop.recovering();n++)run(16,{x:20,y:200});
 assert.equal(desktop.position().y,FLOOR);
 assert.equal(desktop.airborne(),false);
 assert.equal(desktop.recovering(),true);
 const actions=sent.filter(([ch,p])=>ch==='manual-action'&&p.name==='dizzy');
 assert.equal(actions.length,1);assert.ok(actions[0][1].duration>=3000);
 const land=desktop.position();run(3000,{x:20,y:200});
 assert.deepEqual(desktop.position(),land);
 assert.equal(desktop.recovering(),true);
 run(LANDING_DIZZY_MS-3000+100,{x:20,y:200});
 assert.equal(desktop.recovering(),false);
 assert.equal(sent.filter(([ch,p])=>ch==='manual-action'&&p.name==='dizzy').length,1);
});
