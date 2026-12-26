// Local low-precision solar/lunar ephemeris for the decorative sky.
// Orbital model: Paul Schlyter, https://www.stjarnhimlen.se/comp/ppcomp.html
// The reference observer is Phnom Penh, Cambodia, not tracked GPS.
(() => {
 const DEG=Math.PI/180,TAU=Math.PI*2;
 const sin=(x:number)=>Math.sin(x*DEG),cos=(x:number)=>Math.cos(x*DEG);
 const wrap=(x:number)=>(x%360+360)%360;
 const signed=(x:number)=>wrap(x+180)-180;
 const cl=(x:number)=>Math.max(-1,Math.min(1,x));
 const DEFAULT_LAT=11.56,DEFAULT_LON=104.93;
 const calendar=typeof module!=='undefined'&&module.exports?require('./khmer-calendar.js').poKhmerCalendar:(globalThis as any).poKhmerCalendar;
 function kepler(m:number,e:number){
  const M=wrap(m)*DEG;let E=M;
  for(let i=0;i<5;i++)E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
  return E;
 }
 function equatorial(lon:number,lat:number,obliquity:number){
  const x=cos(lon)*cos(lat),y=sin(lon)*cos(lat),z=sin(lat);
  const yy=y*cos(obliquity)-z*sin(obliquity),zz=y*sin(obliquity)+z*cos(obliquity);
  return {ra:Math.atan2(yy,x)/DEG,dec:Math.atan2(zz,Math.hypot(x,yy))/DEG};
 }
 function horizontal(ra:number,dec:number,sidereal:number,lat:number){
  const H=signed(sidereal-ra);
  const altitude=Math.asin(cl(sin(lat)*sin(dec)+cos(lat)*cos(dec)*cos(H)))/DEG;
  const rise=Math.acos(cl(-Math.tan(lat*DEG)*Math.tan(dec*DEG)))/DEG;
  const x=(H+rise)/Math.max(1,2*rise);
  return {altitude,hourAngle:H,x:Math.max(0,Math.min(1,x))};
 }
 function skyCycle(date:Date,lat=DEFAULT_LAT,lon=DEFAULT_LON){
   const jd=date.getTime()/86400000+2440587.5,d=jd-2451543.5,ob=23.4393-3.563e-7*d;
   const ws=282.9404+4.70935e-5*d,ms=wrap(356.0470+.9856002585*d),es=.016709-1.151e-9*d;
   const E=kepler(ms,es),sLongitude=wrap(Math.atan2(Math.sqrt(1-es*es)*Math.sin(E),Math.cos(E)-es)/DEG+ws);
   const N=wrap(125.1228-.0529538083*d),wm=wrap(318.0634+.1643573223*d),mm=wrap(115.3654+13.0649929509*d),em=.0549,inclination=5.1454;
   const eMoon=kepler(mm,em),mx=60.2666*(Math.cos(eMoon)-em),my=60.2666*Math.sqrt(1-em*em)*Math.sin(eMoon);
   const a=Math.atan2(my,mx)/DEG+wm,dist=Math.hypot(mx,my);
   const ex=cos(N)*cos(a)-sin(N)*sin(a)*cos(inclination),ey=sin(N)*cos(a)+cos(N)*sin(a)*cos(inclination),ez=sin(a)*sin(inclination);
   let mLongitude=Math.atan2(ey,ex)/DEG,mLatitude=Math.atan2(ez,Math.hypot(ex,ey))/DEG;
   const sunMean=ms+ws,moonMean=mm+wm+N,D=moonMean-sunMean,F=moonMean-N;
   // Major lunar perturbations (degrees) improve real-date phase and rise/set estimates.
   mLongitude+=-1.274*sin(mm-2*D)+.658*sin(2*D)-.186*sin(ms)-.059*sin(2*mm-2*D)-.057*sin(mm-2*D+ms)+.053*sin(mm+2*D)+.046*sin(2*D-ms)+.041*sin(mm-ms)-.035*sin(D)-.031*sin(mm+ms)-.015*sin(2*F-2*D)+.011*sin(mm-4*D);
   mLatitude+=-.173*sin(F-2*D)-.055*sin(mm-F-2*D)-.046*sin(mm+F-2*D)+.033*sin(F+2*D)+.017*sin(2*mm+F);
   const distance=dist-.58*cos(mm-2*D)-.46*cos(2*D);
   const s=equatorial(sLongitude,0,ob),m=equatorial(mLongitude,mLatitude,ob);
   const lst=wrap(280.46061837+360.98564736629*(jd-2451545)+lon);
   const sun=horizontal(s.ra,s.dec,lst,lat),moon=horizontal(m.ra,m.dec,lst,lat);
   const alt=moon.altitude-Math.asin(1/distance)/DEG*cos(moon.altitude);
   const elongCos=cl(cos(sLongitude-mLongitude)*cos(mLatitude));
   const illuminated=(1-elongCos)/2,elongation=Math.acos(elongCos)/DEG;
   // Angle of the bright limb relative to the local upward direction.
   const pa=Math.atan2(cos(s.dec)*sin(s.ra-m.ra),sin(s.dec)*cos(m.dec)-cos(s.dec)*sin(m.dec)*cos(s.ra-m.ra));
   const parallactic=Math.atan2(sin(moon.hourAngle),Math.tan(lat*DEG)*cos(m.dec)-sin(m.dec)*cos(moon.hourAngle));
   const lunarDate=calendar?.(date);
   return {lunarDate,sun:{...sun,visible:sun.altitude>-.833},
     moon:{...moon,altitude:alt,visible:sun.altitude<-.833&&alt>0&&elongation>=10&&!lunarDate?.darkMoon,illuminated,waxing:wrap(mLongitude-sLongitude)<180,brightAngle:pa-parallactic-Math.PI/2,distance},
     night:sun.altitude<-.833};
 }
 if(typeof module!=='undefined')module.exports={skyCycle};
 else Object.assign(window,{skyCycle});
})();
