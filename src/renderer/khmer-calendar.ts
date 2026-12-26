// Same pinned offline calendar engine as https://mptc.gov.kh/ប្រតិទិនចន្ទគតិ/
// MomentKH 3.0.3 (MIT); unchanged vendored engine and license in vendor/.
(() => {
 const engine=typeof module!=='undefined'&&module.exports?require('./vendor/momentkh.js'):(globalThis as any).momentkh;
 const saved=typeof module!=='undefined'&&module.exports?require('./vendor/khmer-calendar-years.js'):(globalThis as any).poCalendarYearData;
 const cambodia=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Phnom_Penh',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hourCycle:'h23'});
 let key=-1,answer:any=null;
 function poKhmerCalendar(date:Date){
   const minute=Math.floor(date.getTime()/60000);if(minute===key)return answer;
   key=minute;answer=null;if(!Number.isFinite(minute))return null;
   try{
     const parts=Object.fromEntries(cambodia.formatToParts(date).map(p=>[p.type,Number(p.value)]));
     const iso=[String(parts.year).padStart(4,'0'),String(parts.month).padStart(2,'0'),String(parts.day).padStart(2,'0')].join('-');
     const record=saved?.years?.[parts.year]?.[iso];
     // On a day when the traditional year changes at an exact hour, use the
     // local engine instead of a fixed midnight record. Future years also work offline.
     if(record&&!record.timeSensitive){const {timeSensitive,...result}=record;answer=result;return answer;}
     if(!engine)return null;
     const value=engine.fromGregorian(parts.year,parts.month,parts.day,parts.hour,parts.minute);
     const k=value.khmer;
     const nextDate=new Date(Date.UTC(parts.year,parts.month-1,parts.day+1));
     const next=engine.fromGregorian(nextDate.getUTCFullYear(),nextDate.getUTCMonth()+1,nextDate.getUTCDate()).khmer;
     answer={short:engine.format(value,'dN ខែm'),text:engine.format(value),solar:engine.format(value,'ថ្ងៃទីds ខែM ឆ្នាំc'),
       day:k.day,waxing:k.moonPhase===engine.MoonPhase.Waxing,month:k.monthName,year:k.beYear,
       darkMoon:k.moonPhase===engine.MoonPhase.Waning&&next.moonPhase===engine.MoonPhase.Waxing&&next.day===1};
   }catch{answer=null;}
   return answer;
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={poKhmerCalendar};
 else Object.assign(globalThis,{poKhmerCalendar});
})();
