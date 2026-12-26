const test = require('node:test');
const assert = require('node:assert/strict');
const {quickReply} = require('../out/quick-replies');
const context = {now:new Date(2026,11,26,5,12),language:'km',battery:{level:74,charging:false},name:'Po'};
test('quick replies use current local time, battery and language without a model',()=>{
  assert.match(quickReply('ឥឡូវម៉ោងប៉ុន្មានហើយ?',context), /05:12/);
  assert.match(quickReply('ថ្មនៅសល់ប៉ុន្មានភាគរយ?',context), /74/);
  assert.match(quickReply('What time is it?',{...context,language:'en'}), /05:12/);
  assert.equal(quickReply('what is the battery percentage',{...context,battery:null,language:'en'}),'The battery reading is not available yet.');
});
test('quick replies never intercept complex requests',()=>{
  assert.equal(quickReply('What time is it in London tomorrow?',context),null);
  assert.equal(quickReply('ថ្មនៅសល់ប៉ុន្មានហើយបិទកុំព្យូទ័រ',context),null);
});

test('natural Khmer voice requests use live local machine readings',()=>{
  const c={...context,cpu:23,ram:79,brightness:45};
  assert.match(quickReply('តើឥឡូវនេះភាគរយថ្មនៅសល់ប្រមាណភាគរយ?',c),/74/);
  assert.match(quickReply('ខ្ញុំចង់ស៊ូថាតើភាគរយថ្មប៉ុន្មានភាគរយ។',c),/74/);
  assert.match(quickReply('តើម៉ាស៊ីនដំណើរការប៉ុន្មានភាគរយ?',c),/CPU 23%/);
  assert.equal(quickReply('ថ្មទូរស័ព្ទប៉ុន្មានភាគរយ',c),null);
});

test('launch greeting follows local time',()=>{
  const {startupGreeting}=require('../out/quick-replies');
  assert.match(startupGreeting(new Date(2026,11,26,7),'km'),/អរុណសួស្តី/);
  assert.match(startupGreeting(new Date(2026,11,26,14),'km'),/ទិវាសួស្តី/);
  assert.match(startupGreeting(new Date(2026,11,26,18),'km'),/សាយ័ណ្ហសួស្តី/);
  assert.match(startupGreeting(new Date(2026,11,26,23),'en'),/Good night/);
});

test('spoken action requests dispatch local commands without intercepting questions',()=>{
 const {petActionIntent}=require('../out/quick-replies');
 assert.equal(petActionIntent('Hey Po សុំដើរ').name,'walk');
 assert.equal(petActionIntent('ប៉ូ សូមអង្គុយ។').name,'sitting');
 assert.equal(petActionIntent('ដើរមានន័យថាអ្វី?'),null);
 assert.equal(petActionIntent('តើរត់ប៉ុន្មាននាទី?'),null);
});

test('all Panda menu actions accept local Khmer voice commands',()=>{
 const {petActionIntent}=require('../out/quick-replies');
 for(const [word,name] of [['ឡើងលើ','climbing'],['លេងទឹក','waterplay'],['បង្វិលខ្លួន','spinning'],['អង្រួនក្បាល','shakinghead'],['ហោះ','fly'],['សើច','laughing'],['ស្ងាប','yawning'],['រាំ','dancing'],['គ្រវីដៃ','wave'],['រត់លឿន','sprinting']])assert.equal(petActionIntent('ប៉ូ សូម'+word)?.name,name);
});


test('additional real Panda clips and polite Khmer phrases resolve locally',()=>{
 const {petActionIntent}=require('../out/quick-replies');
 for(const [word,name] of [['លាតសន្ធឹងខ្លួន','stretching'],['គិត','thinking'],['យំ','crying'],['ហត់','exhausted'],['ឱប','hug'],['អង្គុយ','sitting']])assert.equal(petActionIntent('ប៉ូ សូមជួយ'+word+'ផង')?.name,name);
 assert.equal(petActionIntent('តើអង្គុយនៅណា'),null);
});


test('Khmer and English reminder commands create a bounded local timer',()=>{
 const {reminderIntent}=require('../out/quick-replies');
 assert.deepEqual(reminderIntent('សូមរំលឹកខ្ញុំផឹកទឹកក្នុង ៥ នាទី'),{minutes:5,text:'ផឹកទឹក'});
 assert.deepEqual(reminderIntent('remind me to exercise in 1 hour'),{minutes:60,text:'exercise'});
 assert.equal(reminderIntent('I like exercise'),null);
 assert.equal(reminderIntent('remind me in 99999 hours'),null);
});


