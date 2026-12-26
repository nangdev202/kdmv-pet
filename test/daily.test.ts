const test = require('node:test');
const assert = require('node:assert');
const { createDaily, DAILY_DEFAULTS, MOST_TODOS } = require('../out/daily');

function setup(extra: any = {}, start = new Date(2026, 5, 10, 10, 0).getTime()) {
  const data: any = { ...DAILY_DEFAULTS, reminderLanguage: 'en', sounds: true, settings: { replyIn: 'en' }, reminders: [], todos: [], countdowns: [], today: {}, ...extra };
  const shown: any[] = [],cancelled:number[]=[],confirmed:any[]=[];
  let now = start, night = false, focusDone = 0;
  const daily = createDaily({
    data: () => data, nightAsleep: () => night, show: (a: any) => shown.push(a),
    wake: () => {}, focusDone: () => focusDone++, save: () => {}, now: () => now,cancelBattery:token=>cancelled.push(token),cancelCareQuestion:(id,text,quiet)=>confirmed.push({id,text,quiet}),
  });
  return {
    data, daily, shown,cancelled,confirmed,
    seconds(seconds:number){now+=seconds*1000;},
    wait(minutes: number) { now += minutes * 60000; daily.everySecond(); },
    work(minutes: number) { for (let i = 0; i < minutes * 12; i++) { now += 5000; daily.care(0); } },
    sleep() { night = true; },
    focusDone: () => focusDone,
  };
}

test('a saved reminder is announced once when due, with snooze', () => {
  const t = setup();
  assert.ok(t.daily.saveReminder({ title: 'Call home', time: '10:05', early:0 }).saved);
  t.wait(4);
  assert.strictEqual(t.shown.length, 0);
  t.wait(2);
  t.wait(2);
  assert.strictEqual(t.shown.length, 1);
  assert.match(t.shown[0].text,/10:05/);
  assert.deepStrictEqual([t.shown[0].snooze, t.shown[0].notify], ['Call home', true]);
  assert.deepStrictEqual(t.data.reminders, []);
});

test('a timer is a reminder that gets through at night', () => {
  const t = setup();
  t.daily.timer(3, '');
  t.sleep();
  t.shown.length = 0;
  t.wait(4);
  assert.match(t.shown[0].text, /3 minute timer/);
});

test('to-dos are limited, and finishing one is counted', () => {
  const t = setup();
  for (let i = 0; i < MOST_TODOS; i++) assert.ok(t.daily.addTodo(`task ${i}`));
  assert.ok(!t.daily.addTodo('one too many'));
  assert.strictEqual(t.daily.removeTodo('task 0', true).todos.length, MOST_TODOS - 1);
  assert.strictEqual(t.data.today.tasks, 1);
});

test('focus ends in a short break', () => {
  const t = setup();
  t.daily.startFocus('focus', 25);
  t.wait(26);
  assert.strictEqual(t.focusDone(), 1);
  assert.strictEqual(t.data.today.focus, 25);
  assert.match(t.daily.badge()[0], /^☕/);
});

test('care reminders come while working and stop in quiet mode', () => {
  const t = setup({ waterMinutes: 0, mealReminders: false });
  t.work(20);
  assert.match(t.shown[0].text, /Rest your eyes/);
  const quiet = setup({ quiet: true });
  quiet.work(70);
  assert.strictEqual(quiet.shown.length, 0);
});


test('exercise reminder is spoken once per day and stays recorded across restarts',()=>{
 const t=setup({exerciseHour:10,speakReminders:true,breakMinutes:0,waterMinutes:0,eyes:false});
 t.work(1);t.work(1);
 assert.equal(t.shown.filter(a=>a.text.includes('exercised')).length,1);
 assert.equal(t.shown[0].reminderVoice,true);
 const reopened=setup({today:t.data.today,exerciseHour:10,speakReminders:true,breakMinutes:0,waterMinutes:0,eyes:false});
 reopened.work(1);assert.equal(reopened.shown.length,0);
});


