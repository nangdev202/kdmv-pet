// Generate complete local calendar years from the exact version used by MPTC.
// No HTTP calls, credentials or network dependency. Only the MIT-licensed engine.
const fs=require('node:fs'),path=require('node:path');
const engine=require('../src/renderer/vendor/momentkh.js');
const years=[...new Set([2026,2027,Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Phnom_Penh',year:'numeric'}).format(new Date()))])];
years.push(Math.max(...years)+1);
const all={source:'https://mptc.gov.kh/ប្រតិទិនចន្ទគតិ/',engine:'MomentKH 3.0.3',timezone:'Asia/Phnom_Penh',years:{}};
for(const year of [...new Set(years)].sort()){
 const records={};let date=new Date(Date.UTC(year,0,1));
 while(date.getUTCFullYear()===year){
   const y=date.getUTCFullYear(),m=date.getUTCMonth()+1,d=date.getUTCDate();
   const at=engine.fromGregorian(y,m,d),end=engine.fromGregorian(y,m,d,23,59,59);
   const k=at.khmer,following=new Date(date.getTime()+86400000);
   const next=engine.fromGregorian(following.getUTCFullYear(),following.getUTCMonth()+1,following.getUTCDate()).khmer;
   records[date.toISOString().slice(0,10)]={short:engine.format(at,'dN ខែm'),text:engine.format(at),solar:engine.format(at,'ថ្ងៃទីds ខែM ឆ្នាំc'),
      day:k.day,waxing:k.moonPhase===engine.MoonPhase.Waxing,month:k.monthName,year:k.beYear,
      darkMoon:k.moonPhase===engine.MoonPhase.Waning&&next.moonPhase===engine.MoonPhase.Waxing&&next.day===1,
      timeSensitive:engine.format(at)!==engine.format(end)};
   date=following;
 }
 all.years[year]=records;
 console.log(year,Object.keys(records).length,'days');
}
const js='// Generated offline from MomentKH 3.0.3. Do not edit manually.\n'+
 '((data)=>{if(typeof module!==\'undefined\'&&module.exports)module.exports=data;else globalThis.poCalendarYearData=data;})('+JSON.stringify(all)+');\n';
fs.writeFileSync(path.resolve(__dirname,'../src/renderer/vendor/khmer-calendar-years.js'),js);
