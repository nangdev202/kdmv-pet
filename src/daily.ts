// Reminders, to-dos, countdowns, timers and daily care. The host shows what is announced and
// saves the profile, so this can be tested.
import * as planner from './reminders.js';
import * as countdowns from './countdowns.js';
import { createMonitor } from './alerts.js';
import { toKhmer } from './khmer.js';
import {healthRecord,syncHealthToday,recordHealth,healthIntent,healthResponse,healthDateKey,MEAL_IDS} from './health-memory.js';

export const MOST_TODOS = 30;
export const PET_WATER_LIMIT=8;
export const CARE_UNANSWERED_RETRY_MS=10000;
export const CARE_LATER_RETRY_MS=3000;
export const HUMAN_WATER_GOAL=8;
export const MEAL_RETRY_MS=10*60000;
const waterWindow=[7*60,19*60];
const meals=[{kind:'meal-breakfast',start:6*60+30,end:9*60+30,km:'តើព្រឹកនេះ អ្នកបានហូបអាហារពេលព្រឹកហើយ ឬនៅ?',en:'Have you had breakfast this morning?'},
 {kind:'meal-lunch',start:11*60,end:12*60+30,km:'តើពេលនេះ អ្នកបានហូបអាហារពេលថ្ងៃហើយ ឬនៅ?',en:'Have you had lunch yet?'},
 {kind:'meal-dinner',start:17*60,end:19*60,km:'តើពេលនេះ អ្នកបានហូបអាហារពេលល្ងាចហើយ ឬនៅ?',en:'Have you had dinner yet?'}];
const minuteOfDay=(at:Date)=>at.getHours()*60+at.getMinutes();
function atMinute(date:Date,minute:number){const d=new Date(date);d.setHours(0,minute,0,0);return d.getTime();}
function waterWords(hour:number,lang:string){
 const period=hour<12?'ព្រឹកនេះ':hour<17?'រសៀលនេះ':'ល្ងាចនេះ';
 if(lang==='en')return `Have you had water ${hour<12?'this morning':hour<17?'this afternoon':'this evening'}? Remember to drink water regularly throughout the day, according to your needs.`;
 return `តើ${period} អ្នកបានផឹកទឹកហើយ ឬនៅ? សូមចងចាំថា ត្រូវផឹកទឹកឱ្យបាន ២ ទៅ ៣ លីត្រ ក្នុងមួយថ្ងៃ!`;
}
export const DAILY_DEFAULTS = {
  breakMinutes: 120, waterMinutes: 60, eyes: true, eyeInterval: 20, mealReminders: true,
  exerciseHour: 17, exerciseReminders: true, batteryReminders: true, systemReminders: true, temperatureReminders: true, brightnessReminders: true, bedtimeReminders: true, wakeReminders: true, hourlyChime: false, reminderLanguage: 'km', quiet: false,
};

export type Announcement = { text: string; snooze: string; action: string; sound: boolean; quiet: boolean; notify: boolean; reminderVoice?: boolean; batteryToken?:number; careQuestion?:{id:number;kind:string} };

export type DailyHost = {
  data: () => any; // the pet's saved profile
  nightAsleep: () => boolean;
  show: (announcement: Announcement) => void;
  wake: () => void;
  focusDone: () => void;
  save: () => void;
  now: () => number;
  cancelBattery?: (token:number)=>void;
  cancelCareQuestion?: (id:number,text:string,quiet:boolean)=>void;
};

const clockLeft = (until: number, now: number) => {
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
};

// The three daily routines displayed in the reminder panel, based on the exact
// same settings used by the speaking scheduler.
export function routineSchedule(data:any,now:number){
 const at=new Date(now),today=data.today?.date===at.toDateString()?data.today:{};
 const rows=[
   {id:'wake',icon:'☀️',title:'ក្រោកពីគេង',hour:Number(data.settings?.sleepEnd??6),enabled:data.wakeReminders!==false,done:!!today.wakeReminded},
   {id:'exercise',icon:'🏃',title:'ហាត់ប្រាណ',hour:Number(data.exerciseHour??17),enabled:data.exerciseReminders!==false,done:!!today.exerciseReminded},
   {id:'bed',icon:'🌙',title:'ចូលគេង',hour:Number(data.settings?.sleepStart??22),enabled:data.bedtimeReminders!==false,done:!!today.bedtimeReminded},
 ];
 return rows.sort((a,b)=>a.hour-b.hour).map(row=>{
   const date=new Date(now);date.setHours(row.hour,0,0,0);
   if(row.done)date.setDate(date.getDate()+1);
   else if(date.getTime()<now && at.getHours()!==row.hour && row.id!=='exercise')date.setDate(date.getDate()+1);
   else if(date.getTime()<now && row.id==='exercise' && at.getHours()>=22)date.setDate(date.getDate()+1);
   return {...row,at:date.getTime(),time:`${String(row.hour).padStart(2,'0')}:00`};
 });
}