test('explicit spoken clock reminders accept Khmer hours and daily repeats',()=>{
 const {clockReminderIntent}=require('../out/quick-replies');
 assert.deepEqual(clockReminderIntent('សូមរំលឹកខ្ញុំប្រជុំនៅម៉ោង ៣ រសៀល'),{title:'ប្រជុំ',time:'15:00',repeat:'once'});
 assert.deepEqual(clockReminderIntent('រំលឹកខ្ញុំហាត់ប្រាណនៅម៉ោងប្រាំល្ងាច រៀងរាល់ថ្ងៃ'),{title:'ហាត់ប្រាណ',time:'17:00',repeat:'daily'});
 assert.deepEqual(clockReminderIntent('remind me to exercise at 5:30 pm daily'),{title:'exercise',time:'17:30',repeat:'daily'});
 assert.equal(clockReminderIntent('remind me at 99:99'),null);
});


test('normal and seated sleep are different local Khmer commands',()=>{
 const {petActionIntent}=require('../out/quick-replies');
 assert.equal(petActionIntent('ប៉ូ សូមដេកធម្មតា')?.name,'sleep');
 assert.equal(petActionIntent('ប៉ូ សូមដេកដោយអង្គុយ')?.name,'sleep-sitting');
 assert.equal(petActionIntent('ប៉ូ ក្រោកឡើង')?.name,'wake');
});

test('new seated gestures recognize Khmer and English local voice commands',()=>{
 const {petActionIntent}=require('../out/quick-replies');
 assert.equal(petActionIntent('ប៉ូ សូមអង្គុយលេងជើងខ្លួនឯង')?.name,'playfeet');
 assert.equal(petActionIntent('ប៉ូ សូមអេសពោះលេង')?.name,'scratchbelly');
 assert.equal(petActionIntent('Po scratch your belly')?.name,'scratchbelly');
});

test('every startup greeting introduces Po as the daily assistant',()=>{
 const {startupGreeting}=require('../out/quick-replies');
 for(const [hour,greeting] of [[7,'អរុណសួស្តី'],[14,'ទិវាសួស្តី'],[18,'សាយ័ណ្ហសួស្តី'],[23,'រាត្រីសួស្តី']]){
  assert.equal(startupGreeting(new Date(2026,11,26,Number(hour)),'km'),greeting+'! ខ្ញុំប៉ូ ជាជំនួយការប្រចាំថ្ងៃរបស់អ្នក!');
 }
 assert.match(startupGreeting(new Date(2026,11,26,7),'en'),/I am Po, your daily assistant!/);
});

test('recognises shortened and naturally spoken Khmer time queries before model/cache',()=>{
 const c={now:new Date(2026,11,26,17,23),language:'km',name:'Po',battery:null};
 for(const q of ['នេះម៉ោងប៉ុន្មានហើយ?','តើពេលនេះម៉ោងប៉ុន្មានហើយ','ប៉ូ តើពេលនេះ ម៉ោងប៉ុន្មាន ហើយ?','ឥលូវម៉ោងប៉ុន្មាន','ម៉ោងប៉ុន្មានហើយ'])assert.match(quickReply(q,c),/17:23/);
 assert.equal(quickReply('ថ្ងៃស្អែកម៉ោងប៉ុន្មាន',c),null);
 assert.match(quickReply('តើថ្ងៃនេះជាថ្ងៃអ្វី?',c),/២០២៦|2026|២រោច/);
});

test('voice reminder accepts spoken Khmer half-hours, minutes, tomorrow and duration',()=>{
 const {clockReminderIntent,reminderIntent}=require('../out/quick-replies');
 assert.deepEqual(clockReminderIntent('រំលឹកខ្ញុំហាត់ប្រាណនៅម៉ោងប្រាំកន្លះល្ងាច'),{title:'ហាត់ប្រាណ',time:'17:30',repeat:'once'});
 assert.deepEqual(clockReminderIntent('សូមអ្នកកំណត់ការរំលឹកប្រជុំនៅម៉ោងប្រាំ និងសាមសិបនាទីល្ងាច'),{title:'ប្រជុំ',time:'17:30',repeat:'once'});
 assert.deepEqual(clockReminderIntent('សូមរំលឹកខ្ញុំផឹកទឹកថ្ងៃស្អែកនៅម៉ោងប្រាំពីរព្រឹក',new Date(2026,11,26)),{title:'ផឹកទឹក',date:'2026-12-27',time:'07:00',repeat:'once'});
 assert.deepEqual(reminderIntent('រំលឹកខ្ញុំផឹកទឹកក្នុងប្រាំនាទី'),{minutes:5,text:'ផឹកទឹក'});
 assert.equal(clockReminderIntent('សូមរំលឹកខ្ញុំនៅម៉ោងមិនដឹង'),null);
});

test('short date fragments and rest commands bypass the slow model',()=>{
 const {quickReply,petActionIntent}=require('../out/quick-replies');
 const c={now:new Date('2026-12-26T09:00:00Z'),language:'km',battery:null,name:'Po'};
 assert.match(quickReply('តើថ្ងៃនេះ?',c),/ថ្ងៃសៅរ៍.*ថ្ងៃទី២៦ ខែធ្នូ ឆ្នាំ២០២៦/);
 assert.equal(petActionIntent('សម្រាកចុះ')?.name,'sleep');
 assert.equal(petActionIntent('អូខេ ពោលទោសសម្រាកចុះ')?.name,'sleep');
});