test('work and water reminders retain progress across app restart',()=>{
 const options={breakMinutes:10,waterMinutes:10,eyes:false,exerciseReminders:false,mealReminders:false};
 const first=setup(options);first.work(6);assert.equal(first.shown.length,0);
 const next=setup({...options,today:first.data.today});
 next.work(5);
 assert.ok(next.shown.some(a=>a.text.includes('Stand up')));
 assert.ok(next.shown.some(a=>a.text.includes('water')));
});


test('configured bedtime and wake reminders include time, once even when Po is asleep',()=>{
 const t=setup({settings:{replyIn:'km',sleepStart:21,sleepEnd:7},reminderLanguage:'km',speakReminders:true},new Date(2026,5,10,20,59).getTime());
 t.sleep();t.wait(1);t.wait(1);
 assert.equal(t.shown.length,1);assert.match(t.shown[0].text,/21/);assert.equal(t.shown[0].quiet,false);assert.equal(t.shown[0].reminderVoice,true);
 t.wait(600);assert.equal(t.shown.length,2);assert.match(t.shown[1].text,/ក្រោកពីគេង/);
});


test('reminder dashboard reflects configured routine times and completion',()=>{
 const {routineSchedule}=require('../out/daily');
 const now=new Date(2026,5,10,10,0).getTime();
 const rows=routineSchedule({settings:{sleepEnd:7,sleepStart:21},exerciseHour:16,today:{date:new Date(now).toDateString(),wakeReminded:true}},now);
 assert.deepEqual(rows.map(r=>r.time),['07:00','16:00','21:00']);
 assert.equal(rows[0].done,true);
 assert.ok(rows[0].at>rows[2].at);
});


test('quick timer speaks a Khmer 20% warning and then the due reminder',()=>{
 const t=setup({reminderLanguage:'km',speakReminders:true});
 t.daily.timer(5,'ហាត់ប្រាណ',false);
 t.wait(3);assert.equal(t.shown.length,0);
 t.wait(1);assert.match(t.shown[0].text,/ជិតដល់ម៉ោង/);
 assert.match(t.shown[0].text,/ម្ភៃភាគរយ/);
 t.wait(1);assert.match(t.shown[1].text,/ដល់ពេល/);
 assert.equal(t.shown.length,2);
});


test('battery repeats every five seconds after speech, five or more times until plugged in',()=>{
 const t=setup({reminderLanguage:'km',speakReminders:true,batteryReminders:true});
 t.daily.batteryCheck({level:26,charging:false});assert.equal(t.shown.length,0);
 t.daily.batteryCheck({level:25,charging:false});assert.equal(t.shown.length,1);
 assert.match(t.shown[0].text,/25%/);assert.equal(t.shown[0].reminderVoice,true);assert.equal(t.shown[0].notify,true);
 for(let i=1;i<=5;i++){
   const token=t.shown.at(-1).batteryToken;
   t.seconds(6);t.daily.batteryCheck({level:24,charging:false});assert.equal(t.shown.length,i);
   assert.equal(t.daily.batteryWarningDone(token),true);
   t.seconds(4.9);t.daily.batteryCheck({level:24,charging:false});assert.equal(t.shown.length,i);
   t.seconds(.1);t.daily.batteryCheck({level:24,charging:false});assert.equal(t.shown.length,i+1);
   assert.match(t.shown.at(-1).text,/24%/);
 }
 const last=t.shown.at(-1).batteryToken;
 t.daily.batteryCheck({level:24,charging:false,plugged:true});
 assert.equal(t.daily.batteryWarningActive(last),false);assert.deepEqual(t.cancelled,[last]);
 t.seconds(20);t.daily.batteryCheck({level:23,charging:true});assert.equal(t.shown.length,7);assert.match(t.shown.at(-1).text,/ភ្ជាប់ឆ្នាំងសាក/);
 t.daily.batteryCheck({level:23,charging:false});assert.equal(t.shown.length,8);
});

