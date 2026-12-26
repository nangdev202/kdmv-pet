// Side-view 2D skeletal gallop. Angles are absolute, clockwise from vertical.
// Each leg has an upper limb, forearm/shin, pastern and hoof: fixed-length
// pieces, with clear elbow/stifle and carpus/hock articulation.
(() => {
 const tau=Math.PI*2;
 const period=1.16;
 function blend(frames:number[][],p:number){
   const i=(p-Math.floor(p))*frames.length,n=Math.floor(i),u=i-n;
   const a=frames[(n+frames.length-1)%frames.length],b=frames[n],
     c=frames[(n+1)%frames.length],d=frames[(n+2)%frames.length];
   // Cyclic Catmull–Rom: continuous velocity through the contact and swing poses.
   return b.map((v,j)=>.5*((2*v)+(-a[j]+c[j])*u+(2*a[j]-5*v+4*c[j]-d[j])*u*u+(-a[j]+3*v-3*c[j]+d[j])*u*u*u));
 }
 // Reach, contact, load, push, trail, fold, tuck, extension.
 // Fore carpus folds backwards; the hind stifle is forward of the hock.
 const fore=[
   [.68,.52,.35],[.39,.34,.17],[.03,.20,-.04],[-.37,-.22,-.28],
   [-.75,-.62,-.55],[-.87,-.96,-1.35],[-.22,-1.24,-2.32],[.55,-.48,-1.38],
   [.82,.14,-.27],[.75,.49,.25]
 ];
 const hind=[
   [1.12,-.43,.60],[.95,-.54,.43],[.65,-.42,.08],[.23,-.35,-.12],
   [-.30,-.48,-.35],[-.78,-.66,-.60],[-.13,-1.16,.50],[.78,-1.38,1.25],
   [1.28,-1.03,1.02],[1.30,-.57,.78]
 ];
 const extend=(x:number,y:number,length:number,angle:number)=>({x:x+length*Math.sin(angle),y:y+length*Math.cos(angle)});
 function reindeerGait(seconds:number,index=0){
   const p=seconds/period-index*.15,phase=p*tau;
   // Two suspension moments with gentle opposing chest/hip elevation.
   const bob=-3.8*Math.sin(phase-.52)-1.1*Math.sin(2*phase+.1);
   const pitch=.14*Math.sin(phase+.75),head=-.10*Math.sin(phase+.25);
   const legs=[0,1,2,3].map(j=>{
     const back=j<2,far=j%2===0,offset=(back?.48:0)+(far?.12:0);
     const [upper,middle,lower]=blend(back?hind:fore,p+offset);
     const hx=(back?-13:12)+(far?-1.5:.6),hy=back?2:3;
     const knee=extend(hx,hy,10,upper);
     const hock=extend(knee.x,knee.y,11,middle);
     const hoof=extend(hock.x,hock.y,8,lower);
     return {back,far,hx,hy,knee,hock,hoof,hoofAngle:lower,upper,middle,lower};
   });
   return {bob,pitch,head,tail:.27*Math.sin(phase+.7),neck:.04*Math.sin(phase-.5),legs};
 }
 // The sleigh follows the team's earlier vertical/pitch movement, with a
 // gentle suspension delay. The rider is attached at the seat, not to the sky.
 const rotateAt=(x:number,y:number,px:number,py:number,angle:number)=>{
   const dx=x-px,dy=y-py,c=Math.cos(angle),s=Math.sin(angle);
   return {x:px+dx*c-dy*s,y:py+dx*s+dy*c};
 };
 function sleighGait(seconds:number){
   const team=[0,1,2].map(i=>reindeerGait(seconds-.16,i));
   const avg=team.reduce((v,d)=>v+d.bob,0)/team.length;
   const pitchAvg=team.reduce((v,d)=>v+d.pitch,0)/team.length;
   const phase=(seconds-.16)*tau/period;
   const bob=1.10*avg,pitch=.53*pitchAvg+.012*Math.sin(phase),surge=1.45*Math.sin(phase-.4);
   const torso=-.67*pitch+.029*Math.sin(phase-.6),head=.055*Math.sin(phase-.95)-.32*torso;
   const wrist={x:74+1.25*Math.sin(phase+.2),y:-5+1.8*Math.sin(phase-.15)};
   const handLocal=rotateAt(wrist.x,wrist.y,52,4,torso);
   const inWorld=(x:number,y:number)=>{const p=rotateAt(x,y,43,14,pitch);return {x:p.x+surge,y:p.y+bob};};
   return {bob,pitch,surge,torso,head,wrist,handWorld:inWorld(handLocal.x,handLocal.y),
     towWorld:inWorld(84,8),sackTilt:.055*Math.sin(phase-.7),hatFlex:1.7*Math.sin(phase-1.1)};
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={reindeerGait,sleighGait,period};
 else Object.assign(globalThis,{reindeerGait,sleighGait});
})();
