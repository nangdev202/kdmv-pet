// Append three distinct head gestures without modifying any original animation.
import fs from 'node:fs';
import * as T from 'three';
const [source,target]=process.argv.slice(2);
if(!source||!target||source===target||fs.existsSync(target))throw Error('Use an existing source GLB and a new target path.');
const original=fs.readFileSync(source),n=original.readUInt32LE(12),j=JSON.parse(original.subarray(20,20+n));
let bin=Buffer.from(original.subarray(28+n,28+n+original.readUInt32LE(20+n)));
const idle=j.animations.find(a=>a.name==='Idle');
const parents={};j.nodes.forEach((node,i)=>node.children?.forEach(c=>parents[c]=i));
const worldQ=i=>{if(i===undefined)return new T.Quaternion();const node=j.nodes[i];let q=new T.Quaternion();if(node.matrix)new T.Matrix4().fromArray(node.matrix).decompose(new T.Vector3(),q,new T.Vector3());else q.fromArray(node.rotation||[0,0,0,1]);return worldQ(parents[i]).multiply(q);};
const read=(accessor)=>{const a=j.accessors[accessor],v=j.bufferViews[a.bufferView],start=(v.byteOffset||0)+(a.byteOffset||0),size={SCALAR:1,VEC4:4}[a.type];if(a.componentType!==5126||!size)throw Error('Unexpected animation track');return Array.from({length:a.count*size},(_,i)=>bin.readFloatLE(start+i*4));};
function append(values){const pad=(4-bin.length%4)%4;bin=Buffer.concat([bin,Buffer.alloc(pad)]);const data=Buffer.alloc(values.length*4);values.forEach((v,i)=>data.writeFloatLE(v,i*4));const view=j.bufferViews.length;j.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:data.length});bin=Buffer.concat([bin,data]);const id=j.accessors.length;j.accessors.push({bufferView:view,componentType:5126,count:values.length/4,type:'VEC4'});return id;}
const gestures={
  Nod:(u)=>[12*Math.sin(4*Math.PI*u)*Math.sin(Math.PI*u)**2,0,0],
  ShakeHead:(u)=>[0,17*Math.sin(4*Math.PI*u)*Math.sin(Math.PI*u)**2,0],
  LookAround:(u)=>[-5*Math.sin(Math.PI*u),23*Math.sin(2*Math.PI*u)*Math.sin(Math.PI*u),4*Math.sin(2*Math.PI*u)]
};
for(const [name,curve] of Object.entries(gestures)){
 if(j.animations.some(a=>a.name===name))continue;
 const a=structuredClone(idle);a.name=name;
 for(const [joint,weight] of [['head_00',1],['neck_01_011',0.25]]){
  const node=j.nodes.findIndex(n=>n.name===joint),channel=a.channels.find(c=>c.target.node===node&&c.target.path==='rotation');
  if(!channel)throw Error('Missing Panda joint '+joint);
  const sampler=a.samplers[channel.sampler],times=read(sampler.input),old=read(sampler.output),out=[],inv=worldQ(parents[node]).invert();
  const axis=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)].map(v=>v.applyQuaternion(inv).normalize());
  let previous;
  times.forEach((t,i)=>{const u=t/times.at(-1),degrees=curve(u),q=new T.Quaternion();for(let k=0;k<3;k++)q.multiply(new T.Quaternion().setFromAxisAngle(axis[k],T.MathUtils.degToRad(degrees[k]*weight)));q.multiply(new T.Quaternion().fromArray(old,i*4)).normalize();if(previous&&previous.dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w);previous=q.clone();out.push(...q.toArray());});
  sampler.output=append(out);
 }
 j.animations.push(a);
}
j.buffers[0].byteLength=bin.length;
const json=Buffer.from(JSON.stringify(j)), padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]),h=Buffer.alloc(20),bh=Buffer.alloc(8);
h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(20+padded.length+8+bin.length,8);h.writeUInt32LE(padded.length,12);h.write('JSON',16);bh.writeUInt32LE(bin.length);bh.write('BIN\0',4);fs.writeFileSync(target,Buffer.concat([h,padded,bh,bin]));
console.log(j.animations.length+' Panda animations:',j.animations.map(a=>a.name).join(', '));