test('battery full is announced once until a new charge cycle',()=>{
 const t=setup();t.daily.batteryCheck({level:100,charging:true});
 t.daily.batteryCheck({level:100,charging:true});assert.equal(t.shown.length,1);
 t.daily.batteryCheck({level:94,charging:false});t.daily.batteryCheck({level:100,charging:true});assert.equal(t.shown.filter(a=>a.text.includes('Battery is full')).length,2);
});
test('system alerts ignore spikes and warn after sustained high CPU and memory',()=>{
 const t=setup({systemReminders:true,brightnessReminders:true});
 t.daily.systemCheck({cpu:90,ram:92});assert.equal(t.shown.length,0);
 t.wait(.5);t.daily.systemCheck({cpu:20,ram:70});assert.equal(t.shown.length,0);
 t.wait(.5);t.daily.systemCheck({cpu:91,ram:95});t.wait(1);t.daily.systemCheck({cpu:91,ram:94});
 assert.equal(t.shown.length,2);assert.match(t.shown[0].text,/CPU/);assert.match(t.shown[1].text,/Memory/);
 t.wait(1);t.daily.systemCheck({cpu:95,ram:98});assert.equal(t.shown.length,2);
});


test('plug-in confirmation is spoken only on transition, and says actual battery percentage',()=>{
 const t=setup({reminderLanguage:'km',speakReminders:true,batteryReminders:true});
 t.daily.batteryCheck({level:18,charging:true,plugged:true});assert.equal(t.shown.length,0);
 t.daily.batteryCheck({level:18,charging:false,plugged:false});assert.equal(t.shown.length,1);
 t.daily.batteryCheck({level:18,charging:true,plugged:true});assert.equal(t.shown.length,2);
 assert.match(t.shown[1].text,/ដោតឆ្នាំងសាក/);assert.match(t.shown[1].text,/18/);
 t.daily.batteryCheck({level:19,charging:true,plugged:true});assert.equal(t.shown.length,2);
});

test('countdown remains visible from creation even beyond one hour, then disappears when due',()=>{
 const t=setup();
 assert.ok(t.daily.timer(90,'Long timer',false));
 assert.equal(t.daily.badge()[0],'⏰ 90:00 · 100%');
 t.wait(72);
 assert.equal(t.daily.badge()[0],'⏰ 18:00 · 20%');
 t.wait(18);
 assert.ok(!t.daily.badge().some((b:string)=>b.startsWith('⏰')));
});

test('the three, five, fifteen and twenty minute shortcuts schedule exact timers',()=>{
 for(const minutes of [3,5,15,20]){
  const t=setup();
  assert.ok(t.daily.timer(minutes,'Reminder',false));
  assert.equal(t.daily.badge()[0],`⏰ ${minutes}:00 · 100%`);
  t.wait(minutes);
  assert.equal(t.data.reminders.length,0);
  assert.ok(t.shown.some((a:any)=>a.notify));
 }
});

test('care question retries after ten seconds without response, after three for Not yet, and stops on Done',()=>{
 const t=setup({speakReminders:true});
 t.daily.announce('💧 Have you had some water this morning?',{action:'water'});
 const id=t.shown[0].careQuestion.id;
 t.daily.careQuestionSpoken(id);
 t.seconds(9.9);t.daily.checkCareQuestions();assert.equal(t.shown.length,1);
 t.seconds(.1);t.daily.checkCareQuestions();assert.equal(t.shown.length,2);
 t.daily.careQuestionSpoken(id);
 assert.ok(t.daily.answerCareQuestion(id,false));
 t.seconds(2.9);t.daily.checkCareQuestions();assert.equal(t.shown.length,2);
 t.seconds(.1);t.daily.checkCareQuestions();assert.equal(t.shown.length,3);
 t.seconds(20);t.daily.checkCareQuestions();assert.equal(t.shown.length,3);
 t.daily.careQuestionSpoken(id);
 t.seconds(3);t.daily.checkCareQuestions();assert.equal(t.shown.length,4);
 assert.ok(t.daily.answerCareQuestion(id,true));
 t.daily.careQuestionSpoken(id);
 t.seconds(30);t.daily.checkCareQuestions();assert.equal(t.shown.length,4);
 assert.equal(t.data.today.water,1);
 assert.equal(t.daily.careQuestionActive(id),false);
});
test('meal and exercise questions get separate IDs and do not duplicate pending tasks',()=>{
 const t=setup();
 t.daily.announce("🍚 It's lunch time. Have you eaten yet?",{notify:true});
 t.daily.announce('🏃 Have you exercised today?',{notify:true});
 t.daily.announce("🍚 It's lunch time. Have you eaten yet?",{notify:true});
 assert.equal(t.shown.length,2);
 assert.equal(t.shown[0].careQuestion.kind,'meal-lunch');
 assert.equal(t.shown[1].careQuestion.kind,'exercise');
 assert.notEqual(t.shown[0].careQuestion.id,t.shown[1].careQuestion.id);
});

