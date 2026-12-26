// Local, user-confirmed health diary. No guessed meals, no remote service.
// Records survive the daily reset and restart separately from Po's pet-water tally.
export const MEAL_IDS=['meal-breakfast','meal-lunch','meal-dinner'] as const;
type MealId=typeof MEAL_IDS[number];
type HealthKind='water'|MealId;
export type HealthDay={water:number;waterAt:number[];meals:Partial<Record<MealId,number|null>>};
const MEAL_LABEL:Record<MealId,string>={'meal-breakfast':'ពេលព្រឹក','meal-lunch':'ពេលថ្ងៃ','meal-dinner':'ពេលល្ងាច'};
const EN_LABEL:Record<MealId,string>={'meal-breakfast':'breakfast','meal-lunch':'lunch','meal-dinner':'dinner'};
export function healthDateKey(now:number){
 const d=new Date(now);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function healthRecord(data:any,when:number,create=false):HealthDay|undefined{
 const key=healthDateKey(when);const ledger=data.healthDiary&&typeof data.healthDiary==='object'&&!Array.isArray(data.healthDiary)?data.healthDiary:undefined;
 if(ledger?.[key])return ledger[key];
 // Upgrade only the known today's confirmed data, never the panda's water counter.
 const health=data.today?.date===new Date(when).toDateString()?data.today.healthCare:null;
 if(!create&&!health)return undefined;
 const record:HealthDay={water:Math.max(0,Math.floor(Number(health?.waterConfirmed)||0)),waterAt:[],meals:{}};
 for(const m of MEAL_IDS)if(health?.mealDone?.[m])record.meals[m]=null;
 data.healthDiary=ledger||{};data.healthDiary[key]=record;return record;
}
export function syncHealthToday(data:any,now:number){
 const record=healthRecord(data,now,true)!;
 data.today.healthCare??={waterSlot:-1,mealLastAt:{},mealDone:{}};
 const h=data.today.healthCare;h.mealLastAt??={};h.mealDone??={};h.waterSlot??=-1;
 h.waterConfirmed=record.water;
 for(const id of MEAL_IDS)if(Object.hasOwn(record.meals,id))h.mealDone[id]=true;
 return h;
}
export function recordHealth(data:any,now:number,kind:HealthKind,quantity=1,total=false,recordAt=now){
 const day=healthRecord(data,recordAt,true)!;
 const n=Math.max(1,Math.min(100,Math.floor(quantity)||1));
 if(kind==='water'){
  const before=day.water;day.water=total?n:before+n;
  // A reported day-total is a count, not evidence of exact drink times.
  if(!total)for(let i=0;i<n;i++)day.waterAt.push(now);
  else if(day.waterAt.length>day.water)day.waterAt=day.waterAt.slice(0,day.water);
 }else if(!Object.hasOwn(day.meals,kind)){day.meals[kind]=now;}
 if(healthDateKey(now)===healthDateKey(recordAt))syncHealthToday(data,now);
 return day;
}
function parseNumber(text:string){
 const s=text.replace(/[០-៩]/g,x=>String('០១២៣៤៥៦៧៨៩'.indexOf(x)));
 const n=Number(s);if(Number.isInteger(n)&&n>0&&n<=100)return n;
 return ({'មួយ':1,'ពីរ':2,'បី':3,'បួន':4,'ប្រាំ':5,'ប្រាំមួយ':6,'ប្រាំពីរ':7,'ប្រាំបី':8,'ប្រាំបួន':9,'ដប់':10,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10} as Record<string,number>)[s]||1;
}
export function healthIntent(message:string,now:number){
 let s=String(message).trim().toLowerCase().replace(/^(?:hey\s*po|po|ប៉ូ|ពូ)[,។!\s]+/iu,'').trim();
 if(/^(?:(?:ប៉ូ|po|ពូ)[,៖។\s]*)?(?:សូមអ្នក|សូមជួយ|សូម|ជួយ|អ្នក|សុំ)?\s*(?:កំណត់(?:ពេល|ម៉ោង)?\s*(?:ការ)?)?រំលឹក|^(?:please )?remind me/iu.test(s))return null;
 const date=new Date(now);
 const yesterday=/ម្សិលមិញ|ម្សិលម្ងៃ|yesterday/i.test(s);
 if(yesterday)date.setDate(date.getDate()-1);
 if(/ស្អែក|tomorrow|អនាគត|\bnext week\b/i.test(s))return null;
 const when=date.getTime();
 const water=/(?:ផឹក|ញ៉ាំ|ហូប)\s*ទឹក|\bwater\b/i.test(s);
 const meal=/ហូប|ញ៉ាំ|បរិភោគ|បាយ|អាហារ|breakfast|lunch|dinner|\beat\b|\beaten\b/i.test(s)&&!water;
 const specific:MealId|undefined=/ព្រឹក|breakfast/i.test(s)?'meal-breakfast':/ថ្ងៃត្រង់|ពេលថ្ងៃ|lunch/i.test(s)?'meal-lunch':/ល្ងាច|dinner/i.test(s)?'meal-dinner':undefined;
 const query=/[?？]|ប៉ុន្មាន|ប៉ុន្មាណ|ឬនៅ|ឬអត់|ហើយនៅ|ហើយឬ|តើ|\bhow many\b|\b(?:have|did) i\b|កំណត់ត្រា(?:របស់ខ្ញុំ|ថ្ងៃនេះ|ម្សិលមិញ)|\bhealth (?:log|record|history)\b/i.test(s);
 // Never log Po's own pet actions, negative statements, advice requests or questions.
 const other=/\b(?:you|your|he|she|they)\b|របស់ប៉ូ|ប៉ូ(?:បាន|ផឹក|ញ៉ាំ|ហូប)|ឱ្យប៉ូ|អោយប៉ូ/i.test(s);
 const logPrefix=/^(?:សូម\s*)?(?:កត់ត្រា|កត់ទុក|ចងចាំ)(?:ថា)?\s*/u;
 if(query&&!other&&(water||meal||/កំណត់ត្រា.*(?:សុខភាព|ថ្ងៃនេះ|ម្សិលមិញ)|health (?:log|record|history)/i.test(s)))
   return {operation:'query' as const,kind:water?'water' as const:specific||'summary' as const,when,yesterday};
 if(other||query||/មិនទាន់|មិនបាន|not yet|didn't|haven't|សូមឱ្យ|ត្រូវផឹក|គួរផឹក|រំលឹក|\bremind\b/i.test(s))return null;
 s=s.replace(logPrefix,'').replace(/[។!.,]+$/g,'').trim();
 const human=/^(?:(?:ថ្ងៃនេះ|ម្សិលមិញ)\s*)?(?:ខ្ញុំ|បង)?\s*(?:បាន)?\s*(?:ផឹក|ញ៉ាំ|ហូប|បរិភោគ)/u.test(s)||/^i\s+(?:have\s+)?(?:drank|drunk|ate|eaten|had)\b/i.test(s);
 if(!human||(!water&&!meal))return null;
 const confirmed=/រួច(?:ហើយ)?|ហើយ|\bi (?:have )?(?:drank|drunk|ate|eaten|had)\b/i.test(s);
 if(!confirmed)return null;
 if(water){
   const number=s.match(/([០-៩0-9]+|ប្រាំមួយ|ប្រាំពីរ|ប្រាំបី|ប្រាំបួន|មួយ|ពីរ|បី|បួន|ប្រាំ|ដប់|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:ដង|កែវ|times?|glasses?)/i);
   const total=!!number&&/សរុប|ថ្ងៃនេះ|ម្សិលមិញ|today|yesterday|total/i.test(s)&&!/បន្ថែម|another|more/i.test(s);
   return {operation:'log' as const,kind:'water' as const,when,yesterday,quantity:number?parseNumber(number[1]):1,total};
 }
 const hour=date.getHours();
 const kind=specific||(hour<11?'meal-breakfast':hour<17?'meal-lunch':'meal-dinner');
 return {operation:'log' as const,kind,when,yesterday,quantity:1,total:false};
}
export function healthResponse(day:HealthDay|undefined,kind:HealthKind|'summary',yesterday:boolean,language:string,logged=false){
 const en=language==='en',when=en?(yesterday?'Yesterday':'Today'):(yesterday?'ម្សិលមិញ':'ថ្ងៃនេះ');
 const n=day?.water||0;
 if(kind==='water'){
  if(logged)return en?`Recorded. ${when} you have confirmed ${n} drinks of water.`:`បាទ ខ្ញុំបានកត់ត្រារួចហើយ។ ${when}អ្នកបានបញ្ជាក់ថាផឹកទឹក ${n} ដង។`;
  return en?(n?`${when} you confirmed drinking water ${n} times.`:`${when} I have no confirmed water records.`):(n?`${when}អ្នកបានបញ្ជាក់ថាផឹកទឹក ${n} ដងហើយ។`:`${when}ខ្ញុំមិនទាន់មានកំណត់ត្រាផឹកទឹករបស់អ្នកទេ។`);
 }
 if(kind!=='summary'){
   const confirmed=Boolean(day&&Object.hasOwn(day.meals,kind));
   const time=day?.meals[kind],clock=typeof time==='number'?new Date(time).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'';
   return en?(confirmed?`${logged?'Recorded. ':''}${when} you confirmed ${EN_LABEL[kind]}${clock?' at '+clock:''}.`:`${when} I have no confirmation of ${EN_LABEL[kind]}.`):(confirmed?`${logged?'បាទ ខ្ញុំបានកត់ត្រា។ ':''}${when}អ្នកបានបញ្ជាក់ថាហូបអាហារ${MEAL_LABEL[kind]}រួចហើយ${clock?' នៅម៉ោង '+clock:''}។`:`${when}ខ្ញុំមិនទាន់មានការបញ្ជាក់អាហារ${MEAL_LABEL[kind]}ទេ។`);
 }
 const labels=MEAL_IDS.filter(k=>day&&Object.hasOwn(day.meals,k)).map(k=>en?EN_LABEL[k]:MEAL_LABEL[k]);
 return en?`${when}: ${n} confirmed water drinks. Meals confirmed: ${labels.join(', ')||'none yet'}.`:`${when}មានកំណត់ត្រាផឹកទឹក ${n} ដង។ អាហារដែលបានបញ្ជាក់៖ ${labels.join(' និង ')||'មិនទាន់មាន'}។`;
}
