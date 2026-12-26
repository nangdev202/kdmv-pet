import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import fs from 'node:fs';
test('restoring raw mixer quaternion before a held track prevents cumulative head rotation',()=>{
 const src=fs.readFileSync(new URL('../src/renderer/pet3d.ts',import.meta.url),'utf8');
 assert.ok(src.indexOf('model.head.quaternion.copy(model.headBase)')<src.indexOf('const next = model.clips[state]'));
 assert.ok(src.indexOf('model.headBase??=new THREE.Quaternion()')<src.indexOf('model.head.quaternion.premultiply'));
 const root=new THREE.Group(),head=new THREE.Bone();head.name='head';root.add(head);
 const identity=new THREE.Quaternion(),offset=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-.21);
 const clip=new THREE.AnimationClip('held',1,[new THREE.QuaternionKeyframeTrack('head.quaternion',[0,1],[...identity.toArray(),...identity.toArray()])]);
 const mixer=new THREE.AnimationMixer(root);mixer.clipAction(clip).play();mixer.update(0);
 const base=head.quaternion.clone();
 for(let i=0;i<600;i++){
  head.quaternion.copy(base);mixer.update(1/60);base.copy(head.quaternion);head.quaternion.premultiply(offset);
  assert.ok(head.quaternion.angleTo(offset)<.00001);
 }
});

test('passive sleepiness uses seated rest rather than the deeply bowed Sad clip',()=>{
 const src=fs.readFileSync(new URL('../src/renderer/pet3d.ts',import.meta.url),'utf8');
 assert.ok(src.includes("has('sad','hungry','bored') ? 'sad'"));
 assert.ok(src.includes("has('sleepy') && !has('talking','attentive') && !walking && !running) state='sit'"));
});
