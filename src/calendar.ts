// Local calendar: public dates are fixed; personal calendar reads require permission.
export type Event = {id:string; title:string; start:number; end:number; allDay:boolean};
const DAY=86400000;
export function fixedHoliday(now:Date):string|null {
  const key=(now.getMonth()+1)+'-'+now.getDate();
  return ({'1-1':"New Year's Day",'3-8':"International Women's Day",'5-1':"International Labour Day",'11-9':"Cambodian Independence Day",'12-25':"Christmas"})[key]||null;
}
export function cleanEvents(rows:unknown,now=Date.now()):Event[] {
  if(!Array.isArray(rows))return [];
  const seen=new Set<string>();
  return rows.flatMap(x=>{
    if(!x||typeof x.id!=='string'||typeof x.title!=='string'||!Number.isFinite(x.start)||!Number.isFinite(x.end)||x.end<now-DAY||x.start>now+32*DAY||seen.has(x.id))return [];
    seen.add(x.id);
    return [{id:x.id.slice(0,300),title:x.title.slice(0,160),start:x.start,end:x.end,allDay:Boolean(x.allDay)}];
  }).sort((a,b)=>a.start-b.start).slice(0,300);
}
export function dueEvents(events:Event[],now:Date,notified:string[]):Event[] {
  const ms=now.getTime(), dayStart=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime();
  return events.filter(e=>!notified.includes(e.id+':'+e.start) && (e.allDay?now.getHours()>=5&&e.start<dayStart+DAY&&e.end>dayStart:e.start>=ms-60000&&e.start<=ms+10*60000));
}