test('Po accepts at most eight drinks each day, even after restart, and never counts a rejected drink',()=>{
 const t=setup();
 for(let i=1;i<=8;i++){
   const r=t.daily.consumePetWater();assert.equal(r.accepted,true);assert.equal(r.count,i);
 }
 for(let i=0;i<12;i++){const r=t.daily.consumePetWater();assert.equal(r.accepted,false);assert.equal(r.count,8);}
 const reopened=setup({today:t.data.today});
 assert.equal(reopened.daily.consumePetWater().accepted,false);
 reopened.wait(24*60);
 assert.equal(reopened.daily.consumePetWater().count,1);
});
test('old excessive Po water count is capped and the user water confirmations are separate',()=>{
 const old=setup({today:{date:new Date(2026,5,10,10,0).toDateString(),water:35}});
 assert.deepEqual(old.daily.petWaterStatus(),{count:8,limit:8,full:true});
 assert.equal(old.daily.consumePetWater().accepted,false);
 const t=setup();
 t.daily.announce('💧 Have you had some water this morning?',{action:'water'});
 t.daily.answerCareQuestion(t.shown[0].careQuestion.id,true);
 assert.equal(t.data.today.water,1);
 assert.equal(t.daily.petWaterStatus().count,0);
 assert.equal(t.daily.consumePetWater().count,1);
});

test('startup review summarizes due reminders, the next actual appointment, tasks and events without modifying them',()=>{
 const {startupReview}=require('../out/daily');
 const now=new Date(2026,5,10,10,0).getTime();
 const data={reminders:[{text:'Earlier',at:now-1000},{text:'Meeting',at:now+1800000}],todos:[{text:'Review report'}],countdowns:[{id:'e',title:'School event',date:'2026-06-10'}],settings:{sleepStart:22,sleepEnd:6},exerciseHour:17};
 const old=JSON.stringify(data),text=startupReview(data,now,'en');
 assert.match(text,/1 reminder due now/);
 assert.match(text,/1 unfinished task/);
 assert.match(text,/Meeting at 10:30 AM/);
 assert.match(text,/School event/);
 assert.equal(JSON.stringify(data),old);
});
test('startup review names the next enabled daily activity and only claims no due items when appropriate',()=>{
 const {startupReview}=require('../out/daily');
 const now=new Date(2026,5,10,12,0).getTime();
 const data={reminders:[],todos:[],countdowns:[],settings:{sleepStart:22,sleepEnd:6},exerciseHour:17};
 assert.match(startupReview(data,now,'km'),/ហាត់ប្រាណ.*ម៉ោង 17/);
 assert.match(startupReview({...data,exerciseReminders:false,bedtimeReminders:false,wakeReminders:false},now,'km'),/មិនមានអ្វីដល់ម៉ោង/);
});

test('unanswered questions repeat indefinitely only after the previous speech finishes, until Done',()=>{
 const t=setup({speakReminders:true});
 t.daily.announce('💧 Have you had some water this morning?',{action:'water'});
 const id=t.shown[0].careQuestion.id;
 for(let i=1;i<=5;i++){
  t.seconds(30);t.daily.checkCareQuestions();assert.equal(t.shown.length,i);
  assert.equal(t.daily.careQuestionSpoken(id),10000);
  t.seconds(9.9);t.daily.checkCareQuestions();assert.equal(t.shown.length,i);
  t.seconds(.1);t.daily.checkCareQuestions();assert.equal(t.shown.length,i+1);
 }
 t.daily.answerCareQuestion(id,true);
 t.seconds(60);t.daily.checkCareQuestions();assert.equal(t.shown.length,6);
});

