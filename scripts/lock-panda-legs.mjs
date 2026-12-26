// Build symmetrical, planted-leg trajectories using a two-bone IK solve.
// Retain the user-approved mesh, materials and every non-locomotion clip.
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const [source,target]=process.argv.slice(2);
if(!source||!target||source===target||fs.existsSync(target))throw Error('Use a distinct, new output path');
const raw=fs.readFileSync(source),jsonLength=raw.readUInt32LE(12);
const json=JSON.parse(raw.subarray(20,20+jsonLength));
let bin=Buffer.from(raw.subarray(28+jsonLength,28+jsonLength+raw.readUInt32LE(20+jsonLength)));
const {scene,animations}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
scene.updateMatrixWorld(true);
const get=name=>{const node=scene.getObjectByName(name);if(!node)throw Error('Missing joint '+name);return node;};
const root=get('root_02'),pelvis=get('pelvis_05');
const restRoot=root.getWorldPosition(new T.Vector3()),restPelvis=pelvis.quaternion.clone();
const legs=[
 ['thigh_l_0200','calf_l_0201','foot_l_0204','Toe_L_0206'],
 ['thigh_r_0214','calf_r_0215','foot_r_0219','Toe_R_0221']
].map(names=>{
 const [hip,knee,ankle,toe]=names.map(get);
 const h=hip.getWorldPosition(new T.Vector3()),k=knee.getWorldPosition(new T.Vector3()),a=ankle.getWorldPosition(new T.Vector3());
 return {hip,knee,ankle,toe,upper:h.distanceTo(k),lower:k.distanceTo(a),rest:a,footRotation:ankle.getWorldQuaternion(new T.Quaternion())};
});
const mixer=new T.AnimationMixer(scene);
const v=(node)=>node.getWorldPosition(new T.Vector3());
function aim(bone,child,target){
 scene.updateMatrixWorld(true);
 const from=v(child).sub(v(bone)).normalize(),to=target.clone().sub(v(bone)).normalize();
 const world=bone.getWorldQuaternion(new T.Quaternion()).premultiply(new T.Quaternion().setFromUnitVectors(from,to));
 bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world)).normalize();
 scene.updateMatrixWorld(true);
}
function solve(leg,target){
 const h=v(leg.hip),dir=target.clone().sub(h),distance=dir.length();
 if(distance>=leg.upper+leg.lower-.0005)dir.setLength(leg.upper+leg.lower-.0005);
 const d=dir.length();dir.normalize();
 const along=(leg.upper**2-leg.lower**2+d*d)/(2*d);
 const bend=Math.sqrt(Math.max(0,leg.upper**2-along**2));
 const forward=new T.Vector3(0,0,1).addScaledVector(dir,-dir.z).normalize();
 const k=h.clone().addScaledVector(dir,along).addScaledVector(forward,bend);
 const reach=h.clone().addScaledVector(dir,d);
 aim(leg.hip,leg.knee,k);aim(leg.knee,leg.ankle,reach);
 leg.ankle.quaternion.copy(leg.ankle.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(leg.footRotation)).normalize();
 scene.updateMatrixWorld(true);
 return v(leg.ankle).distanceTo(target);
}
function append(values,type){
 const stride={SCALAR:1,VEC3:3,VEC4:4}[type],data=Buffer.alloc(values.length*4);
 values.forEach((x,i)=>data.writeFloatLE(x,i*4));
 const pad=(4-bin.length%4)%4;bin=Buffer.concat([bin,Buffer.alloc(pad)]);
 const bv=json.bufferViews.length;json.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:data.length});
 bin=Buffer.concat([bin,data]);const acc=json.accessors.length;
 json.accessors.push({bufferView:bv,componentType:5126,count:values.length/stride,type,...(type==='SCALAR'?{min:[0],max:[values.at(-1)]}:{})});
 return acc;
}
for(const name of ['Walk','Run','Sprint']){
 const clip=animations.find(a=>a.name===name),entry=json.animations.find(a=>a.name===name);
 mixer.stopAllAction();mixer.clipAction(clip).play();
 const frames=Math.ceil(clip.duration*40)+1;
 const values=new Map(),times=[],nodes=[root,pelvis,...legs.flatMap(l=>[l.hip,l.knee,l.ankle])];
 for(const node of nodes)values.set(node,[]);
 const stride=name==='Walk'?.129:name==='Run'?.15:.16,lift=name==='Walk'?.047:name==='Run'?.062:.074;
 const lowering=name==='Walk'?.033:name==='Run'?.055:.066, toeHeights=[[],[]];
 let maxError=0;
 for(let i=0;i<frames;i++){
  const u=i/(frames-1),t=u*clip.duration;times.push(t);mixer.setTime(t);
  // Keep height and pelvis symmetrical rather than rocking over one short leg.
  scene.updateMatrixWorld(true);
  // Preserve the root's authored original orientation; only alter its translation.
  root.position.copy(root.parent.worldToLocal(restRoot.clone().add(new T.Vector3(0,-lowering,0))));
  pelvis.quaternion.copy(restPelvis);scene.updateMatrixWorld(true);
  legs.forEach((leg,index)=>{
    const p=(u+index*.5)%1,stance=p<.5,q=stance?p*2:(p-.5)*2,smooth=q*q*(3-2*q);
    const z=stance?stride*(1-2*q):stride*(-1+2*smooth);
    const up=stance?0:lift*Math.sin(Math.PI*q)**2;
    const target=leg.rest.clone().add(new T.Vector3(0,up,z));
    maxError=Math.max(maxError,solve(leg,target));
    toeHeights[index].push({phase:p,y:v(leg.toe).y});
  });
  for(const node of nodes){
   const out=values.get(node);
   if(node===root){out.push(...node.position.toArray());continue;}
   const q=node.quaternion.clone(); if(out.length&&q.dot(new T.Quaternion().fromArray(out,out.length-4))<0)q.set(-q.x,-q.y,-q.z,-q.w);out.push(...q.toArray());
  }
 }
 const input=append(times,'SCALAR');
 for(const node of nodes){
  const index=json.nodes.findIndex(n=>n.name===node.name),path=node===root?'translation':'rotation';
  const ch=entry.channels.find(c=>c.target.node===index&&c.target.path===path);if(!ch)throw Error('No gait track '+node.name);
  const sampler=entry.samplers[ch.sampler];sampler.input=input;sampler.output=append(values.get(node),node===root?'VEC3':'VEC4');sampler.interpolation='LINEAR';
 }
 const ranges=toeHeights.map(list=>{const planted=list.filter(x=>x.phase<.5).map(x=>x.y);return [Math.min(...planted),Math.max(...planted)];});
 console.log(name,'max ankle error:',maxError.toFixed(5),'planted height:',JSON.stringify(ranges));
 if(maxError>.025||ranges.some(([min,max])=>max-min>.025))throw Error('Gait did not hold contact: '+name);
}
json.buffers[0].byteLength=bin.length;
const body=Buffer.from(JSON.stringify(json)),padded=Buffer.concat([body,Buffer.alloc((4-body.length%4)%4,32)]),header=Buffer.alloc(20),bh=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(20+padded.length+8+bin.length,8);header.writeUInt32LE(padded.length,12);header.write('JSON',16);bh.writeUInt32LE(bin.length);bh.write('BIN\0',4);
fs.writeFileSync(target,Buffer.concat([header,padded,bh,bin]));
console.log('Saved',json.animations.length,'clips');
