// Tauri transport for the shared 3D renderer. A separate preview profile prevents corrupting Electron data.
import {freshStats,act,mood,power,exert,tooTired} from '../src/brain.js';
import {createDesktop,outsidePanelPress,createPanelDismissal,type Area,type Point} from '../src/desktop.js';
import {createDaily,DAILY_DEFAULTS,startupReview,plannerQuestion,plannerResponse,type Announcement} from '../src/daily.js';
import {createNoticeSpacing} from '../src/notice-spacing.js';
import {createVoice,VOICE_DEFAULTS,WAKE_REPLY} from '../src/voice.js';
import {quickReply,metricIntent,startupGreeting,petActionIntent,reminderIntent,clockReminderIntent} from '../src/quick-replies.js';
import {shutdownIntent} from '../src/shutdown-intent.js';
import {pcQuestion,pcAnswer} from '../src/pc-questions.js';
import {lookupAnswer,rememberAnswer,rememberExchange} from '../src/answer-cache.js';
import {createDayNapCycle,sleepPoseForHour} from '../src/alerts.js';

const api=(window as any).__TAURI__;
const invoke=(cmd:string,args:Record<string,any>={})=>api.core.invoke(cmd,args);
const subscribers=new Map<string,Array<(x:any)=>void>>();
const emit=(channel:string,payload?:any)=>{for(const handler of subscribers.get(channel)||[])handler(payload);};
const initial={petName:'Po',kind:'panda',stats:freshStats(),theme:'mint',color:'#8fd6b1',second:'#ffffff',pattern:'none',surface:'auto',style:'',build:'slim',size:1,accessory:'none',chosen:'none',weather:'snow',weatherAmount:1,memory:[] as string[],legacyMemoryImported:false,customApi:{'custom-local':{base:'http://127.0.0.1:11434/v1',model:'gemma4:12b',enabled:false,useKey:false},'custom-online':{base:'',model:'',enabled:false,useKey:false}},food:'bamboo',level:1,rewards:{},activity:'calm',effect:'sparkles',threeD:true,sleeping:false,sleepPose:'normal',fullChat:false,uiTheme:'auto',sounds:true,walking:true,follow:false,stayPut:true,perch:null as Point|null,settings:{fullChat:false,uiTheme:'auto',size:1,weather:'snow',weatherAmount:1,activity:'calm',walking:true,follow:false,replyIn:'km',engine:'standard',wakeWord:false,useModels:true,skillEvery:0,stayPut:true,effect:'sparkles',musicMoodMode:'auto',musicEvery:0,singEvery:0,singVoice:false,dayNap:true,nightSleep:true,sleepStart:22,sleepEnd:6,...VOICE_DEFAULTS,...DAILY_DEFAULTS},...VOICE_DEFAULTS,...DAILY_DEFAULTS,wakeWord:false,voiceVersion:0,reminders:[] as any[],todos:[] as any[],countdowns:[] as any[],today:{},answerCache:[],chatHistory:[]};
let state:any={...initial,settings:{...initial.settings}},battery:any=null,chatOpen=false,wakeUntil=0;
// A friendly companion stays cheerful at rest; needs remain tracked separately.
const companionMood=()=>{const current=mood(state.stats);return ['sad','bored','hungry','idle','content'].includes(current)?'happy':current;};
let speechInstalled=false;
const update=()=>emit('state',{...state,mood:companionMood(),wakeWord:state.wakeWord&&speechInstalled,petWater:daily.petWaterStatus()});
let shutdownUntil=0;
let persistQueue=Promise.resolve(),unreadable=false;
function save(){if(unreadable)return;const snapshot=JSON.parse(JSON.stringify(state));persistQueue=persistQueue.then(()=>invoke('save_profile',{profile:snapshot})).catch(console.error);}
let manualSleep=false,speakingNow=false,dayNapping=false,lastIdleSeconds=0;
const dayNapCycle=createDayNapCycle();
const preferredSleepPose=()=>sleepPoseForHour(new Date().getHours(),Number(state.settings.sleepStart??22),Number(state.settings.sleepEnd??6));
function wake(){manualSleep=false;dayNapping=false;dayNapCycle.cancel(Date.now());state.sleeping=false;wakeUntil=Date.now()+30000;update();}


// ---- the window ----
let areas:Area[]=[],hidden=false,ignoring=true,pressed=false,lastPointer='',nativeMotionX:number|null=null,moveSequence=0,manualActionUntil=0;
const desktop=createDesktop({data:()=>state,busy:()=>chatOpen||state.sleeping||daily.focusing()||performance.now()<manualActionUntil,areas:()=>areas,
 move:(x,y)=>{const sequence=++moveSequence;void invoke('move_window',{x,y}).then(()=>{if(sequence===moveSequence)nativeMotionX=x;}).catch(console.warn);},send:emit,save:()=>save(),now:()=>performance.now(),random:Math.random});