test('Done praises the user once in Khmer and cancels repeated questions, while Not yet does not praise',()=>{
 const t=setup({settings:{replyIn:'km'}});
 t.daily.announce('💧 Have you had some water this morning?',{action:'water'});
 const id=t.shown[0].careQuestion.id;
 t.daily.answerCareQuestion(id,false);
 assert.equal(t.confirmed.length,0);
 assert.equal(t.daily.answerCareQuestion(id,true),true);
 assert.deepEqual(t.confirmed,[{id,text:'ល្អណាស់!',quiet:false}]);
 assert.equal(t.daily.answerCareQuestion(id,true),false);
 assert.equal(t.confirmed.length,1);
});

test('temperature is based on a valid reading strictly above 50 C, not CPU usage or battery',()=>{
 const t=setup({reminderLanguage:'km'});
 t.daily.systemCheck({temperature:50,cpu:20});t.daily.systemCheck({temperature:null,cpu:20});assert.equal(t.shown.length,0);
 t.daily.systemCheck({temperature:52.4});assert.equal(t.shown.length,1);assert.match(t.shown[0].text,/លើស ៥០/);
 t.daily.systemCheck({temperature:55});assert.equal(t.shown.length,1);
});
test('two hours of active computer use triggers the requested five-minute outdoor break',()=>{
 const t=setup({breakMinutes:120,waterMinutes:0,mealReminders:false,eyes:false,exerciseReminders:false,reminderLanguage:'km'});
 t.work(119);assert.equal(t.shown.length,0);t.work(2);
 assert.ok(t.shown.some(a=>a.text.includes('ទេសភាពខាងក្រៅ ៥នាទី')));
});
test('hourly water starts at 7, changes words by period, counts only Done, ends at eight confirmations',()=>{
 const t=setup({waterMinutes:60,mealReminders:false,eyes:false,breakMinutes:0,exerciseReminders:false,reminderLanguage:'km'},new Date(2026,5,10,6,59).getTime());
 t.daily.care(0);assert.equal(t.shown.length,0);t.seconds(60);t.daily.care(0);
 for(let i=0;i<8;i++){
   const a=t.shown.at(-1);assert.equal(a.careQuestion.kind,'water');assert.match(a.text,i<5?/ព្រឹកនេះ/:/រសៀលនេះ/);
   assert.equal(t.daily.answerCareQuestion(a.careQuestion.id,true),true);
   assert.equal(t.daily.overview().health.water,i+1);
   t.seconds(3600);t.daily.care(0);
 }
 assert.equal(t.shown.length,8);
 const reopened=setup({today:t.data.today,waterMinutes:60,mealReminders:false,eyes:false,breakMinutes:0,exerciseReminders:false},new Date(2026,5,10,16,0).getTime());
 reopened.daily.care(0);assert.equal(reopened.shown.length,0);
});
test('water Not yet follows hourly cadence and stops after the final 7pm slot',()=>{
 const t=setup({waterMinutes:60,mealReminders:false,eyes:false,breakMinutes:0,exerciseReminders:false,reminderLanguage:'km'},new Date(2026,5,10,18,0).getTime());
 t.daily.care(0);const id=t.shown[0].careQuestion.id;assert.match(t.shown[0].text,/ល្ងាចនេះ/);
 assert.equal(t.daily.careQuestionSpoken(id),3600000);t.daily.answerCareQuestion(id,false);
 t.seconds(3);t.daily.checkCareQuestions();assert.equal(t.shown.length,1);
 t.seconds(3597);t.daily.checkCareQuestions();assert.equal(t.shown.length,2);
 t.daily.careQuestionSpoken(id);t.seconds(61);t.daily.checkCareQuestions();assert.equal(t.daily.careQuestionActive(id),false);
});
test('meals retry at ten-minute cadence, preserve Done across restart, and expire outside specified window',()=>{
 const opt={waterMinutes:0,mealReminders:true,eyes:false,breakMinutes:0,exerciseReminders:false,reminderLanguage:'km'};
 const t=setup(opt,new Date(2026,5,10,6,29).getTime());
 t.daily.care(0);assert.equal(t.shown.length,0);t.seconds(60);t.daily.care(0);
 let id=t.shown[0].careQuestion.id;assert.match(t.shown[0].text,/ព្រឹកនេះ.*អាហារពេលព្រឹក/);
 t.daily.careQuestionSpoken(id);t.daily.answerCareQuestion(id,false);
 t.seconds(599);t.daily.checkCareQuestions();assert.equal(t.shown.length,1);
 t.seconds(1);t.daily.checkCareQuestions();assert.equal(t.shown.length,2);
 t.daily.careQuestionSpoken(id);assert.equal(t.daily.answerCareText('រួចហើយ').done,true);
 assert.equal(t.daily.overview().health.mealDone['meal-breakfast'],true);
 const reopened=setup({...opt,today:t.data.today},new Date(2026,5,10,8,0).getTime());reopened.daily.care(0);assert.equal(reopened.shown.length,0);
 reopened.seconds(3*3600);reopened.daily.care(0);assert.match(reopened.shown[0].text,/អាហារពេលថ្ងៃ/);
 id=reopened.shown[0].careQuestion.id;reopened.daily.careQuestionSpoken(id);reopened.seconds(91*60);reopened.daily.checkCareQuestions();assert.equal(reopened.daily.careQuestionActive(id),false);
 reopened.seconds(269*60);reopened.daily.care(0);assert.match(reopened.shown.at(-1).text,/អាហារពេលល្ងាច/);
});

