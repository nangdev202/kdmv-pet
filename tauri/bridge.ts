// Tauri transport for the shared 3D renderer. A separate preview profile prevents corrupting Electron data.
import {freshStats,act,mood,power,exert,tooTired} from '../src/brain.js';
import {createDesktop,type Area,type Point} from '../src/desktop.js';
import {createDaily,DAILY_DEFAULTS} from '../src/daily.js';
import {createVoice,VOICE_DEFAULTS,WAKE_REPLY} from '../src/voice.js';
import {quickReply} from '../src/quick-replies.js';
import {lookupAnswer,rememberAnswer,rememberExchange} from '../src/answer-cache.js';

const api=(window as any).__TAURI__;
const invoke=(cmd:string,args:Record<string,any>={})=>api.core.invoke(cmd,args);
const subscribers=new Map<string,Array<(x:any)=>void>>();
const emit=(channel:string,payload?:any)=>{for(const handler of subscribers.get(channel)||[])handler(payload);};
const initial={petName:'Po',kind:'panda',stats:freshStats(),theme:'mint',color:'#8fd6b1',second:'#ffffff',pattern:'none',surface:'auto',style:'',build:'slim',size:1,accessory:'none',chosen:'none',weather:'snow',weatherAmount:1,memory:[] as string[],legacyMemoryImported:false,food:'bamboo',level:1,rewards:{},activity:'calm',effect:'sparkles',threeD:true,sleeping:false,fullChat:false,sounds:true,walking:true,follow:false,stayPut:true,perch:null as Point|null,settings:{replyIn:'km',engine:'standard',wakeWord:false,useModels:true,skillEvery:0,stayPut:true,effect:'sparkles',musicMoodMode:'auto',musicEvery:0,singEvery:0,singVoice:false,nightSleep:true,sleepStart:22,sleepEnd:6,...VOICE_DEFAULTS,...DAILY_DEFAULTS},...VOICE_DEFAULTS,...DAILY_DEFAULTS,wakeWord:false,voiceVersion:0,reminders:[] as any[],todos:[] as any[],countdowns:[] as any[],today:{},answerCache:[],chatHistory:[]};
let state:any={...initial,settings:{...initial.settings}},battery:any=null,chatOpen=false,wakeUntil=0;
// A friendly companion stays cheerful at rest; needs remain tracked separately.
const companionMood=()=>{const current=mood(state.stats);return ['sad','bored','hungry','idle','content'].includes(current)?'happy':current;};
let speechInstalled=false;
const update=()=>emit('state',{...state,mood:companionMood(),wakeWord:state.wakeWord&&speechInstalled});
let persistQueue=Promise.resolve(),unreadable=false;
function save(){if(unreadable)return;const snapshot=JSON.parse(JSON.stringify(state));persistQueue=persistQueue.then(()=>invoke('save_profile',{profile:snapshot})).catch(console.error);}
let manualSleep=false;
function wake(){manualSleep=false;state.sleeping=false;wakeUntil=Date.now()+30000;update();}

// ---- the window ----
let areas:Area[]=[],hidden=false,ignoring=true,pressed=false,lastPointer='';
const desktop=createDesktop({data:()=>state,busy:()=>chatOpen||state.sleeping||daily.focusing(),areas:()=>areas,
 move:(x,y)=>void invoke('move_window',{x,y}).catch(console.warn),send:emit,save:()=>save(),now:()=>performance.now(),random:Math.random});
