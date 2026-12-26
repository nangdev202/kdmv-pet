// New stationary recovery animation; keep the previous 40 clips byte-for-byte.
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const [source,target]=process.argv.slice(2);
if(!source||!target||source===target||fs.existsSync(target))throw Error('Use a new output GLB.');
const raw=fs.readFileSync(source),n=raw.readUInt32LE(12),json=JSON.parse(raw.subarray(20,20+n));
let bin=Buffer.from(raw.subarray(28+n,28+n+raw.readUInt32LE(20+n)));
const {scene,animations}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
const idle=animations.find(a=>a.name==='Idle'),original=json.animations.find(a=>a.name==='Idle');
const duration=3.6,frames=109,times=Array.from({length:frames},(_,i)=>duration*i/(frames-1));
const get=n=>scene.getObjectByName(n);
const sources=original.channels.map(c=>{
 const o=get(json.nodes[c.target.node].name),property={rotation:'quaternion',translation:'position',scale:'scale'}[c.target.path];
 return {target:c.target,o,property,type:property==='quaternion'?'VEC4':'VEC3',interpolant:idle.tracks.find(t=>t.name===o.name+'.'+property).createInterpolant(),values:[]};
});
const axes=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)];
function turn(name,degrees){
 const o=get(name),inv=o.parent.getWorldQuaternion(new T.Quaternion()).invert(),q=new T.Quaternion();
 degrees.forEach((d,i)=>q.multiply(new T.Quaternion().setFromAxisAngle(axes[i].clone().applyQuaternion(inv),T.MathUtils.degToRad(d))));
 o.quaternion.premultiply(q).normalize();scene.updateMatrixWorld(true);
}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const feet=['Toe_L_0206','Toe_R_0221'].map(get);let reference=[],drift=0;
for(const t of times){
 for(const s of sources)s.o[s.property].fromArray(s.interpolant.evaluate(t%idle.duration));
 scene.updateMatrixWorld(true);
 // Steady base, a staggered upper-body sway and a gradually settling head.
 const fade=smooth(t/.23)*smooth((duration-t)/.6),p=t*2*Math.PI/1.06,w=Math.sin(p),c=Math.cos(p);
 turn('spine_03_08',[4*fade,0,11*w*fade]);
 turn('spine_05_010',[3*c*fade,5*w*fade,-4*w*fade]);
 turn('head_00',[8*c*fade,13*Math.sin(p-.55)*fade,14*Math.sin(p+.6)*fade]);
 turn('upperarm_l_060',[-7*fade,3*w*fade,13*fade+5*w*fade]);
 turn('upperarm_r_0122',[-7*fade,-3*w*fade,-13*fade+5*w*fade]);
 turn('lowerarm_l_069',[-10*fade,0,-5*c*fade]);
 turn('lowerarm_r_0131',[-10*fade,0,5*c*fade]);
 const now=feet.map(o=>o.getWorldPosition(new T.Vector3()));if(!reference.length)reference=now;
 drift=Math.max(drift,...now.map((v,i)=>v.distanceTo(reference[i])));
 for(const s of sources){const v=s.o[s.property].clone();if(s.property==='quaternion'&&s.values.length&&v.dot(new T.Quaternion().fromArray(s.values,s.values.length-4))<0)v.set(-v.x,-v.y,-v.z,-v.w);s.values.push(...v.toArray());}
}
if(drift>.02)throw Error('Dizzy feet drift '+drift);
function append(values,type){
 const stride={SCALAR:1,VEC3:3,VEC4:4}[type],data=Buffer.alloc(values.length*4);values.forEach((x,i)=>data.writeFloatLE(x,i*4));
 bin=Buffer.concat([bin,Buffer.alloc((4-bin.length%4)%4)]);
 const v=json.bufferViews.length;json.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:data.length});bin=Buffer.concat([bin,data]);
 const id=json.accessors.length;json.accessors.push({bufferView:v,componentType:5126,count:values.length/stride,type,...(type==='SCALAR'?{min:[0],max:[values.at(-1)]}:{})});return id;
}
const input=append(times,'SCALAR'),samplers=[],channels=[];
for(const s of sources){samplers.push({input,output:append(s.values,s.type),interpolation:'LINEAR'});channels.push({sampler:samplers.length-1,target:s.target});}
json.animations.push({name:'Dizzy',samplers,channels});json.buffers[0].byteLength=bin.length;
const body=Buffer.from(JSON.stringify(json)),padded=Buffer.concat([body,Buffer.alloc((4-body.length%4)%4,32)]),header=Buffer.alloc(20),bh=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(20+padded.length+8+bin.length,8);header.writeUInt32LE(padded.length,12);header.write('JSON',16);bh.writeUInt32LE(bin.length,0);bh.write('BIN\0',4);
fs.writeFileSync(target,Buffer.concat([header,padded,bh,bin]));
console.log('Dizzy:',duration,'seconds; maximum toe displacement:',drift,'; animations:',json.animations.length);