function attend(){
 if(state.sleeping)wake();
 manualActionUntil=Math.max(manualActionUntil,performance.now()+3200);
 desktop.stop();emit('attention');
}
let lastLeftDown=false;
const panelDismissal=createPanelDismissal();
const cursorAt=():Promise<Point&{leftDown?:boolean;leftPressCount?:number|null}>=>invoke('cursor',{trackOutsideClick:chatOpen});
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
let weatherKey='',windBusy=false;
async function refreshWind(){
 if(windBusy||state.weather==='off'||!weatherKey)return;
 windBusy=true;try{await invoke('wind_snapshot');}catch{}finally{windBusy=false;}
}
setInterval(()=>void refreshWind(),30*60000);
async function updateWeather(){
 const area=areas[0];if(!area)return;
 const month=new Date().getMonth()+1;
 const mode=state.weather==='season'?(month===12||month<=2?'snow':month<=5?'petals':month<=10?'rain':'leaves'):state.weather;
 const key=JSON.stringify([mode,state.weatherAmount,area]);if(weatherKey===key)return;
 weatherKey=key;
 try{await invoke('set_weather',{mode,amount:Number(state.weatherAmount)||1,...area});if(mode!=='off')void refreshWind();}catch(e){weatherKey='';console.warn('Po background',e);}
}
let ticks=0;
async function runDesktop(){
 try{
  if(ticks++%60===0){areas=await invoke('screen_areas');void updateWeather();}
  const cursor=await cursorAt();
  // The transparent window is click-through outside controls, so external clicks
  // may not produce a DOM event. Detect just the rising left-button edge.
  const down=Boolean(cursor.leftDown);
  const newPress=panelDismissal.sample(performance.now(),down,cursor.leftPressCount);
  if(down&&!lastLeftDown&&ignoring&&!pressed){
    const at=desktop.position(),x=(cursor.x-at.x)/state.size,y=(cursor.y-at.y)/state.size;
    const element=document.elementFromPoint(x,y);
    const hit=element?.id==='pet3d'?(window as any).pet3dHit?.(x,y):Boolean(element?.closest('#creature .body'));
    if(hit){ignoreMouse(false);attend();}
  }
  if(newPress&&chatOpen){
    const panel=document.getElementById('panel'),at=desktop.position();
    const x=(cursor.x-at.x)/state.size,y=(cursor.y-at.y)/state.size;
    const box=panel?.getBoundingClientRect();
    const target=document.elementFromPoint(x,y);
    const ownUI=target?.closest('#panel,#bubble,#status,#care-question,#creature');
    if(box&&!ownUI&&outsidePanelPress({x,y},box,newPress)){
      emit('close-outside');
    }
  }
  lastLeftDown=down;
  if(!hidden&&areas.length){
   desktop.frame(cursor);const motion=desktop.motion();(window as any).poMotion={...motion,nativeX:nativeMotionX??Math.round(motion.x)};point(cursor);
   if(ticks%6===0){const at=desktop.position();emit('look',{x:cursor.x-(at.x+170*state.size),y:cursor.y-(at.y+490*state.size)});}
  }
 }catch(error){console.warn(error);}
 setTimeout(runDesktop,16);
}
function openChat(section?:string){wake();desktop.stop();hidden=false;void invoke('show_window').catch(console.warn);emit('open-chat',section===undefined?'typing':'');if(section!==undefined)emit('open-settings',section);}

// ---- voice ----
const bytes=(reply:ArrayBuffer|number[])=>new Uint8Array(reply as ArrayBuffer);
const voice=createVoice({data:()=>state,installed:()=>speechInstalled,
 speak:async(text,speed,cache)=>bytes(await invoke('speech_speak',{text,speed,cache})),
 transcribe:(wav,language)=>invoke('speech_transcribe',{audio:Array.from(wav),language}),
 wake:wav=>invoke('speech_wake',{audio:Array.from(wav)}),
 wakeClip:async()=>{const reply=await fetch('../po-wake-km.wav');if(!reply.ok)throw new Error(WAKE_REPLY);return bytes(await reply.arrayBuffer());}});
// Loading a model takes a while, so it starts before the first words need it.
const warmed=new Set<string>();
function warm(language=state.language){if(!speechInstalled||warmed.has(language))return;warmed.add(language);void invoke('speech_warm',{language}).catch(error=>{warmed.delete(language);console.warn(error);});}
function listen(){openChat();emit('listen');}

// ---- reminders, to-dos and timers ----
const daily=createDaily({data:()=>state,nightAsleep:()=>state.sleeping&&state.sleepPose==='normal'&&!manualSleep,save:()=>{save();void trayMenu();},now:()=>Date.now(),
 wake:()=>{wake();desktop.stop();},focusDone:()=>emit('react','celebrating'),cancelBattery:token=>emit('cancel-battery-warning',token),cancelCareQuestion:(id,text,quiet)=>emit('care-question-done',{id,text,quiet}),
 show:(alert)=>{
  // Only automated reminders use the cadence; user-requested chat/action replies stay immediate.
  if(alert.reminderVoice!==undefined||alert.careQuestion||alert.batteryToken)noticeSpacing.enqueue(alert);
  else presentNotice(alert);
 }});