test('local health diary remembers confirmed water and meals, independent of model and restarts',()=>{
 const t=setup({settings:{replyIn:'km'},waterMinutes:0,mealReminders:false},new Date(2026,5,10,12,0).getTime());
 assert.match(t.daily.healthConversation('ខ្ញុំបានផឹកទឹកហើយ','km'),/1 ដង/);
 assert.match(t.daily.healthConversation('ខ្ញុំបានផឹកទឹកហើយ','km'),/2 ដង/);
 assert.match(t.daily.healthConversation('តើថ្ងៃនេះខ្ញុំបានផឹកទឹកប៉ុន្មានដងហើយ?','km'),/2 ដង/);
 assert.match(t.daily.healthConversation('ខ្ញុំបានហូបអាហារពេលថ្ងៃរួចហើយ','km'),/ហូបអាហារពេលថ្ងៃរួចហើយ/);
 assert.match(t.daily.healthConversation('តើខ្ញុំបានហូបអាហារពេលព្រឹកហើយឬនៅ?','km'),/មិនទាន់មានការបញ្ជាក់/);
 const next=setup({today:t.data.today,healthDiary:t.data.healthDiary},new Date(2026,5,11,12,0).getTime());
 assert.match(next.daily.healthConversation('ម្សិលមិញខ្ញុំបានផឹកទឹកប៉ុន្មានដង?','km'),/2 ដង/);
 assert.match(next.daily.healthConversation('តើម្សិលមិញខ្ញុំបានហូបអាហារពេលថ្ងៃហើយឬនៅ?','km'),/ហូបអាហារពេលថ្ងៃរួចហើយ/);
 assert.match(next.daily.healthConversation('ថ្ងៃនេះខ្ញុំបានផឹកទឹកប៉ុន្មានដង?','km'),/មិនទាន់មានកំណត់ត្រា/);
 assert.equal(next.daily.petWaterStatus().count,0);
});
test('care confirmation and explicitly recorded drink totals share the same diary and never count pet drinks',()=>{
 const t=setup({reminderLanguage:'km',waterMinutes:60,mealReminders:false},new Date(2026,5,10,10,0).getTime());
 t.daily.care(0);const q=t.shown.find(a=>a.careQuestion?.kind==='water');assert.ok(q);
 t.daily.answerCareQuestion(q.careQuestion.id,true);
 assert.match(t.daily.healthConversation('ខ្ញុំផឹកទឹកប៉ុន្មានដងហើយ?','km'),/1 ដង/);
 assert.match(t.daily.healthConversation('ថ្ងៃនេះខ្ញុំបានផឹកទឹកសរុប ៨ ដងហើយ','km'),/8 ដង/);
 assert.equal(t.daily.overview().health.water,8);
 assert.equal(t.daily.healthConversation('ប៉ូផឹកទឹក','km'),null);
 assert.equal(t.daily.healthConversation('ខ្ញុំមិនទាន់ផឹកទឹកទេ','km'),null);
 t.daily.consumePetWater();assert.equal(t.daily.overview().health.water,8);
});

