// Analyze only Po's own generated voice PCM. No microphone or network needed.
(() => {
 function analyze(bytes:Uint8Array){
  if(bytes.length<44)return null;
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(d.getUint32(0)!==0x52494646||d.getUint32(8)!==0x57415645)return null;
  let at=12,rate=0,channels=0,pcm=false,start=-1,length=0;
  while(at+8<=bytes.length){
   const tag=d.getUint32(at),n=d.getUint32(at+4,true);
   if(n>bytes.length-at-8)break;
   if(tag===0x666d7420&&n>=16){pcm=d.getUint16(at+8,true)===1&&d.getUint16(at+22,true)===16;channels=d.getUint16(at+10,true);rate=d.getUint32(at+12,true);}
   if(tag===0x64617461){start=at+8;length=n;break;}
   at+=8+n+(n%2);
  }
  if(!pcm||start<0||!channels||rate<8000||rate>192000)return null;
  const frames=Math.floor(length/(channels*2)),step=Math.max(1,Math.round(rate*.045)),width=Math.max(1,Math.round(rate*.060));
  if(!frames)return null;
  const values:number[]=[];
  for(let f=0;f<frames;f+=step){
    let sum=0,count=0;const end=Math.min(frames,f+width);
    for(let i=f;i<end;i+=2){for(let c=0;c<channels;c++){const sample=d.getInt16(start+(i*channels+c)*2,true)/32768;sum+=sample*sample;count++;}}
    values.push(Math.sqrt(sum/Math.max(1,count)));
  }
  const sorted=values.filter(v=>v>.008).sort((a,b)=>a-b);
  const reference=Math.max(.035,sorted[Math.floor(sorted.length*.9)]||.035);
  return {step:step/rate,duration:frames/rate,levels:values.map(v=>Math.max(0,Math.min(1,(v-.008)/(reference*.9))))};
 }
 function sample(profile:ReturnType<typeof analyze>,time:number){
   if(!profile||time<0||time>=profile.duration)return 0;
   const frame=time/profile.step,i=Math.floor(frame),blend=frame-i;
   return (profile.levels[i]||0)*(1-blend)+(profile.levels[i+1]||0)*blend;
 }
 const api={analyze,sample};
 if(typeof module!=='undefined')module.exports=api;
 else (window as any).poLipSync=api;
})();
