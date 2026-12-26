// Append two seated gestures to the approved Panda GLB. Existing clips are untouched.
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const [source,target]=process.argv.slice(2);
if(!source||!target||source===target||fs.existsSync(target))throw Error('Specify a new destination GLB.');
const raw=fs.readFileSync(source),n=raw.readUInt32LE(12),json=JSON.parse(raw.subarray(20,20+n));
let bin=Buffer.from(raw.subarray(28+n,28+n+raw.readUInt32LE(20+n)));
const {scene,animations}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
const seat=animations.find(a=>a.name==='Sit');
const originalSeat=json.animations.find(a=>a.name==='Sit');
const mixer=new T.AnimationMixer(scene);
mixer.clipAction(seat).play();
const get=name=>{const o=scene.getObjectByName(name);if(!o)throw Error('Missing bone '+name);return o;};
const v=o=>o.getWorldPosition(new T.Vector3());
const xaxis=new T.Vector3(1,0,0),zaxis=new T.Vector3(0,0,1);
const sides=[
 {sign:1,upper:get('upperarm_l_060'),lower:get('lowerarm_l_069'),hand:get('hand_l_070'),palm:get('hand_attach_l_0102'),thigh:get('thigh_l_0200'),foot:get('foot_l_0204'),toe:get('Toe_L_0206')},
 {sign:-1,upper:get('upperarm_r_0122'),lower:get('lowerarm_r_0131'),hand:get('hand_r_0138'),palm:get('hand_attach_r_0175'),thigh:get('thigh_r_0214'),foot:get('foot_r_0219'),toe:get('Toe_R_0221')}
];
const spine=get('spine_03_08'),chest=get('spine_05_010'),head=get('head_00');
const smooth=n=>{const x=Math.max(0,Math.min(1,n));return x*x*(3-2*x);};
const envelope=(t,a,b,c,d)=>smooth((t-a)/(b-a))*smooth((d-t)/(d-c));
function rotateWorld(bone,axis,deg){
 if(Math.abs(deg)<1e-8)return;
 const parent=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
 const localAxis=axis.clone().applyQuaternion(parent).normalize();
 bone.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(localAxis,T.MathUtils.degToRad(deg))).normalize();
 scene.updateMatrixWorld(true);
}
function aim(bone,child,target){
 const from=v(child).sub(v(bone)).normalize(),to=target.clone().sub(v(bone)).normalize();
 const q=bone.getWorldQuaternion(new T.Quaternion()).premultiply(new T.Quaternion().setFromUnitVectors(from,to));
 bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q)).normalize();
 scene.updateMatrixWorld(true);
}
function reach(side,palmTarget,weight){
 if(weight<1e-5)return 0;
 const start=[side.upper,side.lower,side.hand].map(b=>b.quaternion.clone());
 const origin=v(side.upper),e=v(side.lower),hand=v(side.hand),palm=v(side.palm);
 const l1=origin.distanceTo(e),l2=e.distanceTo(hand),palmLength=hand.distanceTo(palm);
 // Put the wrist slightly back toward the shoulder so the actual paw contacts the surface.
 const wrist=palmTarget.clone().addScaledVector(origin.clone().sub(palmTarget).normalize(),palmLength);
 let direction=wrist.clone().sub(origin);
 const distance=Math.min(l1+l2-.008,Math.max(.04,direction.length()));direction.normalize();
 const along=(l1*l1-l2*l2+distance*distance)/(2*distance);
 const bend=Math.sqrt(Math.max(0,l1*l1-along*along));
 // The elbows bend outward, not into the belly or through the opposite limb.
 const outward=new T.Vector3(side.sign,.08,-.09);outward.addScaledVector(direction,-outward.dot(direction)).normalize();
 const elbow=origin.clone().addScaledVector(direction,along).addScaledVector(outward,bend);
 const goal=origin.clone().addScaledVector(direction,distance);
 aim(side.upper,side.lower,elbow);aim(side.lower,side.hand,goal);aim(side.hand,side.palm,palmTarget);
 const error=v(side.palm).distanceTo(palmTarget);
 [side.upper,side.lower,side.hand].forEach((b,i)=>b.quaternion.copy(start[i].slerp(b.quaternion,weight)).normalize());
 scene.updateMatrixWorld(true);
 return error;
}
const meshes=[];scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
function bellyFront(x,y){
 let front=-Infinity;
 for(const mesh of meshes){
  const points=mesh.geometry.attributes.position;
  for(let i=0;i<points.count;i++){
   const p=mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld);
   if(Math.abs(p.x-x)<.065&&Math.abs(p.y-y)<.05&&p.z<.68)front=Math.max(front,p.z);
  }
 }
 return Number.isFinite(front)?front:.35;
}
function append(values,type){
 const stride={SCALAR:1,VEC3:3,VEC4:4}[type],b=Buffer.alloc(values.length*4);
 values.forEach((x,i)=>b.writeFloatLE(x,i*4));
 const pad=(4-bin.length%4)%4;bin=Buffer.concat([bin,Buffer.alloc(pad)]);
 const view=json.bufferViews.length;json.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:b.length});
 bin=Buffer.concat([bin,b]);const id=json.accessors.length;
 json.accessors.push({bufferView:view,componentType:5126,count:values.length/stride,type,...(type==='SCALAR'?{min:[0],max:[values.at(-1)]}:{})});
 return id;
}
const durations={PlayFeet:9,ScratchBelly:8.5};
for(const [name,duration] of Object.entries(durations)){
 const frames=Math.round(duration*24)+1,times=[],channels=[],samplers=[];
 const sources=originalSeat.channels.map(c=>{
  const o=get(json.nodes[c.target.node].name),property={rotation:'quaternion',translation:'position',scale:'scale'}[c.target.path];
  const track=seat.tracks.find(t=>t.name===o.name+'.'+property);if(!track)throw Error('Missing base track '+o.name);
  return {target:c.target,o,property,type:property==='quaternion'?'VEC4':'VEC3',values:[],interpolant:track.createInterpolant()};
 });
 let maxFullContactError=0,footLiftMax=0;
 const surfaceSamples=[];
 for(let i=0;i<frames;i++){
  const t=i/(frames-1)*duration;times.push(t);
  for(const tr of sources)tr.o[tr.property].fromArray(tr.interpolant.evaluate(t%seat.duration));
  scene.updateMatrixWorld(true);
  if(name==='PlayFeet'){
   const L=envelope(t,.35,1.35,3.7,4.35),R=envelope(t,4.1,5.0,7.55,8.45),lean=Math.max(L,R);
   rotateWorld(spine,xaxis,25*lean);rotateWorld(chest,xaxis,12*lean);
   rotateWorld(head,xaxis,12*lean);
   sides.forEach((s,k)=>{
    const w=k?R:L;
    if(w<1e-5)return;
    const before=v(s.toe).y;
    rotateWorld(s.thigh,xaxis,-44*w+4*w*Math.sin(t*6.0));
    rotateWorld(s.foot,xaxis,-7*w*Math.sin(t*7.5));
    footLiftMax=Math.max(footLiftMax,v(s.toe).y-before);
   });
   sides.forEach((s,k)=>{
    const w=k?R:L;if(w<1e-5)return;
    const toe=v(s.toe),target=toe.clone().add(new T.Vector3(-s.sign*.018,.065+.022*Math.sin(t*7.2),-.018));
    const e=reach(s,target,w);if(w>.99)maxFullContactError=Math.max(maxFullContactError,e);
   });
  }else{
   const w=envelope(t,.4,1.25,7.3,8.3);
   rotateWorld(spine,xaxis,12*w);rotateWorld(chest,xaxis,5*w);rotateWorld(head,xaxis,7*w);
   // Alternate gently between a loose circular rub and short repeated strokes.
   const phase=t*5.15, targetX=.165+.045*Math.cos(phase),targetY=.47+.07*Math.sin(phase);
   const front=bellyFront(targetX,targetY);
   const e=reach(sides[0],new T.Vector3(targetX,targetY,front+.03),w);
   if(w>.99){maxFullContactError=Math.max(maxFullContactError,e);surfaceSamples.push(front);}
  }
  for(const tr of sources){
   const value=tr.o[tr.property].clone();
   if(tr.property==='quaternion'&&tr.values.length&&value.dot(new T.Quaternion().fromArray(tr.values,tr.values.length-4))<0)value.set(-value.x,-value.y,-value.z,-value.w);
   tr.values.push(...value.toArray());
  }
 }
 const input=append(times,'SCALAR');
 for(const tr of sources){const id=samplers.length;samplers.push({input,output:append(tr.values,tr.type),interpolation:'LINEAR'});channels.push({sampler:id,target:tr.target});}
 json.animations.push({name,samplers,channels});
 console.log(name,'seconds',duration,'max palm contact error',maxFullContactError.toFixed(3),'foot lift',footLiftMax.toFixed(3),'belly front range',surfaceSamples.length?[Math.min(...surfaceSamples),Math.max(...surfaceSamples)]:[]);
 if(maxFullContactError>.12)throw Error('Hand does not reach target: '+name);
 if(name==='PlayFeet'&&footLiftMax<.15)throw Error('Foot does not lift');
}
json.buffers[0].byteLength=bin.length;
const body=Buffer.from(JSON.stringify(json)),padded=Buffer.concat([body,Buffer.alloc((4-body.length%4)%4,32)]),header=Buffer.alloc(20),bh=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(20+padded.length+8+bin.length,8);header.writeUInt32LE(padded.length,12);header.write('JSON',16);bh.writeUInt32LE(bin.length,0);bh.write('BIN\0',4);
fs.writeFileSync(target,Buffer.concat([header,padded,bh,bin]));
console.log('Saved',json.animations.length,'clips');