test('spoken planner reads pending reminders and confirmed health directly',()=>{
 const {plannerQuestion,plannerResponse,DAILY_DEFAULTS}=require('../out/daily');
 const now=new Date(2026,11,26,15,56).getTime(),date=new Date(now).toDateString(),at=new Date(2026,11,26,18,30).getTime();
 const data={...DAILY_DEFAULTS,today:{date,wakeReminded:true},settings:{sleepEnd:6,sleepStart:22},reminders:[{text:'សាលារៀន',at,repeat:'once'},{text:'tomorrow only',at:at+86400000}],todos:[{text:'រៀបចំឯកសារ'}],healthDiary:{'2026-12-26':{water:3,meals:{'meal-breakfast':null,'meal-lunch':now}}}};
 assert.equal(plannerQuestion('តើថ្ងៃនេះមានការរំលឹកអ្វីខ្លះដែលមិនទាន់បានធ្វើរួច?'),'today');
 assert.equal(plannerQuestion('តើការរំលឹកបន្ទាប់ជាអ្វី?'),'next');
 assert.equal(plannerQuestion('សូមកំណត់ម៉ោងរំលឹក'),null);
 const reply=plannerResponse(data,now,'today','km');
 assert.match(reply,/ហាត់ប្រាណ.*17:00/);assert.match(reply,/សាលារៀន.*18:30/);assert.match(reply,/ចូលគេង.*22:00/);assert.match(reply,/3 ក្នុងចំណោម 8/);assert.match(reply,/អាហារដែលមិនទាន់បញ្ជាក់ថារួច៖ ល្ងាច/);
 assert.doesNotMatch(reply,/tomorrow only|ក្រោកពីគេង/);
 assert.match(plannerResponse(data,now,'next','en'),/exercise at 17:00/);
});

test('evening and today agenda questions work with the actual clipped phrase',()=>{
 const {plannerQuestion,plannerResponse,DAILY_DEFAULTS}=require('../out/daily');
 assert.equal(plannerQuestion('តើល្ងាចនេះខ្ញុំត្រូវធ្វើអ្វី?'),'evening');
 assert.equal(plannerQuestion('តើនឹងងាយនេះខ្ញុំត្រូវធ្វើអ្វី'),'evening');
 assert.equal(plannerQuestion('What should I do tonight?'),'evening');
 assert.equal(plannerQuestion('ថ្ងៃនេះខ្ញុំត្រូវធ្វើអ្វី?'),'today');
 assert.equal(plannerQuestion('តើថ្ងៃស្អែកខ្ញុំត្រូវធ្វើអ្វី?'),'tomorrow');
 const now=new Date(2026,11,26,16,0).getTime();
 const d={...DAILY_DEFAULTS,settings:{sleepStart:22,sleepEnd:6},today:{date:new Date(now).toDateString()},reminders:[],todos:[]};
 const answer=plannerResponse(d,now,'evening','km');
 assert.match(answer,/ហាត់ប្រាណ.*17:00/);assert.match(answer,/ចូលគេង.*22:00/);assert.match(answer,/មិនទាន់បញ្ជាក់ថារួច៖ ល្ងាច/);
 assert.doesNotMatch(answer,/ក្រោកពីគេង|ព្រឹក និង/);
});