function presentNotice({notify,...alert}:Announcement,noticeId?:number){
 void invoke('reveal_window');emit('alert',{...alert,noticeId});
 if(notify)void invoke('notify',{title:state.petName,body:alert.text}).catch(console.warn);
}
const noticeSpacing=createNoticeSpacing<Announcement>({now:()=>performance.now(),
 valid:(alert)=>alert.batteryToken?daily.batteryWarningActive(alert.batteryToken):alert.careQuestion?daily.careQuestionActive(alert.careQuestion.id):true,
 show:presentNotice
});
let metricBusy=false,batteryBusy=false;
async function checkBattery(){if(batteryBusy)return;batteryBusy=true;try{const reading=await invoke('battery_snapshot');battery=reading;daily.batteryCheck(reading);}catch(error){daily.batteryCheck(null);console.warn('Battery reading unavailable');}finally{batteryBusy=false;}}
async function batteryPoll(){await checkBattery();setTimeout(()=>void batteryPoll(),battery&&battery.level<=25?1500:10000);}
async function refreshMetrics(automatic=false){
 if(metricBusy||(!chatOpen&&!automatic))return;metricBusy=true;
 try{const m:any=await invoke('system_snapshot');if(m.battery&&!battery)battery=m.battery;if(automatic)daily.systemCheck(m);
 const parts=[m.battery?`🔋 ${m.battery.level}%`:'',m.cpu==null?'':`CPU ${m.cpu}%`,m.ram==null?'':`RAM ${m.ram}%`,m.brightness==null?'':`☀ ${m.brightness}%`,m.temperature==null?'':`🌡 ${Number(m.temperature).toFixed(1)}°C`].filter(Boolean);
 emit('usage',parts.join(' · ')||'ព័ត៌មានប្រព័ន្ធមិនទាន់មាន');}catch{}finally{metricBusy=false;}
}
let dailyStarted=false;
function startDaily(){
 if(dailyStarted)return;
 dailyStarted=true;
 noticeSpacing.postpone();
 daily.everySecond();
 void batteryPoll();
 setInterval(()=>void refreshMetrics(),15000);
 void refreshMetrics(true);
 void invoke('idle_seconds').then((idle:number)=>daily.care(idle)).catch(console.warn);
 setInterval(()=>void refreshMetrics(true),60000);
 let lastCheck=Date.now();setInterval(()=>{const now=Date.now(),elapsed=Math.min(10,(now-lastCheck)/1000);lastCheck=now;void invoke('idle_seconds').then((idle:number)=>{lastIdleSeconds=idle;if(idle<120){daily.count('computerMinutes',elapsed/60);save();}}).catch(console.warn);},5000);
 setInterval(()=>{daily.everySecond();noticeSpacing.pump();const badges=daily.badge();if(!badges.some(b=>b.startsWith('⏰')))badges.push(`⚡ ${Math.round(state.stats.energy)}%`);emit('badge',badges.map(part=>part.replace(/\s/g,'\u00a0')).join('\u00a0\u00b7 '));},1000);
 setInterval(()=>void invoke('idle_seconds').then((idle:number)=>daily.care(idle)).catch(console.warn),5000);
}
let startupPhase:'idle'|'greeting'|'review'|'finished'='idle';
function startupPhaseDone(phase:string){
 if(phase!==startupPhase)return;
 if(phase==='greeting'){
   startupPhase='review';
   const text=unreadable?'មិនអាចពិនិត្យការរំលឹកដែលបានរក្សាទុកទេ។':startupReview(state,Date.now(),state.settings.replyIn);
   emit('startup-notice',{phase:'review',text,quiet:!state.speakReminders||state.quiet});
 }else if(phase==='review'){
   startupPhase='finished';startDaily();if(state.wakeWord)warm();
 }
}
function openPanel(channel:'open-reminders'|'open-day',payload=''){openChat();emit(channel,payload);}
function dailyMenu():any[]{
 const reminders=daily.list().slice(0,20).map((r:any)=>({text:`${r.title.slice(0,40)}  (${r.when})`,items:[{text:'កែសម្រួល…',action:()=>openPanel('open-reminders',r.id)},{text:'លុប',action:()=>void daily.deleteReminder(r.id)}]}));
 return [
  {text:'ការរំលឹកប្រចាំថ្ងៃ…',action:()=>openChat('Daily')},
  {text:'សាកសំឡេងរំលឹក',action:()=>daily.announce('🧘 You have been busy for a while. Stand up and stretch with me!',{notify:true})},
  {text:'ការរំលឹក',items:[{text:'➕ បន្ថែមការរំលឹក…',action:()=>openPanel('open-reminders')},{item:'Separator'},...(reminders.length?reminders:[{text:'មិនទាន់មាន',enabled:false}])]},
  {text:'ការងារ និងរាប់ថយក្រោយ…',action:()=>openPanel('open-day')},
  {text:'ផ្ដោតអារម្មណ៍',items:daily.focusing()?[{text:'បញ្ឈប់',action:()=>{daily.stopFocus();void trayMenu();}}]:[15,25,50].map(minutes=>({text:`${minutes} នាទី`,action:()=>{daily.startFocus('focus',minutes);void trayMenu();}}))},
  {text:'កំណត់ពេល',items:[3,5,10,30].map(minutes=>({text:`${minutes} នាទី`,action:()=>daily.timer(minutes)}))},
  {text:daily.stopwatching()?'បញ្ឈប់នាឡិកា':'ចាប់នាឡិកា',action:()=>{daily.toggleStopwatch();void trayMenu();}},
  {text:'របៀបស្ងាត់',checked:Boolean(state.quiet),action:()=>change('quiet',!state.quiet)},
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
function holdAction(ms:number){
 manualActionUntil=performance.now()+Math.max(0,ms)+350;
 desktop.cancelAction();
 emit('manual-action',{name:'',duration:0});
}
function trick(name:string){
 if(name==='sleep'||name==='sleep-sitting'){holdAction(0);manualSleep=true;dayNapping=false;dayNapCycle.cancel(Date.now());state.sleepPose=preferredSleepPose();state.sleeping=true;update();void trayMenu();return;}
 if(state.sleeping||name==='wake')wake();
 if(name==='wake'){holdAction(0);return;}
 const {SKILLS,FEELINGS}=window as any;
 const duration=(window as any).actionDuration?.(name)||Math.max(5500,SKILLS?.[name]?.[1]||FEELINGS?.[name]?.[1]||6000);
 // Explicit action always takes priority over a prepared or automatic walking cycle.
 holdAction(duration);
 if(name==='walk')return desktop.startMoving(false);
 if(name==='running')return desktop.startMoving(true);
 if(name==='sprinting')return desktop.startMoving('sprint');
 if(name==='fly'){state.perch=null;desktop.takeOff(duration);}
 if(name==='swim'||name==='hop'||name==='skate')desktop.startMoving(false);
 emit('manual-action',{name,duration});emit('react',name);
}
function menuItems():any[]{
 const {SKILLS,FEELINGS}=window as any,line={item:'Separator'};
 const check=(text:string,key:string)=>({text,checked:Boolean(state[key]),action:()=>change(key,!state[key])});
 const choice=(text:string,key:string,values:Record<string,any>)=>({text,items:Object.entries(values).map(([label,value])=>({text:label,checked:state[key]===value,action:()=>change(key,value)}))});
 const names:Record<string,string>={walk:'ដើរ',sitting:'អង្គុយ',playfeet:'អង្គុយលេងជើងខ្លួនឯង',scratchbelly:'អេះពោះលេង',standing:'ឈរ',running:'រត់',sprinting:'រត់លឿន',climbing:'ឡើងលើ',waterplay:'លេងទឹក',wave:'គ្រវីដៃ',dancing:'រាំ',jumping:'លោត',spinning:'បង្វិលខ្លួន',nodding:'ងក់ក្បាល',shakinghead:'អង្រួនក្បាល',lookingaround:'មើលជុំវិញ',stretching:'លាតសន្ធឹងខ្លួន',sleep:'ដេក',wake:'ភ្ញាក់',thinking:'គិត',crying:'យំ',exhausted:'ហត់',hug:'ឱប',fly:'ហោះ',happy:'រីករាយ',sad:'ក្រៀមក្រំ',laughing:'សើច',angry:'ខឹង',shy:'អៀន',surprised:'ភ្ញាក់ផ្អើល',curious:'ចង់ដឹង',love:'ស្រឡាញ់',celebrating:'អបអរ',bored:'ធុញ',yawning:'ស្ងាប'};
 const action=(name:string)=>({text:names[name]||SKILLS?.[name]?.[0]||FEELINGS?.[name]?.[0]||name,action:()=>{trick(name);const command=petActionIntent(names[name]||'');if(command&&state.speakActions&&!FEELINGS?.[name])emit('action-ack',state.settings.replyIn==='en'?command.english:command.khmer);}});
 return [
  {text:`💬 ជជែកជាមួយប៉ូ`,accelerator:'CmdOrCtrl+Alt+P',action:()=>openChat()},
  {text:`🎙 និយាយជាមួយប៉ូ`,accelerator:'CmdOrCtrl+Alt+V',action:listen},
  {text:`👂 ស្តាប់ពេលហៅឈ្មោះប៉ូ`,enabled:speechInstalled,checked:Boolean(state.wakeWord),action:()=>change('wakeWord',!state.wakeWord)},
  line,
  {text:'🎋 ឱ្យអាហារ',action:()=>pet.care('feed')},
  {text:'⚽ លេង',action:()=>{if(pet.care('play'))trick('ball');}},
  {text:'💧 ផឹកទឹក',action:()=>pet.care('water')},
  {text:state.sleeping?'☀ ភ្ញាក់':'🌙 គេង',action:()=>{trick(state.sleeping?'wake':'sleep');void trayMenu();}},
  line,
  {text:'🐾 សកម្មភាព',items:['walk','sitting','playfeet','scratchbelly','standing','running','sprinting','climbing','waterplay','wave','dancing','jumping','spinning','nodding','shakinghead','lookingaround','stretching','thinking','fly','sleep','wake'].map(action)},
  {text:'😊 អារម្មណ៍',items:['happy','sad','laughing','angry','shy','surprised','curious','love','celebrating','bored','yawning','crying','exhausted','hug'].map(action)},
  {text:'⏰ ឧបករណ៍ប្រចាំថ្ងៃ',items:dailyMenu()},
  {text:'☁ អាកាសធាតុ',items:[choice('ឈុតផ្ទៃក្រោយ','weather',{'ព្រិល':'snow','ភ្លៀង':'rain','ផ្កា':'petals','ស្លឹកឈើ':'leaves','កាំជ្រួច':'fireworks','តាមរដូវ':'season','បិទ':'off'})]},
  line,
  {text:'⚙ ការកំណត់…',action:()=>openChat('')},
  line,
  {text:'◉ លាក់ / បង្ហាញប៉ូ',accelerator:'CmdOrCtrl+Alt+H',action:()=>void invoke('hide_toggle')},
  {text:'⏻ បិទប៉ូ',action:()=>void invoke('quit')},
 ];
}
let trayQueue=Promise.resolve(),oldTrayMenu:any=null,activeContextMenu:any=null;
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
 async ready(){try{const old=await invoke('load_profile');if(old)state={...initial,...old,settings:{...initial.settings,...old.settings,wakeWord:Boolean(old.wakeWord),fullChat:Boolean(old.fullChat),uiTheme:old.uiTheme||old.settings?.uiTheme||'auto',size:old.size||1,weather:old.weather||'snow',weatherAmount:old.weatherAmount||1,activity:old.activity||'calm',walking:old.walking!==false,follow:!!old.follow}};
 // Voice was not there before, so a profile from then takes its usual settings.
 if(old&&!old.voiceVersion){Object.assign(state,VOICE_DEFAULTS);Object.assign(state.settings,VOICE_DEFAULTS);}state.voiceVersion=1;
 if(state.healthCareVersion!==2){Object.assign(state,{breakMinutes:120,waterMinutes:60,mealReminders:true,temperatureReminders:true,speakReminders:true,healthCareVersion:2});Object.assign(state.settings,{breakMinutes:120,waterMinutes:60,mealReminders:true,temperatureReminders:true,speakReminders:true});save();}
 if(!state.legacyMemoryImported){
   const previous=await invoke('legacy_memory');
   const arr=(v:any)=>Array.isArray(v)?v:[];
   state.memory=[...new Set([...arr(state.memory),...arr(previous.memory)].filter(x=>typeof x==='string'))].slice(0,30);
   state.answerCache=[...new Map([...arr(previous.answerCache),...arr(state.answerCache)].filter(x=>x&&x.key&&x.text).map(x=>[x.key,x])).values()].sort((a:any,b:any)=>b.at-a.at).slice(0,120);
   state.chatHistory=[...new Map([...arr(previous.chatHistory),...arr(state.chatHistory)].filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string').map(x=>[JSON.stringify([x.role,x.at,x.content]),x])).values()].sort((a:any,b:any)=>a.at-b.at).slice(-400);
   state.legacyMemoryImported=true;save();
 }
 }catch(error){unreadable=true;console.error(error);}speechInstalled=await invoke('speech_installed');if(state.wakeWord)warm('en-US');areas=await invoke('screen_areas');desktop.start();applySize();ignoreMouse(true);void runDesktop();void trayMenu();update();startupPhase='greeting';emit('startup-notice',{phase:'greeting',text:startupGreeting(new Date(),state.settings.replyIn),quiet:!state.speakReplies||state.quiet});setTimeout(()=>{if(!dailyStarted){startupPhase='finished';startDaily();}},120000);if(unreadable)emit('alert',{text:'⚠️ មិនអាចអានការកំណត់ដែលបានរក្សាទុក។ ការផ្លាស់ប្តូរមិនត្រូវបានរក្សាទុកទេ។',quiet:true});},
 autoGesture(name:string,duration:number){if(chatOpen||state.sleeping||daily.focusing()||desktop.moving()||desktop.airborne()||desktop.recovering()||performance.now()<manualActionUntil)return false;holdAction(duration);emit('manual-action',{name,duration});return true;},
 attend,
 startupPhaseDone,
 cancelShutdown(){shutdownUntil=0;return invoke('cancel_shutdown');},
 async finishShutdown(){save();await persistQueue;return invoke('confirm_shutdown');},
 speechState(active:boolean){speakingNow=active;if(active&&dayNapping)wake();desktop.pauseForSpeech(active);},
 chatOpen(open:boolean){chatOpen=open;if(open){panelDismissal.open(performance.now());wake();desktop.stop();void refreshMetrics();void invoke('show_window').catch(console.warn);}else panelDismissal.close();},
 async chat(message:string){const lang=state.settings.replyIn;const command=shutdownIntent(message);
   if(command==='request'){try{await invoke('arm_shutdown');shutdownUntil=Date.now()+60000;return {text:lang==='en'?'Do you want to shut down the Mac? Save your work first. Say yes to confirm, or cancel.':'តើអ្នកពិតជាចង់បិទកុំព្យូទ័រមែនទេ? សូមរក្សាទុកការងារសិន។ បើព្រម សូមនិយាយថា យល់ព្រម។ បើមិនព្រម សូមនិយាយថា បោះបង់។',quick:true,shutdownPrompt:true};}catch{return {text:'ប៉ូមិនអាចបិទម៉ាស៊ីននេះបានទេ។',quick:true};}}
   if(shutdownUntil){const stillValid=Date.now()<shutdownUntil;shutdownUntil=0;
     if(stillValid&&command==='confirm')return {text:lang==='en'?'Okay, shutting down your Mac.':'បាទ ប៉ូនឹងបិទកុំព្យូទ័រឥឡូវនេះ។',quick:true,shutdownConfirmed:true};
     await invoke('cancel_shutdown').catch(()=>{});
     if(command==='cancel'||command==='confirm')return {text:lang==='en'?'Shutdown cancelled.':'បានបោះបង់ការបិទកុំព្យូទ័រហើយ។',quick:true};
   }
   const health=daily.healthConversation(message,lang);if(health)return {text:health,quick:true,emotion:'happy'};const answer=daily.answerCareText(message);if(answer){const text=answer.done?(lang==='en'?'Great!':'ល្អណាស់!'):(lang==='en'?'Okay, I will remind you again.':'បាទ ខ្ញុំនឹងរំលឹកម្ដងទៀត។');return {text,quick:true,action:true};}const clock=clockReminderIntent(message);if(clock){const result=daily.saveReminder(clock);const when=new Date(result.scheduledAt||Date.now());const date=when.toLocaleDateString(lang==='en'?'en-US':'km-KH',{month:'long',day:'numeric'});const text=result.error?(lang==='en'?'I could not save that reminder. Please give a valid date and time.':'មិនអាចរក្សាទុកការរំលឹកនេះបានទេ។ សូមបញ្ជាក់ថ្ងៃ និងម៉ោងឱ្យត្រឹមត្រូវ។'):(lang==='en'?`Reminder saved for ${date}, ${clock.time}: ${clock.title}.`:`បាទ បានកំណត់រំលឹក ${clock.title} នៅថ្ងៃទី ${date} ម៉ោង ${clock.time} ${clock.repeat==='daily'?'រៀងរាល់ថ្ងៃ':''} ហើយ។`);return {text,quick:true,action:true};}const reminder=reminderIntent(message);if(reminder){const ok=daily.timer(reminder.minutes,reminder.text,false);const text=ok?(lang==='en'?`I will remind you in ${reminder.minutes} minutes.`:`បាទ ខ្ញុំនឹងរំលឹកអ្នកក្នុង ${reminder.minutes} នាទីទៀត។`):(lang==='en'?'The reminder list is full.':'បញ្ជីរំលឹកពេញហើយ។');return {text,quick:true,action:true};}const plannerAsk=plannerQuestion(message);if(plannerAsk)return {text:plannerResponse(state,Date.now(),plannerAsk,lang),quick:true,emotion:'happy'};const action=petActionIntent(message);if(action){const care=['feed','play','water'].includes(action.name);const done=care?pet.care(action.name,true):(trick(action.name),true);const result={text:done?(lang==='en'?action.english:action.khmer):action.name==='water'?(lang==='en'?'I have had enough water.':'ខ្ញុំផឹកទឹកឆ្អែតហើយ។'):(lang==='en'?'I need a rest.':'ប៉ូហត់បន្តិច សូមសម្រាកសិន។'),quick:true,action:true,deferSpeech:done&&action.name==='feed'};record(message,result);return result;}let metrics:any={};
   const pc=pcQuestion(message);
   if(pc){try{const result=await invoke('pc_question',pc);return {text:pcAnswer(pc,result,lang),quick:true,emotion:'happy'};}catch{return {text:lang==='en'?'I cannot read that on this Mac.':'ប៉ូមិនអាចអានព័ត៌មាននេះពីម៉ាស៊ីនបានទេ។',quick:true};}}
   if(metricIntent(message)){try{metrics=await invoke('system_snapshot');}catch{}}
   const reply=quickReply(message,{now:new Date(),language:lang,battery,name:state.petName,...metrics,activeMinutes:Math.floor(state.today?.computerMinutes||0)});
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
   const custom=state.customApi?.['custom-local'];
   if(custom?.enabled){
     try{const text=await invoke('custom_local_chat',{base:custom.base,model:custom.model,useKey:!!custom.useKey,message,language:lang});const result={text,emotion:'happy'};record(message,result);return result;}catch(error){console.warn('Custom local API failed',error);return {text:lang==='en'?'The local AI did not respond in time. Please try a shorter question.':'AI ក្នុងម៉ាស៊ីនមិនទាន់ឆ្លើយទាន់ពេលទេ។ សូមសួរខ្លីៗម្តងទៀត។',emotion:'curious',quick:true};}
   }
   try {const text=await invoke('local_chat',{message,language:lang,context:JSON.stringify({facts:facts.slice(-6),history:state.chatHistory.slice(-6).map((m:any)=>({...m,content:String(m.content||'').slice(0,350)}))})}); const result={text,emotion:'happy'};state.answerCache=rememberAnswer(state.answerCache,message,lang,result);record(message,result);return result;}catch(error){console.warn('Local chat failed',error);return {text:'AI ក្នុងម៉ាស៊ីនមិនទាន់ឆ្លើយទាន់ពេលទេ។ សូមសួរខ្លីៗម្តងទៀត។',emotion:'sad'};}
 },
 care(action:string,viaChat=false){
   const drinking=action==='water'?daily.consumePetWater():null;
   if(drinking&&!drinking.accepted){
     if(!viaChat)emit('action-ack',state.settings.replyIn==='en'?'I have had enough water.':'ខ្ញុំផឹកទឹកឆ្អែតហើយ។');
     update();save();return false;
   }
   if(action==='sleep-toggle'){trick(state.sleeping?'wake':'sleep');return true;}if(action==='wake-pet'){wake();action='pet';}else if(state.sleeping&&action!=='pet')wake();if(tooTired(state.stats,action)){emit('react','tired');return false;}state.stats=act(state.stats,action);if(['feed','play','water'].includes(action)){const duration=(window as any).actionDuration?.(action)||6000;holdAction(duration);emit('manual-action',{name:action,duration});}if(drinking)emit('alert',{text:`💧 ${drinking.count}/${drinking.limit}`,quiet:true});emit('react',action==='feed'?'feed':action==='play'?'play':action==='water'?'water':action==='pet'?'pet':'love');update();save();return true;},
 returnToFloor(){change('perch',null);},
 setSetting(key:string,value:any){if(!(key in state.settings))return;if(key==='engine'&&value!=='standard'){notReady('Gemini voice');update();return;}change(key,value);},
 customize(key:string,value:any){if(key==='pet')return; if(key==='name')state.petName=value;else{state[key]=value;if(key==='accessory')state.chosen=value;}if(key==='size')applySize();update();save();void trayMenu();},
 battery(value:any){battery={level:Math.round(value.level*100),charging:!!value.charging};},
 copy(text:string){navigator.clipboard?.writeText(text).catch(()=>notReady('Clipboard'));},
 playNativeVoice:(audio:Uint8Array,rate:number,token:number)=>invoke('play_native_voice',{audio:Array.from(audio),rate,token}),stopNativeVoice:()=>invoke('stop_native_voice'),
 speak:(text:string,trying?:boolean,localOnly?:boolean)=>voice.speak(text,trying,localOnly),warmVoice(){warm();},
 async wakeCheck(wav:Uint8Array){return voice.wakeCheck(wav);},transcribe:(wav:Uint8Array)=>voice.transcribe(wav),
 menu(position?:{x:number;y:number;floor:number;right:number}){
   const items=menuItems();
   void api.menu.Menu.new({items}).then(async(menu:any)=>{
     const previous=activeContextMenu;activeContextMenu=menu;
     if(previous)void previous.close().catch(console.warn);
     {
       if(position){
         const zoom=Number(state.size)||1;
         // Anchor the upper-left of the native menu so its bottom is near Po's feet.
         // Tauri/Mac automatically keeps the menu within the visible screen edges.
         const menuHeight=items.reduce((total,item)=>total+(item.item==='Separator'?10:23),8);
         const x=Math.max(position.x+18,position.right-18)*zoom;
         const y=Math.max(10,position.floor*zoom-menuHeight-10);
         const at=new api.dpi.LogicalPosition(x,y);
         await menu.popup(at);
       }else await menu.popup();
     }
   }).catch(console.warn);
 },
 drag(on:boolean){if(on&&state.sleeping)wake();void cursorAt().then(cursor=>on?desktop.dragStart(cursor):desktop.dragEnd(cursor));},ignoreMouse,musicState(){},ambientMusic(){},
 reminderFinished(id:number,displayed=true){noticeSpacing.finished(id,displayed);},
 careQuestionActive(id:number){return daily.careQuestionActive(id);},
 careQuestionSpoken(id:number){const delay=daily.careQuestionSpoken(id);if(delay)setTimeout(()=>daily.checkCareQuestions(),delay);},
 answerCareQuestion(id:number,done:boolean){daily.answerCareQuestion(id,done);if(!done)setTimeout(()=>daily.checkCareQuestions(),3000);},
 batteryWarningActive(token:number){return daily.batteryWarningActive(token);},
 batteryWarningDone(token:number){if(daily.batteryWarningDone(token))setTimeout(()=>void checkBattery(),5000);},
 testBatteryWarning(){daily.announce('សាកល្បងសំឡេង៖ ថ្មនៅសល់ ២៥ ភាគរយ។ សូមដោតសាកថ្ម។',{notify:false,scheduled:true});},
 testReminder(){daily.announce('🧘 You have been busy for a while. Stand up and stretch with me!',{notify:true});},
 async reminderOverview(){return daily.overview();},
 async reminders(){return daily.list();},async saveReminder(asked:any){return daily.saveReminder(asked);},async deleteReminder(id:string){return daily.deleteReminder(id);},
 async day(){return daily.day();},async addTodo(text:string){daily.addTodo(text);return daily.day();},
 async removeTodo(text:string,done:boolean){if(done)emit('react','celebrating');return daily.removeTodo(text,done);},
 async addCountdown(title:string,date:string){return daily.addCountdown(title,date);},async removeCountdown(id:string){return daily.removeCountdown(id);},
 addTask(text:string){if(daily.addTodo(text))daily.announce('📝 Added to your list.',{reminder:false});},
 timer(minutes:number,text?:string){daily.timer(minutes,text);},
 async singVoice(){return {}},
 voiceCacheOpen:()=>invoke('voice_cache_open'),async voiceCacheClear(){await invoke('voice_cache_clear');return 'បានសម្អាតសំឡេង Cache រួចហើយ។';},
 async calendarSync(){return 'Calendar integration is pending in Tauri';},async calendarDisconnect(){return 'Calendar disconnected';},
 async customConfig(mode:string){return state.customApi?.[mode]||initial.customApi[mode];},
 async saveCustom(mode:string,base:string,model:string,key:string,enabled:boolean){
   try{
     const valid:any=await invoke('validate_custom_api',{mode,base,model});
     const prior=state.customApi?.[mode]||initial.customApi[mode];
     let useKey=!!prior.useKey&&prior.base===valid.base;
     if(key.trim()){await invoke('save_api_key',{service:mode,key});useKey=true;}
     state.customApi={...initial.customApi,...state.customApi,[mode]:{...valid,enabled:mode==='custom-local'&&enabled,useKey}};
     save();await persistQueue;
     return mode==='custom-local'?'Key and local settings saved.':'Online settings saved. Online requests are not enabled.';
   }catch(e){return 'មិនអាចរក្សាទុកបាន៖ '+String(e);}
 },
 async saveKey(service:string,key:string){try{await invoke('save_api_key',{service,key});return 'Key saved securely on this computer.';}catch(error){return 'មិនអាចរក្សាទុក API key បាន៖ '+String(error);}},
 async keyStatus(service:string){try{return Boolean(await invoke('api_key_status',{service}));}catch{return false;}},
};
for (const method of ['musicTrack','openKeyPage','look','file','clip'])pet[method]=async()=>{notReady(method);return {error:'Not migrated yet',text:'មុខងារនេះមិនទាន់ភ្ជាប់ក្នុង Tauri preview។'};};
(window as any).pet=pet;
api.event.listen('po-native-voice-start',(event:any)=>emit('native-voice-start',event.payload));
api.event.listen('po-open-chat',()=>openChat());
api.event.listen('po-listen',()=>listen());
document.addEventListener('visibilitychange',()=>{hidden=document.hidden;});
setInterval(()=>{
 const now=Date.now(),night=preferredSleepPose()==='normal';
 if(!manualSleep){
   if(night&&state.settings.nightSleep&&!chatOpen&&!speakingNow&&now>wakeUntil){
     if(dayNapping){dayNapping=false;dayNapCycle.cancel(now);}
     if(!state.sleeping||state.sleepPose!=='normal'){desktop.cancelAction();state.sleepPose='normal';state.sleeping=true;update();}
   }else if(!night){
     if(state.sleeping&&!dayNapping){state.sleeping=false;update();}
     const allow=state.settings.dayNap!==false&&!chatOpen&&!speakingNow&&!daily.focusing()&&performance.now()>=manualActionUntil&&now>wakeUntil;
     const action=dayNapCycle.check(now,lastIdleSeconds,allow);
     if(action==='start'){dayNapping=true;desktop.stop();state.sleepPose='seated';state.sleeping=true;update();}
     else if(action==='end'&&dayNapping){dayNapping=false;state.sleeping=false;update();}
   }else if(dayNapping){dayNapping=false;dayNapCycle.cancel(now);state.sleeping=false;update();}
   else if(!state.settings.nightSleep&&state.sleeping){state.sleeping=false;update();}
 }
 if(!state.sleeping&&desktop.moving())state.stats=exert(state.stats,1,desktop.moving());
 state.stats.energy=power(state.stats.energy,1,{asleep:state.sleeping,drainSeconds:14400,fillSeconds:300});
},1000);
if(new URLSearchParams(location.search).get('view')==='weather'){(window as any).weatherEffects={onStep:()=>{}};}
const script=document.createElement('script');script.src='view.js';document.body.appendChild(script);
