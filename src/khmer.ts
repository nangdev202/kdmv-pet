// Khmer for the app's own fixed messages (chat replies come from the model),
// and numbers as words for the Khmer voice, which cannot read digits.

const MEALS = { breakfast: 'អាហារពេលព្រឹក', lunch: 'បាយថ្ងៃត្រង់', dinner: 'បាយល្ងាច' };
const HELLO = { 'Still up?': 'មិនទាន់គេងទេឬ?', 'Good morning!': 'អរុណសួស្តី!', 'Good afternoon!': 'ទិវាសួស្តី!', 'Good evening!': 'សាយណ្ហសួស្តី!' };

const LINES: [RegExp, (...found: string[]) => string][] = [
  [/^🔥 CPU die temperature is above 50°C \(([\d.]+)°C\)\.$/,(_m)=>'សូមទុកឱ្យកុំព្យូទ័រត្រជាក់ ឬបិទម៉ាស៊ីនសិន! ព្រោះវាកំពុងឡើងកម្ដៅលើស ៥០ អង្សារហើយ។ សីតុណ្ហភាពបច្ចុប្បន្ន '+_m.replace('.', ' ក្បៀស ')+' អង្សាសេ។'],
  [/^🚶 You have used the computer for two hours\. Please stand up and walk outside to enjoy the scenery for five minutes before returning to work\.$/,()=> 'សូមអ្នកក្រោកឈរ ហើយដើរទៅមើលទេសភាពខាងក្រៅ ៥នាទីសិន! ចាំត្រឡប់មកធ្វើការបន្ត។'],
  [/^☀️ Display brightness is (\d+)%/, (level)=>`☀️ ពន្លឺអេក្រង់ ${level}%។ បើបន្ទប់ងងឹត អ្នកអាចបន្ថយពន្លឺតាមភាពស្រួលភ្នែក។`],
  [/^Display brightness (\d+)%\.$/, (level)=>`ពន្លឺអេក្រង់ ${level}%។`],
  [/^🖥️ Active use today: (\d+) minutes\. Mac battery (\d+)%, (charging|not charging)\. CPU (\d+)%, RAM (\d+)%\. Po energy (\d+)%\.$/, (mins,battery,charge,cpu,ram,po) => `🖥️ ថ្ងៃនេះអ្នកបានប្រើ Mac សកម្ម ${mins} នាទី។ ថ្ម Mac ${battery}% ${charge==='charging'?'កំពុងសាក':'មិនកំពុងសាក'}។ CPU ${cpu}% RAM ${ram}%។ ថាមពល Po ${po}%។`],
  [/^🖥️ Active use today: (\d+) minutes\. Mac battery unavailable\. CPU (\d+)%, RAM (\d+)%\. Po energy (\d+)%\.$/, (mins,cpu,ram,po) => `🖥️ ថ្ងៃនេះអ្នកបានប្រើ Mac សកម្ម ${mins} នាទី។ មិនមានទិន្នន័យថ្ម។ CPU ${cpu}% RAM ${ram}%។ ថាមពល Po ${po}%។`],
  [/^⚡ Po is tired/, ()=>'⚡ Po ហត់ហើយ សុំសម្រាកសាកថាមពលបន្តិចណា។'],
  [/^⚡ Po energy is full/, ()=>'⚡ ថាមពល Po ពេញវិញហើយ!'],
  [/^Most memory: (.+)\.$/, (apps) => `ប្រើអង្គចងចាំច្រើនជាងគេ៖ ${apps}។`],
  [/^Most CPU: (.+)\.$/, (apps) => `ប្រើ CPU ច្រើនជាងគេ៖ ${apps}។`],
  [/^🔥 CPU usage is (\d+)%\./,(level)=>`🔥 ស៊ីភីយូកំពុងប្រើ ${level} ភាគរយខ្ពស់។ បងអាចពិនិត្យកម្មវិធីដែលកំពុងប្រើច្រើនបាន។`],
  [/^🔥 (.+) has been using a lot of CPU\./, (app) => `🔥 ${app} ប្រើ CPU ច្រើនណាស់។ បើមិនប្រើទេ សូមបិទវា។`],
  [/^🎲 You rolled (\d)!$/, (n) => `🎲 ចេញលេខ ${n}!`],
  [/^🪙 Heads!$/, () => '🪙 ក្បាល!'],
  [/^🪙 Tails!$/, () => '🪙 កន្ទុយ!'],
  [/^🔔 Almost time! (\d+) (minutes|seconds) left \(20% or less\): (.+)$/, (n,unit,task)=>`🔔 ជិតដល់ម៉ោងហើយ! នៅសល់ ${n} ${unit==='minutes'?'នាទី':'វិនាទី'} ប្រហែលម្ភៃភាគរយ ឬតិចជាងនេះ។ ${task}។`],
  [/^🔔 In (\d+) minutes: (.+)$/, (minutes, what) => `🔔 ${minutes} នាទីទៀត៖ ${what}`],
  [/^🕘 It's (\d+) o'clock\.$/, (hour) => `🕘 ឥឡូវនេះម៉ោង ${hour} ហើយ។`],
  [/^🧹 I freed ([\d.]+) GB/, (size) => `🧹 ខ្ញុំបានបញ្ចេញអង្គចងចាំ ${size} GB ហើយ។`],
  [/^🧹 My AI model was not/, () => '🧹 មិនមានអ្វីត្រូវសម្អាតច្រើនទេ។'],
  [/^🔥 (.+?) has been using a lot of CPU/, (name) => `🔥 ${name} កំពុងប្រើ CPU ច្រើន។ បើមិនប្រើទេ សូមបិទវា។`],
  [/^🔍 Memory (\d+)% used\.$/, (used) => `🔍 អង្គចងចាំប្រើអស់ ${used}%។`],
  [/^Most memory: (.*)\.$/, (list) => `ប្រើអង្គចងចាំច្រើនជាងគេ៖ ${list}។`],
  [/^Most CPU: (.*)\.$/, (list) => `ប្រើ CPU ច្រើនជាងគេ៖ ${list}។`],
  [/^(Still up\?|Good morning!|Good afternoon!|Good evening!) (.+?) is here\. 🌱(?: You have (\d+) things? on your list\.)?$/,
    (hello, name, count) => `${HELLO[hello]} ខ្ញុំ${name === 'Po' ? 'ប៉ូ' : name} ជាជំនួយការរបស់អ្នក នៅទីនេះហើយ។ 🌱${count ? ` អ្នកមានការងារ ${count} ក្នុងបញ្ជី។` : ''}`],
  [/^Have you had breakfast yet\?$/, () => 'ព្រឹកនេះ អ្នកបានញ៉ាំអាហារពេលព្រឹកហើយឬនៅ?'],
  [/^It is Saturday\. Any plans to go out with family or loved ones today\?$/, () => 'ថ្ងៃនេះថ្ងៃសៅរ៍ អ្នកមានគម្រោងទៅណាជាមួយគ្រួសារ ឬមនុស្សជាទីស្រឡាញ់ទេ?'],
  [/^It is Sunday\. Any plans to spend time with family or someone you love today\?$/, () => 'ថ្ងៃនេះថ្ងៃអាទិត្យ អ្នកមានគម្រោងចំណាយពេលជាមួយគ្រួសារ ឬមនុស្សជាទីស្រឡាញ់ទេ?'],
  [/^What are your plans for today\?$/, () => 'ថ្ងៃនេះអ្នកមានគម្រោងធ្វើអ្វីខ្លះ?'],
  [/^Have you had lunch yet\?$/, () => 'ថ្ងៃត្រង់នេះបានញ៉ាំបាយហើយនៅ?'],
  [/^Have you had some water this afternoon\?$/, () => 'រសៀលនេះបានផឹកទឹកខ្លះហើយនៅ?'],
  [/^Have you had dinner yet\? How was your day\?$/, () => 'ល្ងាចនេះបានញ៉ាំបាយហើយនៅ? ថ្ងៃនេះយ៉ាងម៉េចដែរ?'],
  [/^📅 Today is Christmas!$/,()=> '📅 ថ្ងៃនេះជាបុណ្យណូអែល! រីករាយបុណ្យណូអែល។'],
  [/^📅 Today is New Year's Day!$/,()=> '📅 ថ្ងៃនេះជាថ្ងៃចូលឆ្នាំសកល! សួស្តីឆ្នាំថ្មី។'],
  [/^📅 Today is (.+)!$/, (name)=> `📅 ថ្ងៃនេះជាថ្ងៃ ${name}។`],
  [/^📅 Today: (.+)\.$/, (name)=> `📅 ថ្ងៃនេះមានព្រឹត្តិការណ៍៖ ${name}។`],
  [/^📅 Upcoming calendar event: (.+), at (.+)\.$/, (name,time)=> `📅 ជិតដល់ព្រឹត្តិការណ៍ ${name} នៅម៉ោង ${time} ហើយ។`],
  [/^Nothing planned\. Enjoy your day!$/, () => 'ថ្ងៃនេះគ្មានគម្រោងទេ។ សូមរីករាយ!'],
  [/^📝 To do: (.*)\.$/, (list) => `📝 ការងារត្រូវធ្វើ៖ ${list.replace(/ and (\d+) more$/, ' និង $1 ទៀត')}។`],
  [/^🌙 It is (\d+):00\. Time for bed\./, (h)=>`🌙 ម៉ោង ${h} ហើយ។ ដល់ម៉ោងចូលគេងហើយ។ សូមគេងលក់ស្រួលណា។`],
  [/^☀️ It is (\d+):00\. Time to wake up\./, (h)=>`☀️ អរុណសួស្តី! ម៉ោង ${h} ហើយ។ ដល់ម៉ោងក្រោកពីគេងហើយ។`],
  [/It's late\. Time to sleep/, () => '🌙 យប់ជ្រៅហើយ សម្រាកខ្លះទៅណា។'],
  [/^🍚 It's (breakfast|lunch|dinner) time/, (meal) => `🍚 ដល់ពេលញ៉ាំ${MEALS[meal]}ហើយ។ បានញ៉ាំអាហារហើយឬនៅ?`],
  [/^🧘 /, () => '🧘 ធ្វើការយូរហើយ។ បានក្រោកសម្រាក និងលាតដៃលាតជើងហើយឬនៅ?'],
  [/^💧 Have you had some water (this morning|this afternoon|this evening|tonight)\?$/, (when) => `💧 ${({'this morning':'ព្រឹកនេះ','this afternoon':'រសៀលនេះ','this evening':'ល្ងាចនេះ','tonight':'យប់នេះ'})[when]}បានផឹកទឹកខ្លះហើយនៅ?`],
  [/^💧 Have you had a glass of water (this morning|this afternoon|this evening|tonight)\?$/, (when) => `💧 ${({'this morning':'ព្រឹកនេះ','this afternoon':'រសៀលនេះ','this evening':'ល្ងាចនេះ','tonight':'យប់នេះ'})[when]}បានផឹកទឹកមួយកែវហើយនៅ?`],
  [/^💧 Remember to drink some water (this morning|this afternoon|this evening|tonight)\.$/, (when) => `💧 ${({'this morning':'ព្រឹកនេះ','this afternoon':'រសៀលនេះ','this evening':'ល្ងាចនេះ','tonight':'យប់នេះ'})[when]}កុំភ្លេចផឹកទឹកផងណា។`],
  [/^💧 /, () => '💧 ដល់ពេលផឹកទឹកហើយ!'],
  [/^🔌 Charger connected, at (\d+)%\.$/, (level)=>`🔌 បានភ្ជាប់ឆ្នាំងសាកហើយ។ ថ្មនៅសល់ ${level} ភាគរយ។ អរគុណ!`],
  [/^🔌 Charging now, at (\d+)%\.$/, (level) => `🔌 បានដោតឆ្នាំងសាកហើយ។ កំពុងសាកថ្ម ថ្មនៅសល់ ${level} ភាគរយ។ អរគុណ!`],
  [/^🔋 Unplugged, at (\d+)%\.$/, (level) => `🔋 បានដកឆ្នាំងសាកហើយ ថ្មនៅ ${level}%។`],
  [/^🔋 Battery is full/, () => '🔋 ថ្មពេញហើយ។ អាចដកឆ្នាំងសាកបាន។'],
  [/^🪫 Battery at (\d+)%/, (level) => `🪫 ថ្មនៅសល់តែ ${level}%។ សូមសាកថ្មផង!`],
  [/^🐘 Memory is (\d+)% full/, (used) => `🐘 អង្គចងចាំប្រើអស់ ${used}% ហើយ។ សូមបិទកម្មវិធីខ្លះ។`],
  [/^👋 Welcome back!$/, () => '👋 ស្វាគមន៍ការត្រឡប់មកវិញ!'],
  [/^🏃 Exercise time \((\d{2}):(\d{2})\)\./, (h,m) => `🏃 ម៉ោង ${Number(h)} ${Number(m)?Number(m)+' នាទី':''} ដល់ពេលហាត់ប្រាណហើយ។ ថ្ងៃនេះបានហាត់ប្រាណហើយឬនៅ?`],
  [/^🏃 Have you exercised today/, () => '🏃 ថ្ងៃនេះបានហាត់ប្រាណហើយឬនៅ? សូមដើរលេង ឬលាតដៃលាតជើងបន្តិចពេលទំនេរ។'],
  [/^👀 Rest your eyes/, () => '👀 បានសម្រាកភ្នែក ដោយមើលទៅឆ្ងាយ ២០ វិនាទីហើយឬនៅ?'],
  [/^🎉 Friendship level (\d+)!/, (level) => `🎉 មិត្តភាពឡើងដល់កម្រិត ${level}! អរគុណដែលមើលថែខ្ញុំ។`],
  [/^🍅 Focus time: (\d+) minutes/, (minutes) => `🍅 ដល់ពេលផ្ដោតអារម្មណ៍ ${minutes} នាទី។ ខ្ញុំនឹងនៅស្ងៀម។`],
  [/^☕ Break time: (\d+) minutes/, (minutes) => `☕ ដល់ពេលសម្រាក ${minutes} នាទី។`],
  [/^🎉 Focus done/, () => '🎉 ចប់ពេលផ្ដោតអារម្មណ៍ហើយ! សម្រាក ៥ នាទីសិន។'],
  [/^⏰ Break is over/, () => '⏰ ចប់ពេលសម្រាកហើយ។'],
  [/^⏱️ OK! I will alert you in (\d+) min\.$/, (minutes) => `⏱️ បាទ! ខ្ញុំនឹងរំលឹកអ្នកក្នុង ${minutes} នាទីទៀត។`],
  [/^⏱️ Stopped at (.+)\.$/, (time) => `⏱️ បានឈប់នៅ ${time}។`],
  [/^📝 Added to your list\.$/, () => '📝 បានបន្ថែមក្នុងបញ្ជីហើយ។'],
  [/^⭐ Added to your favourites\.$/, () => '⭐ បានបន្ថែមក្នុងចំណូលចិត្តហើយ។'],
  [/^⏰ It is (\d{2}):(\d{2})\. Reminder: (.+)$/, (h,m,what) => `⏰ ម៉ោង ${Number(h)}${Number(m)?' និង '+Number(m)+' នាទី':''} ហើយ។ ដល់ពេល ${what}។`],
  [/^⏰ (.+)$/, (what) => `⏰ ខ្ញុំសូមរំលឹកអ្នក៖ ${what}`],
];

const CONTEXT_QUESTIONS = {
  "Did you sleep well last night?": "យប់មិញគេងលក់ស្រួលទេ?",
  "Have you had some water this morning?": "ព្រឹកនេះអ្នកបានផឹកទឹកហើយឬនៅ?",
  "How are you feeling this morning?": "ព្រឹកនេះមានអារម្មណ៍យ៉ាងម៉េចដែរ?",
  "Ready for the day?": "ត្រៀមខ្លួនសម្រាប់ថ្ងៃថ្មីហើយឬនៅ?",
  "What are you looking forward to today?": "ថ្ងៃនេះមានអ្វីដែលអ្នកទន្ទឹងរង់ចាំទេ?",
  "Have you had a moment to stretch this morning?": "ព្រឹកនេះបានលាតដៃលាតជើងបន្តិចហើយនៅ?",
  "Have you taken a little break yet?": "បានសម្រាកបន្តិចហើយនៅ?",
  "Did your morning go well?": "ការងារព្រឹកមិញរលូនទេ?",
  "Have you had enough water today?": "ថ្ងៃនេះបានផឹកទឹកគ្រប់គ្រាន់ហើយនៅ?",
  "How is your afternoon going?": "រសៀលនេះយ៉ាងម៉េចដែរ?",
  "Have you had time to rest a little?": "មានពេលសម្រាកបន្តិចហើយនៅ?",
  "Is there anything you still need to finish today?": "ថ្ងៃនេះនៅសល់ការងារអីដែលត្រូវធ្វើទៀតទេ?",
  "Did something nice happen today?": "ថ្ងៃនេះមានរឿងអ្វីល្អៗកើតឡើងទេ?",
  "Have you had a moment to relax this evening?": "ល្ងាចនេះមានពេលសម្រាកខ្លះទេ?",
  "Is there anything you want to prepare for tomorrow?": "មានអ្វីចង់រៀបចំសម្រាប់ថ្ងៃស្អែកទេ?",
  "Is there one thing you want to finish today?": "ថ្ងៃនេះមានការងារអីចង់បញ្ចប់ជាពិសេសទេ?",
  "Anything special planned for today?": "ថ្ងៃនេះមានគម្រោងពិសេសអ្វីទេ?",
  "What would make today a good day?": "ថ្ងៃនេះធ្វើអ្វីទៅឱ្យអ្នកសប្បាយចិត្ត?",
  "Do you have a busy day ahead?": "ថ្ងៃនេះមានការងារច្រើនទេ?",
  "Is there something you are looking forward to today?": "ថ្ងៃនេះមានអ្វីដែលរង់ចាំដោយរីករាយទេ?",
  "Have you made time for yourself today?": "ថ្ងៃនេះមានពេលសម្រាប់ខ្លួនឯងខ្លះទេ?",
  "It is Saturday. Are you planning a little time for yourself or your family?": "ថ្ងៃនេះថ្ងៃសៅរ៍ មានគម្រោងសម្រាកជាមួយគ្រួសារ ឬទុកពេលឱ្យខ្លួនឯងទេ?",
  "It is Saturday. Would you like to spend time with someone you love today?": "ថ្ងៃនេះថ្ងៃសៅរ៍ ចង់ចំណាយពេលជាមួយមនុស្សជាទីស្រឡាញ់ទេ?",
  "It is Sunday. Are you going anywhere with your family today?": "ថ្ងៃនេះថ្ងៃអាទិត្យ មានគម្រោងដើរលេងជាមួយគ្រួសារទេ?",
  "It is Sunday. How are you planning to relax before the new week?": "ថ្ងៃនេះថ្ងៃអាទិត្យ មានគម្រោងសម្រាកបែបណាមុនចាប់ផ្ដើមសប្ដាហ៍ថ្មី?"
};

// Line by line. Anything unknown, such as your own reminder text, stays as written.
function toKhmer(text) {
  return String(text).replace(/(Po energy \d+%\.) (Display brightness \d+%\.)/,'$1\n$2').split('\n').map((line) => {
    if (Object.hasOwn(CONTEXT_QUESTIONS,line)) return CONTEXT_QUESTIONS[line];
    for (const [pattern, say] of LINES) {
      const found = line.match(pattern);
      if (found) return say(...found.slice(1));
    }
    return line;
  }).join('\n');
}

const UNITS = ['សូន្យ', 'មួយ', 'ពីរ', 'បី', 'បួន', 'ប្រាំ', 'ប្រាំមួយ', 'ប្រាំពីរ', 'ប្រាំបី', 'ប្រាំបួន'];
const TENS = ['', 'ដប់', 'ម្ភៃ', 'សាមសិប', 'សែសិប', 'ហាសិប', 'ហុកសិប', 'ចិតសិប', 'ប៉ែតសិប', 'កៅសិប'];

function words(n) {
  if (n < 10) return UNITS[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? UNITS[n % 10] : '');
  const [size, name] = n < 1000 ? [100, 'រយ'] : [1000, 'ពាន់'];
  return words(Math.floor(n / size)) + name + (n % size ? words(n % size) : '');
}

// Writes out Western or Khmer digits and the percent sign.
function sayNumbers(text) {
  return String(text)
    .replace(/[០-៩]/g, (digit) => String(digit.charCodeAt(0) - 0x17e0))
    .replace(/\d+/g, (digits) => (digits.length <= 6 ? words(Number(digits)) : [...digits].map((d) => UNITS[d]).join(' ')))
    .replace(/%/g, 'ភាគរយ');
}

export { toKhmer, sayNumbers };