// A concise, local-only review. It does not consume or mark reminders done:
// the regular scheduler still announces every due reminder exactly once.
export function startupReview(data:any,now:number,language='km'):string{
  const en=language==='en',parts:string[]=[];
  const today=new Date(now),end=new Date(now);end.setHours(24,0,0,0);
  const reminders=(Array.isArray(data.reminders)?data.reminders:[]).filter(r=>Number.isFinite(r.at));
  const due=reminders.filter(r=>r.at<=now);
  if(due.length)parts.push(en?`You have ${due.length} reminder${due.length===1?'':'s'} due now.`:`អ្នកមានការរំលឹក ${due.length} ដែលដល់ម៉ោងហើយ។`);
  const todos=(Array.isArray(data.todos)?data.todos:[]).filter(t=>typeof t.text==='string'&&t.text.trim());
  if(todos.length)parts.push(en?`You have ${todos.length} unfinished task${todos.length===1?'':'s'}.`:`អ្នកមានកិច្ចការ ${todos.length} ដែលមិនទាន់រួច។`);
  const custom=reminders.filter(r=>r.at>now).map(r=>({at:r.at,title:String(r.text||'').slice(0,70)}));
  const routine=routineSchedule(data,now).filter(r=>r.enabled&&r.at>now).map(r=>({at:r.at,title:en?({wake:'wake up',exercise:'exercise',bed:'bedtime'})[r.id]:r.title}));
  const next=[...custom,...routine].filter(r=>r.at<end.getTime()).sort((a,b)=>a.at-b.at)[0];
  if(next){
    const date=new Date(next.at),h=date.getHours(),m=date.getMinutes();
    const clock=en?new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'}).format(date):`ម៉ោង ${h}${m?' និង '+m+' នាទី':''}`;
    parts.push(en?`Your next reminder today is ${next.title} at ${clock}.`:`ការរំលឹកបន្ទាប់ថ្ងៃនេះ គឺ ${next.title} នៅ${clock}។`);
  } else if(custom.length){
    const closest=custom.sort((a,b)=>a.at-b.at)[0],date=new Date(closest.at);
    const when=date.toLocaleDateString(en?'en-US':'km-KH',{month:'short',day:'numeric'});
    const clock=en?new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'}).format(date):`ម៉ោង ${date.getHours()}${date.getMinutes()?' និង '+date.getMinutes()+' នាទី':''}`;
    parts.push(en?`Your next personal reminder is ${closest.title} on ${when}, at ${clock}.`:`ការរំលឹកផ្ទាល់ខ្លួនបន្ទាប់ គឺ ${closest.title} នៅថ្ងៃទី ${when} ${clock}។`);
  }
  const events=countdowns.upcoming(Array.isArray(data.countdowns)?data.countdowns:[],now).filter(c=>c.id&&c.days===0);
  if(events.length){const names=events.slice(0,2).map(c=>c.title).join(en?', ':' និង ');parts.push(en?`Today's event: ${names}.`:`ព្រឹត្តិការណ៍ថ្ងៃនេះ៖ ${names}។`);}
  return parts.length?(en?'I checked your reminders. ':'ខ្ញុំបានពិនិត្យការរំលឹករបស់អ្នកហើយ។ ')+parts.join(' '):(en?'I checked your reminders. There is nothing due right now.':'ខ្ញុំបានពិនិត្យការរំលឹកហើយ។ មិនមានអ្វីដល់ម៉ោងនៅពេលនេះទេ។');
}