const cursorAt=():Promise<Point>=>invoke('cursor');
function applySize(){const size=[0.8,1,1.25].includes(state.size)?state.size:1;state.size=size;void invoke('resize_window',{...desktop.resize(size),zoom:size});}
function ignoreMouse(ignore:boolean){ignoring=ignore;void invoke('ignore_mouse',{ignore}).catch(console.warn);}
// A click-through window hears nothing from the mouse, so the page is told where the cursor is.
function point(cursor:Point){
 const at=desktop.position(),x=(cursor.x-at.x)/state.size,y=(cursor.y-at.y)/state.size,key=`${Math.round(x)},${Math.round(y)}`;
 if(pressed||key===lastPointer||(!ignoring&&document.hasFocus()))return;
 lastPointer=key;
 (document.elementFromPoint(x,y)||document.body).dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:x,clientY:y,screenX:cursor.x,screenY:cursor.y}));
}
window.addEventListener('pointerdown',()=>{pressed=true;},true);
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,()=>{pressed=false;},true);
let weatherKey='';
async function updateWeather(){
 const area=areas[0];if(!area)return;
 const month=new Date().getMonth()+1;
 const mode=state.weather==='season'?(month===12||month<=2?'snow':month<=5?'petals':month<=10?'rain':'leaves'):state.weather;
 const key=JSON.stringify([mode,state.weatherAmount,area]);if(weatherKey===key)return;
 weatherKey=key;
 try{await invoke('set_weather',{mode,amount:Number(state.weatherAmount)||1,...area});}catch(e){weatherKey='';console.warn('Po background',e);}
}
let ticks=0;
async function runDesktop(){
 try{
  if(ticks++%60===0){areas=await invoke('screen_areas');void updateWeather();}
  const cursor=await cursorAt();
  if(!hidden&&areas.length){
   desktop.frame(cursor);point(cursor);
   if(ticks%6===0){const at=desktop.position();emit('look',{x:cursor.x-(at.x+170*state.size),y:cursor.y-(at.y+490*state.size)});}
  }
 }catch(error){console.warn(error);}
 setTimeout(runDesktop,16);
}
function openChat(section?:string){wake();desktop.stop();hidden=false;void invoke('show_window');emit('open-chat');if(section!==undefined)emit('open-settings',section);}

// ---- voice ----
const bytes=(reply:ArrayBuffer)=>new Uint8Array(reply);
const voice=createVoice({data:()=>state,installed:()=>speechInstalled,
 speak:async(text,speed,cache)=>bytes(await invoke('speech_speak',{text,speed,cache})),
 transcribe:(wav,language)=>api.core.invoke('speech_transcribe',wav,{headers:{language}}),
 wake:wav=>api.core.invoke('speech_wake',wav),
 wakeClip:async()=>{const reply=await fetch('../po-wake-km.wav');if(!reply.ok)throw new Error(WAKE_REPLY);return bytes(await reply.arrayBuffer());}});
// Loading a model takes a while, so it starts before the first words need it.
function warm(language=state.language){if(speechInstalled)void invoke('speech_warm',{language}).catch(console.warn);}
function listen(){openChat();emit('listen');}

// ---- reminders, to-dos and timers ----
const daily=createDaily({data:()=>state,nightAsleep:()=>state.sleeping&&!manualSleep,save:()=>{save();void trayMenu();},now:()=>Date.now(),
 wake:()=>{wake();desktop.stop();},focusDone:()=>emit('react','celebrating'),
 show:({notify,...alert})=>{
  void invoke('reveal_window');emit('alert',alert);
  if(notify)void invoke('notify',{title:state.petName,body:alert.text}).catch(console.warn);
 }});
function startDaily(){
 setInterval(()=>{daily.everySecond();emit('badge',[...daily.badge(),`⚡ ${Math.round(state.stats.energy)}%`].map(part=>part.replace(/\s/g,'\u00a0')).join('\u00a0\u00b7 '));},1000);
 setInterval(()=>void invoke('idle_seconds').then((idle:number)=>daily.care(idle)).catch(console.warn),5000);
}
function openPanel(channel:'open-reminders'|'open-day',payload=''){openChat();emit(channel,payload);}
function dailyMenu():any[]{
 const reminders=daily.list().slice(0,20).map((r:any)=>({text:`${r.title.slice(0,40)}  (${r.when})`,items:[{text:'Edit…',action:()=>openPanel('open-reminders',r.id)},{text:'Delete',action:()=>void daily.deleteReminder(r.id)}]}));
 return [
  {text:'Reminders',items:[{text:'➕ New reminder…',action:()=>openPanel('open-reminders')},{item:'Separator'},...(reminders.length?reminders:[{text:'None yet',enabled:false}])]},
  {text:'To-dos & countdowns…',action:()=>openPanel('open-day')},
  {text:'Focus timer',items:daily.focusing()?[{text:'Stop',action:()=>{daily.stopFocus();void trayMenu();}}]:[15,25,50].map(minutes=>({text:`${minutes} minutes`,action:()=>{daily.startFocus('focus',minutes);void trayMenu();}}))},
  {text:'Timer',items:[3,5,10,30].map(minutes=>({text:`${minutes} minutes`,action:()=>daily.timer(minutes)}))},
  {text:daily.stopwatching()?'Stop stopwatch':'Start stopwatch',action:()=>{daily.toggleStopwatch();void trayMenu();}},
  {text:'Quiet mode (no chatter or sounds)',checked:Boolean(state.quiet),action:()=>change('quiet',!state.quiet)},
 ];
}

