// Reuse the measured, planted ascent, then step back down to the original spot.
// Appending a new motion preserves every existing clip and the approved mesh.
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const [source,target]=process.argv.slice(2);
if(!source||!target||source===target||fs.existsSync(target))throw Error('Use a new destination GLB');
const raw=fs.readFileSync(source),n=raw.readUInt32LE(12),json=JSON.parse(raw.subarray(20,20+n));
let bin=Buffer.from(raw.subarray(28+n,28+n+raw.readUInt32LE(20+n)));
const {scene,animations}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
const old=animations.find(a=>a.name==='Climb'),entry=json.animations.find(a=>a.name==='Climb');
const ascent=3.65,hold=2,duration=2*ascent+hold,oldTop=2.9;
const frames=Math.round(duration*40)+1,times=Array.from({length:frames},(_,i)=>duration*i/(frames-1));
const phase=t=>t<=ascent?t/ascent*oldTop:t<=ascent+hold?oldTop:(duration-t)/ascent*oldTop;
function append(values,type){
 const stride={SCALAR:1,VEC3:3,VEC4:4}[type],data=Buffer.alloc(values.length*4);
 values.forEach((x,i)=>data.writeFloatLE(x,i*4));
 const pad=(4-bin.length%4)%4;bin=Buffer.concat([bin,Buffer.alloc(pad)]);
 const view=json.bufferViews.length;json.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:data.length});
 bin=Buffer.concat([bin,data]);const id=json.accessors.length;
 json.accessors.push({bufferView:view,componentType:5126,count:values.length/stride,type,...(type==='SCALAR'?{min:[0],max:[values.at(-1)]}:{})});return id;
}
const input=append(times,'SCALAR'),channels=[],samplers=[],tracks=[];
for(const c of entry.channels){
 const node=json.nodes[c.target.node],prop={rotation:'quaternion',translation:'position',scale:'scale'}[c.target.path];
 const track=old.tracks.find(t=>t.name===node.name+'.'+prop);if(!track)throw Error('Missing '+node.name);
 const interpolant=track.createInterpolant(),values=[];
 times.forEach(t=>values.push(...interpolant.evaluate(phase(t))));
 const type=prop==='quaternion'?'VEC4':'VEC3';
 samplers.push({input,output:append(values,type),interpolation:'LINEAR'});
 channels.push({sampler:samplers.length-1,target:c.target});
 tracks.push(prop==='quaternion'?new T.QuaternionKeyframeTrack(track.name,times,values):new T.VectorKeyframeTrack(track.name,times,values));
}
const stable=new T.AnimationClip('ClimbStable',duration,tracks);
const mixer=new T.AnimationMixer(scene),a=mixer.clipAction(stable);
a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true;a.play();
const get=n=>scene.getObjectByName(n).getWorldPosition(new T.Vector3());
function sample(t){mixer.setTime(t);scene.updateMatrixWorld(true);return {root:get('root_02'),left:get('Toe_L_0206'),right:get('Toe_R_0221')};}
const first=sample(0),top=sample(ascent),last=sample(duration);
function drift(which,start,end){
 const ref=sample(start)[which];let worst=0;
 for(let t=start;t<=end;t+=.025)worst=Math.max(worst,ref.distanceTo(sample(t)[which]));
 return worst;
}
const measurements={
 returnRoot:first.root.distanceTo(last.root),
 returnLeft:first.left.distanceTo(last.left),
 returnRight:first.right.distanceTo(last.right),
 rightGround:drift('right',0,1.55/oldTop*ascent),
 leftTop:drift('left',1.55/oldTop*ascent,duration-1.55/oldTop*ascent),
 rightTop:drift('right',ascent,ascent+hold),
 leftTopY:top.left.y,rightTopY:top.right.y
};
console.log('Climb contact meters',measurements);
if(measurements.returnRoot>.001||measurements.returnLeft>.001||measurements.returnRight>.001||measurements.rightGround>.025||measurements.leftTop>.025||measurements.rightTop>.025)throw Error('Climb contact failed');
json.animations.push({name:'ClimbStable',samplers,channels});
json.buffers[0].byteLength=bin.length;
const body=Buffer.from(JSON.stringify(json)),padded=Buffer.concat([body,Buffer.alloc((4-body.length%4)%4,32)]),header=Buffer.alloc(20),bh=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(20+padded.length+8+bin.length,8);header.writeUInt32LE(padded.length,12);header.write('JSON',16);bh.writeUInt32LE(bin.length,0);bh.write('BIN\0',4);
fs.writeFileSync(target,Buffer.concat([header,padded,bh,bin]));
console.log('Saved',json.animations.length,'clips');