// Read-only spoken planner questions. The local records are the source of
// truth, not the general language model or its cached answers.
export type PlannerQuestion='today'|'all'|'next'|'tomorrow'|'tasks'|'morning'|'afternoon'|'evening';
export function plannerQuestion(message:string):PlannerQuestion|null{
 const s=message.trim().toLowerCase().replace(/^(?:hey\s+po|po|ប៉ូ|ពូ)[,៖។:\s]*/iu,'');
 if(/(?:លុប|បន្ថែម|បង្កើត|កំណត់ម៉ោង|ប្តូរ|បិទ|delete|add|create|schedule|cancel|turn off)/iu.test(s))return null;
 const ask=/អ្វីខ្លះ|អ្វី|ម៉េច|ប៉ុន្មាន|មិនទាន់|នៅសល់|រួច|បញ្ជី|បន្ទាប់|what|which|list|show|how many|pending|next|remaining|left/iu.test(s);
 const routineAsk=ask&&/(?:ត្រូវធ្វើ|កិច្ចការ|ការងារ|កាលវិភាគ|រំលឹក|(?:what|which).*(?:do|tasks?|schedule|reminders?))/iu.test(s);
 if(routineAsk){
  if(/ល្ងាចនេះ|យប់នេះ|ល្ងាចថ្ងៃនេះ|នឹងងាយនេះ|this evening|tonight/iu.test(s))return 'evening';
  if(/រសៀលនេះ|this afternoon/iu.test(s))return 'afternoon';
  if(/ព្រឹកនេះ|this morning/iu.test(s))return 'morning';
  if(/ស្អែក|tomorrow/iu.test(s))return 'tomorrow';
  if(/ថ្ងៃនេះ|today/iu.test(s))return 'today';
 }
 if(/កិច្ចការ|ការងារ(?:ប្រចាំថ្ងៃ|ត្រូវធ្វើ)|to.do|tasks?/iu.test(s)&&ask&&!/រំលឹក|reminder/iu.test(s))return 'tasks';
 if(!/រំលឹក|reminders?|alarms?/iu.test(s))return null;
 if(/បន្ទាប់|next/iu.test(s))return 'next';
 if(/ស្អែក|tomorrow/iu.test(s)&&ask)return 'tomorrow';
 if(/ថ្ងៃនេះ|today|មិនទាន់|នៅសល់|pending|remaining|left/iu.test(s)&&ask)return 'today';
 if(ask||/^(?:list reminders|reminders|ការរំលឹក|បញ្ជីរំលឹក)[?។]?$/iu.test(s))return 'all';
 return null;
}
export function plannerResponse(data:any,now:number,kind:PlannerQuestion,language='km'):string{
 const en=language==='en',today=new Date(now),start=new Date(now),end=new Date(now);
 start.setHours(0,0,0,0);end.setHours(24,0,0,0);
 const tomorrowEnd=new Date(end);tomorrowEnd.setDate(tomorrowEnd.getDate()+1);
 const tasks=(Array.isArray(data.todos)?data.todos:[]).filter(t=>typeof t.text==='string'&&t.text.trim()).map(t=>t.text.slice(0,90));
 if(kind==='tasks')return tasks.length?(en?`You have ${tasks.length} unfinished tasks: `:`អ្នកមានកិច្ចការ ${tasks.length} ដែលមិនទាន់រួច៖ `)+tasks.slice(0,8).join('។ ')+(tasks.length>8?(en?' and more.':' និងការងារផ្សេងទៀត។'):'។'):(en?'You have no unfinished tasks.':'អ្នកមិនមានកិច្ចការដែលមិនទាន់រួចទេ។');
 const customRows=(Array.isArray(data.reminders)?data.reminders:[]).filter(r=>Number.isFinite(r.at)).map(r=>({at:kind==='tomorrow'&&r.at<end.getTime()?planner.after(r,end.getTime()-1):r.at,title:String(r.text||'').slice(0,80),custom:true})).filter(r=>Number.isFinite(r.at));
 const rows=[...customRows,
 ...routineSchedule(data,kind==='tomorrow'?end.getTime():now).filter(r=>r.enabled).map(r=>({at:r.at,title:en?({wake:'wake up',exercise:'exercise',bed:'bedtime'})[r.id]:r.title,custom:false}))].sort((a,b)=>a.at-b.at);
 const period=kind==='morning'?[0,12]:kind==='afternoon'?[12,17]:kind==='evening'?[17,24]:null;
 const inPeriod=(at:number)=>at>=start.getTime()&&at<end.getTime()&&(!period||(new Date(at).getHours()>=period[0]&&new Date(at).getHours()<period[1]));
 const selected=period?rows.filter(r=>inPeriod(r.at)):kind==='today'?rows.filter(r=>r.at<end.getTime()&&(r.custom||r.at>=start.getTime())):kind==='tomorrow'?rows.filter(r=>r.at>=end.getTime()&&r.at<tomorrowEnd.getTime()):kind==='next'?rows.filter(r=>r.at>=now).slice(0,1):rows;
 const format=(r:{at:number,title:string})=>{
  const d=new Date(r.at),clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
  const date=d.toDateString()===today.toDateString()?'':d.toLocaleDateString(en?'en-US':'km-KH',{day:'numeric',month:'short'})+' ';
  const overdue=r.at<now?(en?' (due)':' (ដល់ម៉ោងហើយ)'):'';
  return `${r.title} ${en?'at':'នៅម៉ោង'} ${date}${clock}${overdue}`;
 };
 const parts:string[]=[];
 if(selected.length)parts.push((en?`${selected.length} ${kind==='next'?'next reminder':'pending reminders'}: `:`មានការរំលឹក ${selected.length} ដែលរង់ចាំ៖ `)+selected.slice(0,7).map(format).join('។ ')+(selected.length>7?(en?' and more.':' និងការរំលឹកផ្សេងទៀត។'):'។'));
 else parts.push(en?'No reminders are pending for that period.':'មិនមានការរំលឹកដែលកំពុងរង់ចាំសម្រាប់ពេលនេះទេ។');
 if(kind==='today'||period){
  const health=healthRecord(data,now)??{water:0,meals:{}};
  if(data.waterMinutes===60&&health.water<HUMAN_WATER_GOAL&&(!period||kind==='evening'||kind==='afternoon'||kind==='morning'))parts.push(en?`Water: ${health.water} of ${HUMAN_WATER_GOAL} confirmed.`:`ផឹកទឹកបានកត់ត្រា ${health.water} ក្នុងចំណោម ${HUMAN_WATER_GOAL} ដង។`);
  if(data.mealReminders!==false){
    const pending=meals.filter(m=>!Object.hasOwn(health.meals,m.kind)&&(!period||m.kind===(kind==='morning'?'meal-breakfast':kind==='afternoon'?'meal-lunch':'meal-dinner'))).map(m=>({id:m.kind,km:m.kind==='meal-breakfast'?'ព្រឹក':m.kind==='meal-lunch'?'ថ្ងៃ':'ល្ងាច',en:m.kind==='meal-breakfast'?'breakfast':m.kind==='meal-lunch'?'lunch':'dinner'}));
    if(pending.length)parts.push(en?'Meals not yet confirmed: '+pending.map(x=>x.en).join(', ')+'.':'អាហារដែលមិនទាន់បញ្ជាក់ថារួច៖ '+pending.map(x=>x.km).join(' និង ')+'។');
  }
  if(tasks.length&&!period)parts.push(en?`Unfinished tasks: ${tasks.slice(0,4).join(', ')}.`:`ការងារមិនទាន់រួច៖ ${tasks.slice(0,4).join(' និង ')}។`);
 }
 return parts.join(' ');
}