// ---- menus ----
function change(key:string,value:any){
 state[key]=value;if(key in state.settings)state.settings[key]=value;
 if(key==='wakeWord'&&value)warm('en-US');
 if(key==='walking'||key==='follow')desktop.stop();
 if(key==='stayPut'&&!value)state.perch=null;
 if(key==='size')applySize();
 if(key==='weather'||key==='weatherAmount')void updateWeather();
 update();save();void trayMenu();
}
function trick(name:string){
 if(state.sleeping)wake();
 if(name==='running')return desktop.startMoving(true);
 if(name==='sprinting')return desktop.startMoving('sprint');
 if(name==='fly')desktop.takeOff((window as any).SKILLS.fly[1]);
 if(name==='swim'||name==='hop'||name==='skate')desktop.startMoving(false);
 emit('react',name);
}
function menuItems():any[]{
 const {SKILLS,FEELINGS}=window as any,line={item:'Separator'};
 const check=(text:string,key:string)=>({text,checked:Boolean(state[key]),action:()=>change(key,!state[key])});
 const choice=(text:string,key:string,values:Record<string,any>)=>({text,items:Object.entries(values).map(([label,value])=>({text:label,checked:state[key]===value,action:()=>change(key,value)}))});
 const action=(name:string)=>({text:SKILLS?.[name]?.[0]||FEELINGS?.[name]?.[0]||name,action:()=>trick(name)});
 return [
  {text:`Chat with ${state.petName}`,accelerator:'CmdOrCtrl+Alt+P',action:()=>openChat()},
  {text:`Talk to ${state.petName}`,accelerator:'CmdOrCtrl+Alt+V',action:listen},
  {text:`Listen for “Hey ${state.petName}”`,enabled:speechInstalled,checked:Boolean(state.wakeWord),action:()=>change('wakeWord',!state.wakeWord)},
  line,
  {text:'Feed',action:()=>pet.care('feed')},
  {text:'Play',action:()=>{if(pet.care('play'))trick('ball');}},
  {text:'Drink water',action:()=>pet.care('water')},
  {text:state.sleeping?'Wake up':'Sleep',action:()=>{if(state.sleeping)wake();else{manualSleep=true;state.sleeping=true;desktop.stop();update();}void trayMenu();}},
  line,
  {text:'Do an action',items:['sitting','standing','running','sprinting','climbing','waterplay','wave','dancing','jumping','spinning','nodding','shakinghead','lookingaround','fly'].map(action)},
  {text:'Feelings',items:['happy','sad','laughing','angry','shy','surprised','curious','love','celebrating','bored','yawning'].map(action)},
  {text:'Movement',items:[choice('Activity','activity',{Calm:'calm',Normal:'normal',Lively:'lively'}),line,check('Walk around','walking'),check('Follow my mouse','follow'),check('Stay where I put it','stayPut'),{text:'Send back to the bottom',action:()=>change('perch',null)}]},
  ...dailyMenu(),
  line,
  {text:'Weather',items:[choice('Scene','weather',{Snow:'snow',Rain:'rain',Petals:'petals',Leaves:'leaves',Fireworks:'fireworks',Season:'season',Off:'off'}),choice('Amount','weatherAmount',{Light:0.5,Normal:1,Heavy:2})]},
  choice('Size','size',{Small:0.8,Normal:1,Large:1.25}),
  {text:'Customize Po & styles…',action:()=>{openChat();emit('open-look');}},
  {text:'All settings…',action:()=>openChat('')},
  line,
  {text:'Hide / show Po',accelerator:'CmdOrCtrl+Alt+H',action:()=>void invoke('hide_toggle')},
  {text:'Quit Po',action:()=>void invoke('quit')},
 ];
}
let trayQueue=Promise.resolve(),oldTrayMenu:any=null;
function trayMenu(){
 trayQueue=trayQueue.then(async()=>{
  const tray=await api.tray.TrayIcon.getById('po'),menu=await api.menu.Menu.new({items:menuItems()});
  await tray?.setMenu(menu);await oldTrayMenu?.close();oldTrayMenu=menu;
 }).catch(console.warn);
 return trayQueue;
}
function notReady(feature:string){emit('alert',{text:feature+' នឹងភ្ជាប់ក្នុងដំណាក់កាលបន្ទាប់នៃ Tauri។',quiet:true});}
function record(question:string,answer:any){state.chatHistory=rememberExchange(state.chatHistory,question,answer.text||'');save();}
const pet:any={
 on(channel:string,handler:(x:any)=>void){subscribers.set(channel,[...(subscribers.get(channel)||[]),handler]);},
 async ready(){try{const old=await invoke('load_profile');if(old)state={...initial,...old,settings:{...initial.settings,...old.settings,wakeWord:Boolean(old.wakeWord)}};
 // Voice was not there before, so a profile from then takes its usual settings.
 if(old&&!old.voiceVersion){Object.assign(state,VOICE_DEFAULTS);Object.assign(state.settings,VOICE_DEFAULTS);}state.voiceVersion=1;
 if(!state.legacyMemoryImported){
   const previous=await invoke('legacy_memory');
   const arr=(v:any)=>Array.isArray(v)?v:[];
   state.memory=[...new Set([...arr(state.memory),...arr(previous.memory)].filter(x=>typeof x==='string'))].slice(0,30);
   state.answerCache=[...new Map([...arr(previous.answerCache),...arr(state.answerCache)].filter(x=>x&&x.key&&x.text).map(x=>[x.key,x])).values()].sort((a:any,b:any)=>b.at-a.at).slice(0,120);
   state.chatHistory=[...new Map([...arr(previous.chatHistory),...arr(state.chatHistory)].filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string').map(x=>[JSON.stringify([x.role,x.at,x.content]),x])).values()].sort((a:any,b:any)=>a.at-b.at).slice(-400);
   state.legacyMemoryImported=true;save();
 }
 }catch(error){unreadable=true;console.error(error);}speechInstalled=await invoke('speech_installed');if(state.wakeWord)warm('en-US');areas=await invoke('screen_areas');desktop.start();applySize();ignoreMouse(true);void runDesktop();startDaily();void trayMenu();update();emit('alert',{text:'ប៉ូ នៅទីនេះហើយ។',quiet:true});if(unreadable)emit('alert',{text:'⚠️ The saved profile could not be read. Changes will not be saved.',quiet:true});},
 chatOpen(open:boolean){chatOpen=open;if(open){wake();desktop.stop();}},
 async chat(message:string){const lang=state.settings.replyIn;const reply=quickReply(message,{now:new Date(),language:lang,battery,name:state.petName});
   if(reply){record(message,{text:reply});return {text:reply,emotion:'happy',quick:true};}
   const facts=Array.isArray(state.memory)?state.memory:(state.memory=[]);
   const fact=message.match(/^(?:remember that|remember|សូមចងចាំថា|ចងចាំថា)\s*(.+)$/iu)?.[1];
   if(fact){
     const clean=fact.trim().slice(0,150);
     if(/password|api.?key|ពាក្យសម្ងាត់/i.test(clean))return {text:lang==='en'?'I cannot save secrets.':'ខ្ញុំមិនរក្សាទុកពាក្យសម្ងាត់ទេ។',quick:true,emotion:'curious'};
     if(clean&&!facts.includes(clean)){facts.push(clean);if(facts.length>30)facts.shift();}
     const text=lang==='en'?'I will remember that.':'បាទ ខ្ញុំចងចាំរឿងនេះហើយ។';record(message,{text});return {text,emotion:'happy',quick:true};
   }
   if(/^(?:what do you remember|what have you remembered|តើអ្នកចងចាំអ្វីខ្លះ|ចងចាំអ្វីខ្លះ)[?។]?$/iu.test(message.trim())){
     const text=facts.length?facts.join('\n'):(lang==='en'?'I have no saved facts yet.':'ខ្ញុំមិនទាន់មានព័ត៌មានដែលអ្នកបានឱ្យចងចាំទេ។');
     return {text,emotion:'happy',quick:true};
   }
   const saved=lookupAnswer(state.answerCache,message,lang);if(saved){record(message,saved);return {...saved,quick:true};}
   try {const text=await invoke('local_chat',{message,language:lang,context:JSON.stringify({facts,history:state.chatHistory.slice(-16)})}); const result={text,emotion:'happy'};state.answerCache=rememberAnswer(state.answerCache,message,lang,result);record(message,result);return result;}catch(error){return {text:'AI Local មិនទាន់អាចឆ្លើយបាន៖ '+String(error),emotion:'sad'};}
 },
 care(action:string){if(action==='wake-pet'){wake();action='pet';}else if(state.sleeping&&action!=='pet')wake();if(tooTired(state.stats,action)){emit('react','tired');return false;}state.stats=act(state.stats,action);if(action==='water')emit('alert',{text:`💧 ${daily.count('water')}/8`,quiet:true});emit('react',action==='feed'?'eating':action==='play'?'happy':'love');update();save();return true;},
 setSetting(key:string,value:any){if(!(key in state.settings))return;if(key==='engine'&&value!=='standard'){notReady('Gemini voice');update();return;}change(key,value);},
 customize(key:string,value:any){if(key==='pet')return; if(key==='name')state.petName=value;else{state[key]=value;if(key==='accessory')state.chosen=value;}if(key==='size')applySize();update();save();void trayMenu();},
 battery(value:any){battery={level:Math.round(value.level*100),charging:!!value.charging};},
 copy(text:string){navigator.clipboard?.writeText(text).catch(()=>notReady('Clipboard'));},
 speak:(text:string,trying?:boolean,localOnly?:boolean)=>voice.speak(text,trying,localOnly),warmVoice(){warm();},
 async wakeCheck(wav:Uint8Array){const heard=await voice.wakeCheck(wav);if(heard)openChat();return heard;},transcribe:(wav:Uint8Array)=>voice.transcribe(wav),
 menu(){void api.menu.Menu.new({items:menuItems()}).then(async(menu:any)=>{await menu.popup();}).catch(console.warn);},
 drag(on:boolean){if(on&&state.sleeping)wake();void cursorAt().then(cursor=>on?desktop.dragStart(cursor):desktop.dragEnd(cursor));},ignoreMouse,musicState(){},ambientMusic(){},
 async reminders(){return daily.list();},async saveReminder(asked:any){return daily.saveReminder(asked);},async deleteReminder(id:string){return daily.deleteReminder(id);},
 async day(){return daily.day();},async addTodo(text:string){daily.addTodo(text);return daily.day();},
 async removeTodo(text:string,done:boolean){if(done)emit('react','celebrating');return daily.removeTodo(text,done);},
 async addCountdown(title:string,date:string){return daily.addCountdown(title,date);},async removeCountdown(id:string){return daily.removeCountdown(id);},
 addTask(text:string){if(daily.addTodo(text))daily.announce('📝 Added to your list.',{reminder:false});},
 timer(minutes:number,text?:string){daily.timer(minutes,text);},
 async singVoice(){return {}},
 voiceCacheOpen:()=>invoke('voice_cache_open'),async voiceCacheClear(){await invoke('voice_cache_clear');return 'បានសម្អាតសំឡេង Cache រួចហើយ។';},
 async calendarSync(){return 'Calendar integration is pending in Tauri';},async calendarDisconnect(){return 'Calendar disconnected';},
 async saveKey(){return 'Online API settings are not migrated yet.';},
};
for (const method of ['musicTrack','openKeyPage','look','file','clip'])pet[method]=async()=>{notReady(method);return {error:'Not migrated yet',text:'មុខងារនេះមិនទាន់ភ្ជាប់ក្នុង Tauri preview។'};};
(window as any).pet=pet;
api.event.listen('po-open-chat',()=>openChat());
api.event.listen('po-listen',()=>listen());
document.addEventListener('visibilitychange',()=>{hidden=document.hidden;});
setInterval(()=>{const h=new Date().getHours(),start=state.settings.sleepStart,end=state.settings.sleepEnd;const night=state.settings.nightSleep&&start!==end&&(start<end?h>=start&&h<end:h>=start||h<end);if(manualSleep){}else if(night&&!chatOpen&&Date.now()>wakeUntil){if(!state.sleeping){state.sleeping=true;update();}}else if(!night&&state.sleeping){state.sleeping=false;update();}if(!state.sleeping&&desktop.moving())state.stats=exert(state.stats,1,desktop.moving());state.stats.energy=power(state.stats.energy,1,{asleep:state.sleeping,drainSeconds:14400,fillSeconds:300});},1000);
if(new URLSearchParams(location.search).get('view')==='weather'){(window as any).weatherEffects={onStep:()=>{}};}
const script=document.createElement('script');script.src='view.js';document.body.appendChild(script);
