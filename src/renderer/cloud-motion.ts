// Convert meteorological FROM direction into a slow TO direction on the
// screen (north at the top, east at the right). Cloud speed is illustrative.
(() => {
 function cloudWindVector(direction:number|null,speed:number|null){
   if(direction===null||speed===null||!Number.isFinite(direction)||!Number.isFinite(speed)||speed<0||direction<0||direction>360)return {x:0,y:0};
   const rad=direction*Math.PI/180,points=Math.min(8,speed*.25);
   return {x:-Math.sin(rad)*points,y:Math.cos(rad)*points};
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={cloudWindVector};
 else Object.assign(globalThis,{cloudWindVector});
})();