export function createDaily(host: DailyHost) {
  const monitor = createMonitor();
  let focus: { kind: 'focus' | 'break'; minutes: number; until: number } | null = null;
  let stopwatch = 0;
  let eyeMinutes = 0;
  let lastCareAt:number|null=null;
  let chimed = -1;
  const highSince:Record<string,number>={};
  const lastReading:Record<string,number>={};
  let batteryToken=0,batteryPending=0,batteryNextAt=0,batteryCount=0,batteryLow=false;
  let previousPlugged:boolean|null=null;
  let careSequence=0;
  type CareQ={id:number;kind:string;alert:Announcement;retryMs:number;inFlight:boolean;nextAt:number;day:string;scheduled?:boolean;expiresAt?:number;lastAt?:number;spokenAt?:number};
  const careQuestions=new Map<number,CareQ>();
  function todayCare(){
    const data=host.data(),day=new Date(host.now()).toDateString();
    if(data.today?.date!==day)data.today={date:day};
    return syncHealthToday(data,host.now());
  }
  function cancelExpired(){
    const now=host.now(),day=new Date(now).toDateString(),data=host.data(),health=todayCare();
    for(const q of careQuestions.values()){
      const disabled=q.scheduled&&(q.kind==='water'?(data.waterMinutes!==60||health.waterConfirmed>=HUMAN_WATER_GOAL):(!data.mealReminders||health.mealDone[q.kind]));
      if(q.day!==day||disabled||q.expiresAt!==undefined&&now>=q.expiresAt){
        careQuestions.delete(q.id);host.cancelCareQuestion?.(q.id,'',true);
      }
    }
  }
  function scheduledText(kind:string,at:Date,language:string){
    if(kind==='water')return waterWords(at.getHours(),language);
    const meal=meals.find(m=>m.kind===kind);return meal?(language==='en'?meal.en:meal.km):'';
  }
  function issueScheduled(q:CareQ,first:boolean){
    const at=new Date(host.now()),data=host.data(),health=todayCare();
    q.alert.text=scheduledText(q.kind,at,data.reminderLanguage);
    q.alert.reminderVoice=Boolean(data.speakReminders);
    q.inFlight=true;q.lastAt=host.now();
    if(q.kind==='water')health.waterSlot=at.getHours();else health.mealLastAt[q.kind]=host.now();
    host.save();
    host.show({...q.alert,notify:first,sound:first&&Boolean(data.sounds),quiet:false});
  }
  function checkCareQuestions(){
    cancelExpired();
    if(host.data().quiet||host.nightAsleep()||focus)return;
    for(const q of careQuestions.values()){
      if(!q.inFlight&&host.now()>=q.nextAt){
        if(q.scheduled)issueScheduled(q,false);
        else{q.inFlight=true;host.show({...q.alert,notify:false,sound:false,quiet:false});}
      }
    }
  }
  function checkScheduledCare(){
    const data=host.data(),at=new Date(host.now()),m=minuteOfDay(at),h=todayCare();
    cancelExpired();
    if(data.quiet||host.nightAsleep()||focus)return;
    const pending=(kind:string)=>[...careQuestions.values()].some(q=>q.kind===kind);
    const add=(kind:string,expiresAt:number,retryMs:number)=>{
      if(pending(kind))return;
      const id=++careSequence,alert:Announcement={text:'',snooze:'',action:'',sound:false,quiet:false,notify:false,reminderVoice:Boolean(data.speakReminders),careQuestion:{id,kind}};
      const q:CareQ={id,kind,alert,day:at.toDateString(),scheduled:true,expiresAt,retryMs,inFlight:true,nextAt:Infinity};
      careQuestions.set(id,q);issueScheduled(q,true);
    };
    if(data.waterMinutes===60&&m>=waterWindow[0]&&m<=waterWindow[1]&&Number(h.waterConfirmed||0)<HUMAN_WATER_GOAL&&h.waterSlot!==at.getHours())
      add('water',atMinute(at,waterWindow[1]+1),3600000);
    if(data.mealReminders)for(const meal of meals){
      if(m>=meal.start&&m<=meal.end&&!h.mealDone[meal.kind]&&host.now()-(h.mealLastAt[meal.kind]??-Infinity)>=MEAL_RETRY_MS)
        add(meal.kind,atMinute(at,meal.end+1),MEAL_RETRY_MS);
    }
  }
  function careKind(message:string,action:string){
    if(action==='water')return 'water';
    if(message.startsWith('🍚'))return 'meal-'+(message.match(/breakfast|lunch|dinner/)?.[0]||'meal');
    if(message.startsWith('🏃'))return 'exercise';
    if(message.startsWith('🧘'))return 'stretch';
    if(message.startsWith('👀'))return 'eyes';
    return '';
  }
  function stopBattery(){
    batteryLow=false;batteryCount=0;batteryNextAt=0;
    if(batteryPending){const old=batteryPending;batteryPending=0;host.cancelBattery?.(old);}
  }

  function announce(message: string, { notify = false, snooze = '', action = '', reminder = true, scheduled = false, batteryToken=0 } = {}) {
    const data = host.data();
    const night = host.nightAsleep();
    if (night && !scheduled && !snooze && !/^(?:🔔|⏰)/u.test(message)) return;
    const important = notify || Boolean(snooze);
    if (!important && data.quiet) return;
    const translated = toKhmer(message);
    const language = reminder ? data.reminderLanguage : data.settings.replyIn;
    const text = language === 'en' ? message : language === 'both' && translated !== message ? `${translated}\n${message}` : translated;
    const alert:Announcement={ text, snooze, action, notify, sound: !data.quiet && data.sounds && important, quiet: data.quiet || (night&&!scheduled), reminderVoice: batteryToken?true:reminder ? Boolean(data.speakReminders) : undefined,batteryToken:batteryToken||undefined };
    const kind=reminder&&!data.quiet&&!batteryToken?careKind(message,action):'';
    if(kind){
      if([...careQuestions.values()].some(q=>q.kind===kind))return;
      const id=++careSequence;
      alert.careQuestion={id,kind};
      careQuestions.set(id,{id,kind,alert,retryMs:CARE_UNANSWERED_RETRY_MS,inFlight:true,nextAt:Infinity,day:new Date(host.now()).toDateString()});
    }
    host.show(alert);
  }

  // Counts for today, started afresh each day.
  function count(key: string, amount = 1) {
    const data = host.data();
    const date = new Date(host.now()).toDateString();
    if (data.today?.date !== date) data.today = { date };
    data.today[key] = (data.today[key] || 0) + amount;
    return data.today[key];
  }

  // Po's daily allowance is separate from the person's hydration confirmations.
  // Migrate the old shared count once, capping it at the existing eight-glass limit.
  function petWaterStatus(){
    const data=host.data(),day=new Date(host.now()).toDateString();
    if(data.today?.date!==day)data.today={date:day};
    const current=Math.max(0,Math.min(PET_WATER_LIMIT,Math.floor(Number(data.today.petWater??data.today.water)||0)));
    data.today.petWater=current;
    return {count:current,limit:PET_WATER_LIMIT,full:current>=PET_WATER_LIMIT};
  }
  function consumePetWater(){
    const reading=petWaterStatus();
    if(reading.full)return {...reading,accepted:false};
    host.data().today.petWater=reading.count+1;
    host.save();
    return {...petWaterStatus(),accepted:true};
  }

  const list = () => [...host.data().reminders].sort((a, b) => a.at - b.at).map((r) => planner.view(r, host.now()));
  const day = () => ({ todos: host.data().todos.map((t: any) => t.text), countdowns: countdowns.upcoming(host.data().countdowns, host.now()) });

  function startFocus(kind: 'focus' | 'break', minutes: number) {
    focus = { kind, minutes, until: host.now() + minutes * 60000 };
    host.wake();
    announce(kind === 'focus' ? `🍅 Focus time: ${minutes} minutes. I'll stay quiet.` : `☕ Break time: ${minutes} minutes.`, { reminder: false });
  }

  return {
    announce,
    petWaterStatus,
    consumePetWater,
    checkCareQuestions,
    careQuestionActive:(id:number)=>careQuestions.has(id),
    careQuestionSpoken(id:number){
      const q=careQuestions.get(id);if(!q)return;
      q.inFlight=false;q.spokenAt=host.now();
      if(q.scheduled){
        if(q.kind==='water'){const next=new Date(q.lastAt??host.now());next.setHours(next.getHours()+1,0,0,0);q.nextAt=next.getTime();}
        else q.nextAt=Math.max(host.now(),(q.lastAt??host.now())+MEAL_RETRY_MS);
      }else q.nextAt=host.now()+q.retryMs;
      return Math.max(1,q.nextAt-host.now());
    },
    answerCareQuestion(id:number,done:boolean,acknowledge=true){
      const q=careQuestions.get(id);if(!q)return false;
      if(done){
        careQuestions.delete(id);
        host.cancelCareQuestion?.(id,acknowledge?(host.data().settings?.replyIn==='en'?'Great!':'ល្អណាស់!'):'',!acknowledge||Boolean(host.data().quiet));
        if(q.kind==='water'){petWaterStatus();count('water');todayCare();recordHealth(host.data(),host.now(),'water');host.save();}
        else if(MEAL_IDS.includes(q.kind as any)){todayCare();recordHealth(host.data(),host.now(),q.kind as any);host.save();}
      }else if(!q.scheduled){q.retryMs=CARE_LATER_RETRY_MS;q.nextAt=host.now()+q.retryMs;}
      return true;
    },
    // Typed and spoken health questions use this local diary before any AI model.
    healthConversation(message:string,language:string){
      const intent=healthIntent(message,host.now());if(!intent)return null;
      if(intent.operation==='query')return healthResponse(healthRecord(host.data(),intent.when),intent.kind,intent.yesterday,language);
      todayCare();
      const current=healthDateKey(intent.when)===healthDateKey(host.now());
      const q=current?[...careQuestions.values()].find(x=>x.kind===intent.kind):undefined;
      if(q&&intent.quantity===1&&!intent.total){
        this.answerCareQuestion(q.id,true,false);
      }else{
        recordHealth(host.data(),host.now(),intent.kind as any,intent.quantity,intent.total,intent.when);
        if(q){careQuestions.delete(q.id);host.cancelCareQuestion?.(q.id,'',true);}
        if(current&&intent.kind==='water')todayCare().waterSlot=new Date(host.now()).getHours();
        host.save();cancelExpired();
      }
      return healthResponse(healthRecord(host.data(),intent.when),intent.kind,intent.yesterday,language,true);
    },
    // An unambiguous spoken or typed confirmation answers the last care question.
    // Explicit water/meal names select that question even after the card is hidden.
    answerCareText(message:string){
      cancelExpired();
      const s=message.trim().toLowerCase().replace(/^[ ]*(?:hey po|po|ប៉ូ|ពូ)[,។! ]*/iu,'').replace(/[។!?,]+$/g,'').trim();
      const negative=/^(?:នៅ|មិនទាន់|មិនទាន់រួច|not yet)$/iu.test(s);
      const yes=/^(?:រួច|រួចហើយ|បានហើយ|ចាស រួចហើយ|បាទ រួចហើយ|done|yes|already done)$/iu.test(s);
      const water=/^(?:ខ្ញុំ)?(?:បាន)?ផឹកទឹក(?:រួចហើយ|ហើយ|រួច)$/u.test(s)||/^i (?:have )?drank (?:some )?water$/i.test(s);
      const meal=/^(?:ខ្ញុំ)?(?:បាន)?(?:ហូប|ញ៉ាំ|បរិភោគ)(?:បាយ|អាហារ)(?:ពេលព្រឹក|ពេលថ្ងៃ|ពេលល្ងាច)?(?:រួចហើយ|ហើយ|រួច)$/u.test(s)||/^i (?:have )?(?:eaten|had (?:breakfast|lunch|dinner))$/i.test(s);
      if(!negative&&!yes&&!water&&!meal)return null;
      let candidates=[...careQuestions.values()];
      if(water)candidates=candidates.filter(q=>q.kind==='water');
      else if(meal)candidates=candidates.filter(q=>q.kind.startsWith('meal-'));
      else candidates=candidates.filter(q=>q.spokenAt!==undefined&&host.now()-q.spokenAt<=60000);
      const q=candidates.sort((a,b)=>(b.spokenAt??b.lastAt??0)-(a.spokenAt??a.lastAt??0))[0];
      if(!q)return null;
      return this.answerCareQuestion(q.id,!negative,false)?{done:!negative,kind:q.kind}:null;
    },
    // While unplugged, repeat five seconds after the previous spoken warning ends.
    batteryCheck(reading:{level:number;charging:boolean;plugged?:boolean}|null){
      const data=host.data();
      if(!reading||!Number.isFinite(reading.level)||reading.level<0||reading.level>100){stopBattery();return;}
      const plugged=Boolean(reading.plugged||reading.charging);
      const connected=previousPlugged===false&&plugged;
      previousPlugged=plugged;
      if(connected){
        stopBattery();
        if(data.batteryReminders!==false)announce(reading.charging?`🔌 Charging now, at ${Math.round(reading.level)}%.`:`🔌 Charger connected, at ${Math.round(reading.level)}%.`,{notify:true,scheduled:true});
      }
      if(reading.level<95&&data.batteryFullWarned){data.batteryFullWarned=false;host.save();}
      if(data.batteryReminders!==false&&reading.level>=100&&(reading.plugged||reading.charging)&&!data.batteryFullWarned){
        data.batteryFullWarned=true;host.save();
        announce('🔋 Battery is full. You can unplug.',{notify:true,scheduled:true});
      }
      if(reading.charging||reading.plugged||reading.level>25||data.batteryReminders===false||data.quiet){stopBattery();return;}
      batteryLow=true;
      if(!batteryPending&&host.now()>=batteryNextAt){
        batteryPending=++batteryToken;
        // Only the first alert generates a system notification; all repeat in Po's voice.
        announce(`🪫 Battery at ${Math.round(reading.level)}%. Please plug me in!`,{notify:batteryCount++===0,scheduled:true,batteryToken:batteryPending});
      }
    },
    batteryWarningActive(token:number){return batteryLow&&batteryPending===token&&host.data().batteryReminders!==false&&!host.data().quiet;},
    batteryWarningDone(token:number){
      if(!batteryLow||batteryPending!==token)return false;
      batteryPending=0;batteryNextAt=host.now()+5000;return true;
    },
    batteryWarningLow:()=>batteryLow,
    // Alerts based on two or more sustained real system readings, not a clock.
    // No action is taken on other apps or the Mac itself.
    systemCheck(reading:{cpu?:number|null;ram?:number|null;brightness?:number|null;temperature?:number|null;battery?:{level:number;charging:boolean;plugged?:boolean}|null}){
      const data=host.data(),now=host.now();
      data.systemWarnedAt??={};
      const sustained=(key:string,level:number|null|undefined,threshold:number,hold:number,enabled:boolean,words:()=>string)=>{
        if(!enabled||data.quiet||host.nightAsleep()||!Number.isFinite(level)||level!<threshold){delete highSince[key];delete lastReading[key];return;}
        if(lastReading[key]===undefined||now-lastReading[key]>120000)highSince[key]=now;
        lastReading[key]=now;
        if(now-highSince[key]>=hold && now-(data.systemWarnedAt[key]??-Infinity)>=30*60000){
          data.systemWarnedAt[key]=now;host.save();announce(words(),{notify:true});
        }
      };
      if(data.temperatureReminders!==false&&Number.isFinite(reading.temperature)&&reading.temperature!>50&&reading.temperature!<150&&!data.quiet&&!host.nightAsleep()&&now-(data.systemWarnedAt.temperature??-Infinity)>=30*60000){
        data.systemWarnedAt.temperature=now;host.save();announce(`🔥 CPU die temperature is above 50°C (${reading.temperature!.toFixed(1)}°C).`,{notify:true});
      }
      sustained('cpu',reading.cpu,85,60000,data.systemReminders!==false,()=>`🔥 CPU usage is ${Math.round(reading.cpu!)}%. Check which apps are using the processor.`);
      sustained('ram',reading.ram,90,60000,data.systemReminders!==false,()=>`🐘 Memory is ${Math.round(reading.ram!)}% full. Closing some apps would help.`);
      const unplugged=!!reading.battery&&!reading.battery.charging&&!reading.battery.plugged;
      sustained('brightness',reading.brightness,85,5*60000,data.brightnessReminders!==false&&unplugged,()=>`☀️ Display brightness is ${Math.round(reading.brightness!)}%. Consider lowering it if the room is dim.`);
    },
    count,
    list,
    overview:()=>({routines:routineSchedule(host.data(),host.now()),reminders:list(),health:{water:Number(todayCare().waterConfirmed)||0,goal:HUMAN_WATER_GOAL,mealDone:{...todayCare().mealDone}}}),
    day,
    startFocus,
    stopFocus() { focus = null; },
    focusing: () => focus !== null,
    stopwatching: () => stopwatch !== 0,

    saveReminder(asked: any) {
      const data = host.data();
      const { record, error } = planner.make({earlyPercent:asked.early===undefined?20:0,...asked}, host.now());
      if (error) return { error };
      const at = data.reminders.findIndex((r: any) => r.id === record!.id);
      if (at >= 0) data.reminders[at] = record;
      else if (data.reminders.length >= planner.MOST) return { error: 'That is a lot of reminders. Delete one first.' };
      else data.reminders.push(record);
      host.save();
      return { list: list(), saved: planner.view(record!, host.now()).when, scheduledAt:record!.at };
    },
    deleteReminder(id: string) {
      const data = host.data();
      data.reminders = data.reminders.filter((r: any) => r.id !== id);
      host.save();
      return list();
    },

    addTodo(text: string) {
      const data = host.data();
      const clean = String(text || '').trim().slice(0, 120);
      const added = Boolean(clean) && data.todos.length < MOST_TODOS;
      if (added) {
        data.todos.push({ text: clean });
        host.save();
      }
      return added;
    },
    // The text says which one is meant, in case the list changed under the window.
    removeTodo(text: string, done: boolean) {
      const data = host.data();
      const at = data.todos.findIndex((t: any) => t.text === text);
      if (at >= 0) {
        data.todos.splice(at, 1);
        if (done) count('tasks');
        host.save();
      }
      return day();
    },
    addCountdown(title: string, date: string) {
      const data = host.data();
      const record = data.countdowns.length < countdowns.MOST && countdowns.make(title, date, host.now());
      if (record) {
        data.countdowns.push(record);
        host.save();
      }
      return { ...day(), added: Boolean(record) };
    },
    removeCountdown(id: string) {
      const data = host.data();
      data.countdowns = data.countdowns.filter((c: any) => c.id !== id);
      host.save();
      return day();
    },

    timer(minutes: number, text?: string, acknowledge=true) {
      if (!(minutes > 0 && minutes <= 1440)) return false;
      const data = host.data();
      const what = String(text || '').trim().slice(0, 200) || `${minutes} minute timer`;
      if(data.reminders.length>=planner.MOST)return false;
      data.reminders.push({ id: planner.newId(), at: host.now() + minutes * 60000, startAt:host.now(),earlyPercent:20,text: what });
      host.save();
      if(acknowledge)announce(`⏱️ OK! I will alert you in ${minutes} min.`, { reminder: false });
      return true;
    },

    toggleStopwatch() {
      if (stopwatch) {
        const seconds = Math.floor((host.now() - stopwatch) / 1000);
        announce(`⏱️ Stopped at ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.`, { notify: true, reminder: false });
      }
      stopwatch = stopwatch ? 0 : host.now();
    },

    badge(): string[] {
      const data = host.data();
      const now = host.now();
      const parts: string[] = [];
      if (focus) parts.push(`${focus.kind === 'focus' ? '🍅' : '☕'} ${clockLeft(focus.until, now)}`);
      const next=[...data.reminders].sort((a,b)=>a.at-b.at)[0];
      if(next&&next.at>now){
        const pct=planner.remainingPercent(next,now);
        parts.push(`⏰ ${clockLeft(next.at,now)}${pct===null?'':' · '+pct+'%'}`);
      }
      if (stopwatch) parts.push(`⏱ ${clockLeft(now + (now - stopwatch), now)}`);
      if (data.todos.length) parts.push(`📝 ${data.todos.length}`);
      return parts;
    },

    everySecond() {
      checkCareQuestions();
      const data = host.data();
      const now = host.now();
      if (focus && now >= focus.until) {
        const finished = focus;
        focus = null;
        if (finished.kind === 'focus') {
          count('focus', finished.minutes);
          startFocus('break', 5);
          announce('🎉 Focus done! Take a 5 minute break.', { notify: true });
          host.focusDone();
          host.save();
        } else announce('⏰ Break is over. Ready when you are!', { notify: true });
      }
      const at = new Date(now);
      const today=at.toDateString();
      if(data.today?.date!==today)data.today={date:today};
      if(!data.quiet){
        const sleep=Number(data.settings?.sleepStart??22),wake=Number(data.settings?.sleepEnd??6);
        const h=at.getHours();
        if(data.bedtimeReminders&&h===sleep&&!data.today.bedtimeReminded){
          data.today.bedtimeReminded=true;host.save();announce(`🌙 It is ${h}:00. Time for bed. Rest well!`,{notify:true,scheduled:true});
        }
        if(data.wakeReminders&&h===wake&&!data.today.wakeReminded){
          data.today.wakeReminded=true;host.save();announce(`☀️ It is ${h}:00. Time to wake up. Good morning!`,{notify:true,scheduled:true});
        }
      }
      if (data.hourlyChime && at.getMinutes() === 0 && chimed !== at.getHours() && !data.quiet && !focus) {
        chimed = at.getHours();
        announce(`🕘 It's ${at.getHours() % 12 || 12} o'clock.`, { notify: true });
      }
      const { due, soon, keep } = planner.check(data.reminders, now);
      if (!due.length && !soon.length) return;
      data.reminders = keep;
      host.save();
      host.wake();
      for (const r of soon) {
        const left=Math.max(1,Math.ceil((r.at-now)/1000));
        const unit=left>=60?'minutes':'seconds', amount=left>=60?Math.ceil(left/60):left;
        announce(r.earlyPercent===20?`🔔 Almost time! ${amount} ${unit} left (20% or less): ${r.text}`:`🔔 In ${Math.max(1, Math.ceil(left/60))} minutes: ${r.text}`,{notify:true});
      }
      for (const r of due) {
        const dueAt=new Date(r.at);const time=`${String(dueAt.getHours()).padStart(2,'0')}:${String(dueAt.getMinutes()).padStart(2,'0')}`;
        announce(`⏰ It is ${time}. Reminder: ${r.text}`, { notify: true, snooze: r.text });
      }
    },

    // Breaks, water, meals, bedtime and eye rest. Call every five seconds.
    care(idleSeconds: number) {
      const data = host.data();
      const hour = new Date(host.now()).getHours();
      const dayKey=new Date(host.now()).toDateString();
      if(data.today?.date!==dayKey)data.today={date:dayKey};
      data.today.careProgress??={};
      const events = monitor({
        careProgress:data.today.careProgress,
        idleSeconds, hour, battery: null, memory: 0, focus: focus?.kind === 'focus',
        settings: { ...data, autoSleep: !data.bedtimeReminders, pcAlerts: false, mealReminders:false,waterMinutes:data.waterMinutes===60?0:data.waterMinutes, ...(data.quiet ? { breakMinutes: 0, waterMinutes: 0 } : {}) },
      }, host.now());
      const now=host.now();
      const date=new Date(now).toDateString();
      const elapsed=lastCareAt===null?5/60:Math.max(0,Math.min(10, (now-lastCareAt)/1000))/60;
      lastCareAt=now;
      if(data.today?.date!==date)data.today={date};
      // Keep the screen-rest accumulator through an app update/restart.
      eyeMinutes=Number(data.today.eyeMinutes)||0;
      if (idleSeconds >= 120) eyeMinutes = 0;
      else if(!data.quiet&&!focus)eyeMinutes += elapsed;
      data.today.eyeMinutes=eyeMinutes;
      if(data.exerciseReminders && !data.quiet && !focus && !host.nightAsleep() && idleSeconds<120 &&
         hour>=Number(data.exerciseHour) && hour<22 && !data.today.exerciseReminded){
        data.today.exerciseReminded=true;host.save();
        announce(`🏃 Exercise time (${String(data.exerciseHour).padStart(2,'0')}:00). Have you exercised today? Take a short walk or stretch when you have time.`,{notify:true});
      }
      // A little slack, so adding up fractions does not make it a tick late.
      if (data.eyes && !data.quiet && !focus && eyeMinutes >= data.eyeInterval - 0.001) {
        eyeMinutes = 0;data.today.eyeMinutes=0;host.save();
        announce('👀 Rest your eyes: have you looked at something far away for 20 seconds?',{notify:true});
      }
      checkScheduledCare();
      // Sleeping and waking follow the night schedule, so only what it says is used.
      for (const event of events) if (event.type === 'say') announce(event.text, { notify: event.notify, action: event.action });
    },
  };
}
