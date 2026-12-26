// Safe, immediate replies for everyday questions. No model, network or side effects.
declare const require: (path:string)=>any;
function lunarToday(now:Date){return (typeof require==='function'?require('./renderer/khmer-calendar.js').poKhmerCalendar:(globalThis as any).poKhmerCalendar)?.(now);}
type Context = { now: Date; language: string; battery: {level: number; charging: boolean} | null; name: string; cpu?:number; ram?:number; brightness?:number|null; temperature?:number|null; activeMinutes?:number; energy?:number };
// Match conversational ASR phrasing, but never take over commands or questions about other devices.
export function metricIntent(message:string):'battery'|'cpu'|'ram'|'brightness'|'temperature'|'system'|null{
  const s=message.toLowerCase().trim();
  if (/បិទ|លុប|ផ្លាស់ប្តូរ|ទូរស័ព្ទ|phone|shutdown|delete|change|restart|turn off|tomorrow|another/i.test(s)) return null;
  const ask=/ប៉ុន្មាន|ភាគរយ|នៅសល់|កម្រិត|ស្ថានភាព|how much|what|status|usage|percent|level/i.test(s);
  if (/ថ្ម|battery/i.test(s) && (ask || /^(?:ថ្ម|battery)$/i.test(s))) return 'battery';
  if (/cpu|ស៊ីភីយូ/i.test(s) && (ask || /^cpu$/i.test(s))) return 'cpu';
  if (/ram|រ៉េម|អង្គចងចាំ|memory usage/i.test(s) && (ask || /^ram$/i.test(s))) return 'ram';
  if (/កម្ដៅ|កំដៅ|សីតុណ្ហភាព|temperature/i.test(s)&&(/ម៉ាស៊ីន|កុំព្យូទ័រ|mac|computer|cpu|temperature|ប៉ុន្មាន/i.test(s)))return 'temperature';
  if (/ពន្លឺអេក្រង់|កម្រិតពន្លឺ|brightness/i.test(s)) return 'brightness';
  if (/ម៉ាស៊ីន|កុំព្យូទ័រ|computer|mac|system/i.test(s) && /ស្ថានភាព|ដំណើរការ|ប្រើ.*ភាគរយ|status/i.test(s)) return 'system';
  return null;
}
export function quickReply(message: string, context: Context): string | null {
  const s = String(message).trim().toLowerCase().replace(/^(?:hey\s+po|po|ប៉ូ|ពូ)[,៖។:\s]*/iu,'').replace(/^(?:តើ|សូមប្រាប់|ជួយប្រាប់)\s*/u,'').replace(/[!?។,.]+$/g, '').replace(/\s+/g, ' ');
  const km = context.language === 'km' || (context.language !== 'en' && /[\u1780-\u17ff]/.test(s));
  const metric=metricIntent(s);
  const unknown=km?'មិនទាន់អាចអានព័ត៌មាននេះបានទេ។':'That reading is currently unavailable.';
  if(metric==='battery'){const b=context.battery;return b?(km?`ថ្មនៅសល់ ${b.level} ភាគរយ។ ${b.charging?'កំពុងសាកថ្ម។':'មិនកំពុងសាកថ្មទេ។'}`:`Battery is at ${b.level} percent, ${b.charging?'charging':'not charging'}.`):(km?'មិនទាន់អាចអានកម្រិតថ្មបានទេ។':'The battery reading is not available yet.');}
  if(metric==='cpu')return context.cpu==null?unknown:km?`CPU ប្រើ ${context.cpu} ភាគរយ។`:`CPU usage is ${context.cpu} percent.`;
  if(metric==='ram')return context.ram==null?unknown:km?`RAM ប្រើ ${context.ram} ភាគរយ។`:`RAM usage is ${context.ram} percent.`;
  if(metric==='temperature')return context.temperature==null?unknown:km?`កម្ដៅបន្ទះឈីប ${Math.round(context.temperature*10)/10} អង្សាសេ។`:`Chip temperature is ${Math.round(context.temperature*10)/10} degrees Celsius.`;
  if(metric==='brightness')return context.brightness==null?unknown:km?`ពន្លឺអេក្រង់ ${context.brightness} ភាគរយ។`:`Screen brightness is ${context.brightness} percent.`;
  if(metric==='system'){
    const figures=[context.cpu==null?'':`CPU ${context.cpu}%`,context.ram==null?'':`RAM ${context.ram}%`,context.battery?`${km?'ថ្ម':'Battery'} ${context.battery.level}%`:'',context.brightness==null?'':`${km?'ពន្លឺ':'Brightness'} ${context.brightness}%`].filter(Boolean);
    return figures.length?figures.join(', '):unknown;
  }
  const time = new Intl.DateTimeFormat('en-GB', {hour:'2-digit',minute:'2-digit',hour12:false}).format(context.now);
  const khmerQuestion=s.replace(/[\s\u200b\u200c\u200d]/gu,'').replace(/^(?:សូម|ជួយ|ប្រាប់ខ្ញុំ|តើ)+/u,'');
  if (/^(?:what(?: is|'s) the time|what time is it(?: now)?|current time|time now|tell me the time)$/.test(s) ||
      /^(?:(?:ពេលនេះ|ពេលឥឡូវនេះ|ឥឡូវនេះ|ឥឡូវ|ឥលូវនេះ|ឥលូវ|នេះ|បច្ចុប្បន្ន)?ម៉ោង(?:ប៉ុន្មាន|ប៉ុន្មានពេល|អ្វី|អី)(?:ហើយ|ដែរ|ហើយប៉ូ)?|ម៉ោង(?:ឥឡូវនេះ|ពេលនេះ))$/u.test(khmerQuestion))
    return km ? `ឥឡូវនេះម៉ោង ${time}។` : `It is ${time}.`;
  if (/^(?:ប្រតិទិនចន្ទគតិ|ថ្ងៃខ្មែរ(?:ថ្ងៃនេះ)?|ថ្ងៃនេះ(?:កើត|រោច|ត្រូវនឹងថ្ងៃខ្មែរអ្វី)|កាលបរិច្ឆេទចន្ទគតិ(?:ថ្ងៃនេះ)?|khmer lunar date|lunar date(?: today)?)$/.test(s)) {
    const lunar=lunarToday(context.now);
    return lunar ? `${lunar.text} ត្រូវនឹង ${lunar.solar}។` : (km?'មិនទាន់អាចគណនាប្រតិទិនចន្ទគតិបានទេ។':'The Khmer lunar date is unavailable.');
  }
  const dateQuestion=khmerQuestion.replace(/[?។,៖.!]/gu,'');
  // ASR sometimes drops the rest after "today?". Return the short factual
  // solar date instead of waiting for a model to guess.
  if(/^(?:ថ្ងៃនេះ|ថ្ងៃនេះហើយ|ថ្ងៃនេះជា|ថ្ងៃនេះត្រូវនឹង|នេះជាថ្ងៃ)$/u.test(dateQuestion)||/^(?:today|the date)$/i.test(s)){
    const lunar=km?lunarToday(context.now):null;
    const date=new Intl.DateTimeFormat(km?'km-KH':'en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'}).format(context.now);
    return km?(lunar?`ថ្ងៃនេះ ${lunar.text.split(' ')[0]} ${lunar.solar}។`:`ថ្ងៃនេះ ${date}។`):`Today is ${date}.`;
  }

  if (/^(?:what(?: is|'s) the date(?: today)?|what day is it|today's date|what month is it|what year is it)$/.test(s)||
      /^(?:ថ្ងៃខែឆ្នាំថ្ងៃនេះ|(?:ថ្ងៃនេះ|នេះ|ពេលនេះ|ឥឡូវនេះ)?(?:ត្រូវនឹង|ជា)?(?:ថ្ងៃ(?:ទី)?(?:ប៉ុន្មាន|អ្វី|អី)(?:ហើយ)?(?:ខែ(?:អ្វី|អី|ប៉ុន្មាន))?(?:ឆ្នាំ(?:អ្វី|អី|ប៉ុន្មាន))?|ថ្ងៃខែឆ្នាំ(?:អ្វី|អី|ប៉ុន្មាន)|ខែ(?:អ្វី|អី|ប៉ុន្មាន)(?:ឆ្នាំ(?:អ្វី|អី|ប៉ុន្មាន))?|ឆ្នាំ(?:អ្វី|អី|ប៉ុន្មាន))|ថ្ងៃអ្វីថ្ងៃនេះ|កាលបរិច្ឆេទថ្ងៃនេះ)$/u.test(dateQuestion)) {
    const date = new Intl.DateTimeFormat(km?'km-KH':'en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'}).format(context.now);
    const lunar=km?lunarToday(context.now):null;
    return km ? (lunar?`${lunar.text} ត្រូវនឹង ${lunar.solar}។`:`ថ្ងៃនេះ ${date}។`) : `Today is ${date}.`;
  }
  if (/^(?:battery(?: level| status)?|how much battery(?: is left)?|what(?: is|'s) the battery percentage|ថ្មប៉ុន្មាន(?:ភាគរយ)?(?:ហើយ)?|ថ្មនៅសល់ប៉ុន្មាន(?:ភាគរយ)?|ថ្មម៉ាស៊ីននៅសល់ប៉ុន្មាន(?:ភាគរយ)?)$/.test(s)) {
    const b = context.battery;
    if (!b) return km ? 'មិនទាន់អាចអានកម្រិតថ្មបានទេ។' : 'The battery reading is not available yet.';
    return km ? `ថ្មនៅសល់ ${b.level} ភាគរយ។ ${b.charging?'កំពុងសាកថ្ម។':'មិនកំពុងសាកថ្មទេ។'}` : `Battery is at ${b.level} percent, ${b.charging?'charging':'not charging'}.`;
  }
  if (/^(?:cpu(?: usage)?|how much cpu(?: is used)?|cpu ប៉ុន្មាន(?:ភាគរយ)?|cpu ប្រើប៉ុន្មាន(?:ភាគរយ)?)$/i.test(s) && context.cpu!==undefined)
    return km ? `CPU កំពុងប្រើ ${context.cpu} ភាគរយ។` : `CPU is at ${context.cpu} percent.`;
  if (/^(?:ram(?: usage)?|memory usage|how much ram(?: is used)?|ram ប៉ុន្មាន(?:ភាគរយ)?|ram ប្រើប៉ុន្មាន(?:ភាគរយ)?|អង្គចងចាំប្រើប៉ុន្មាន(?:ភាគរយ)?)$/i.test(s) && context.ram!==undefined)
    return km ? `អង្គចងចាំប្រើ ${context.ram} ភាគរយ។` : `RAM usage is ${context.ram} percent.`;
  if (/^(?:brightness|display brightness|screen brightness|ពន្លឺអេក្រង់ប៉ុន្មាន(?:ភាគរយ)?|កម្រិតពន្លឺប៉ុន្មាន(?:ភាគរយ)?)$/i.test(s))
    return context.brightness==null ? (km?'មិនទាន់អាចអានកម្រិតពន្លឺបានទេ។':'Brightness is unavailable.') : (km?`ពន្លឺអេក្រង់ ${context.brightness} ភាគរយ។`:`Screen brightness is ${context.brightness} percent.`);
  if (/^(?:how long have i used (?:my )?(?:mac|computer)(?: today)?|computer usage today|ថ្ងៃនេះប្រើកុំព្យូទ័រប៉ុន្មាននាទី(?:ហើយ)?|ប្រើម៉ាស៊ីនប៉ុន្មាននាទី(?:ហើយ)?)$/i.test(s) && context.activeMinutes!==undefined)
    return km ? `ថ្ងៃនេះអ្នកបានប្រើ Mac សកម្ម ${context.activeMinutes} នាទី។` : `You have actively used your Mac for ${context.activeMinutes} minutes today.`;
  if (/^(?:computer status|mac status|system status|ស្ថានភាពកុំព្យូទ័រ|ស្ថានភាពម៉ាស៊ីន)$/i.test(s) && context.cpu!==undefined)
    return km ? `CPU ${context.cpu} ភាគរយ អង្គចងចាំ ${context.ram} ភាគរយ។ ${context.battery?'ថ្ម '+context.battery.level+' ភាគរយ។':''}` : `CPU ${context.cpu}%, RAM ${context.ram}%. ${context.battery?'Battery '+context.battery.level+'%.':''}`;
  if (/^(?:hi|hey|hello|សួស្តី|សួស្ដី|ជំរាបសួរ|ជម្រាបសួរ)$/.test(s))
    return km ? 'សួស្តី! ខ្ញុំនៅទីនេះ។' : 'Hello! I’m here.';
  if (/^(?:how are you|សុខសប្បាយទេ|អ្នកសុខសប្បាយទេ)$/.test(s))
    return km ? 'ខ្ញុំសុខសប្បាយ។ អរគុណ!' : 'I’m doing well, thank you!';
  if (/^(?:thank you|thanks|អរគុណ|អរគុណច្រើន)$/.test(s))
    return km ? 'មិនអីទេ!' : 'You’re welcome!';
  if (/^(?:who are you|what is your name|what's your name|អ្នកជានរណា|អ្នកឈ្មោះអី|អ្នកឈ្មោះអ្វី)$/.test(s))
    return km ? `ខ្ញុំឈ្មោះ ${context.name === "Po" ? "ប៉ូ" : context.name} ជាជំនួយការរបស់អ្នក។` : `I am ${context.name}, your assistant.`;
  return null;
}

// A single greeting at application launch, in the user's chosen language.
export function startupGreeting(now:Date,language:string):string{
  const h=now.getHours(),en=language==='en';
  if(h>=5&&h<12)return en?'Good morning! I am Po, your daily assistant!':'អរុណសួស្តី! ខ្ញុំប៉ូ ជាជំនួយការប្រចាំថ្ងៃរបស់អ្នក!';
  if(h>=12&&h<17)return en?'Good afternoon! I am Po, your daily assistant!':'ទិវាសួស្តី! ខ្ញុំប៉ូ ជាជំនួយការប្រចាំថ្ងៃរបស់អ្នក!';
  if(h>=17&&h<22)return en?'Good evening! I am Po, your daily assistant!':'សាយ័ណ្ហសួស្តី! ខ្ញុំប៉ូ ជាជំនួយការប្រចាំថ្ងៃរបស់អ្នក!';
  return en?'Good night! I am Po, your daily assistant!':'រាត្រីសួស្តី! ខ្ញុំប៉ូ ជាជំនួយការប្រចាំថ្ងៃរបស់អ្នក!';
}

// Deliberate short commands are handled locally rather than asking a language model.
export function petActionIntent(message:string):{name:string;khmer:string;english:string}|null {
  let text=message.trim().toLowerCase().replace(/[!?។,.]+$/g,'').trim();
  text=text.replace(/^(?:អូខេ|okay|ok)[,។!\s]*/iu,'');
  if(/^(?:ពោលទោស|ពូ|ប៉ូ)?សម្រាកចុះ$/u.test(text.replace(/\s+/g,'')))text='សម្រាក';
  text=text.replace(/^(?:(?:hey|hi|hello)\s+po|po|ប៉ូ|ពូ)[,។!\s]*/iu,'').replace(/^(?:សូមអ្នក|សូមឱ្យអ្នក|សូមឱ្យ|សូមធ្វើ|សូម|ជួយ|សុំ|please|can you)\s*/iu,'').trim();
  text=text.replace(/^(?:មេត្តា|សូមជួយ|ជួយ|សូម|សុំ|អ្នក)\s*/iu,'').replace(/(?:បន្តិច|ម្តង|ម្ដង|ផង|ណា)\s*$/u,'').trim();
  const actions:[RegExp,string,string,string][]=[
    [/^(?:ដើរ(?:ទៅ)?|walk(?: around)?)$/iu,'walk','បាទ ប៉ូនឹងដើរ។','I will walk.'],
    [/^(?:អង្គុយ(?:ចុះ)?|sit(?: down)?)$/iu,'sitting','បាទ ប៉ូអង្គុយហើយ។','I will sit.'],
    [/^(?:អង្គុយ\s*លេងជើង(?:ខ្លួនឯង)?|លេងជើងខ្លួនឯង|sit and play with (?:your )?feet|play with (?:your )?feet)$/iu,'playfeet','ប៉ូអង្គុយលេងជើងខ្លួនឯង។','I will sit and play with my feet.'],
    [/^(?:(?:អង្គុយ\s*)?(?:អេះ|អេស|កោស)ពោះ(?:លេង)?|(?:sit and )?scratch (?:your )?belly)$/iu,'scratchbelly','ប៉ូនឹងអង្គុយអេះពោះលេង។','I will sit and scratch my belly.'],
    [/^(?:ឈរ(?:ឡើង)?|stand(?: up)?)$/iu,'standing','បាទ ប៉ូនឹងឈរ។','I will stand.'],
    [/^(?:រត់លឿន|sprint)$/iu,'sprinting','ប៉ូនឹងរត់លឿន។','I will sprint.'],
    [/^(?:រត់|run)$/iu,'running','ប៉ូនឹងរត់។','I will run.'],
    [/^(?:លោត|jump)$/iu,'jumping','ប៉ូនឹងលោត។','I will jump.'],
    [/^(?:រាំ|dance)$/iu,'dancing','ប៉ូនឹងរាំ។','I will dance.'],
    [/^(?:គ្រវីដៃ|wave)$/iu,'wave','ប៉ូគ្រវីដៃ។','I will wave.'],
    [/^(?:ងក់ក្បាល|nod)$/iu,'nodding','បាទ ប៉ូងក់ក្បាល។','I will nod.'],
    [/^(?:មើលជុំវិញ|look around)$/iu,'lookingaround','ប៉ូនឹងមើលជុំវិញ។','I will look around.'],
    [/^(?:ឡើងលើ|ឡើងដើមឈើ|climb)$/iu,'climbing','ប៉ូនឹងឡើងទៅលើ។','I will climb.'],
    [/^(?:លេងទឹក|play in water)$/iu,'waterplay','ប៉ូនឹងលេងទឹក។','I will play in water.'],
    [/^(?:បង្វិល(?:ខ្លួន)?|spin)$/iu,'spinning','ប៉ូនឹងបង្វិលខ្លួន។','I will spin.'],
    [/^(?:អង្រួនក្បាល|ងាកក្បាល|shake (?:your )?head)$/iu,'shakinghead','ប៉ូនឹងងាកក្បាល។','I will shake my head.'],
    [/^(?:លាតសន្ធឹងខ្លួន|លាតខ្លួន|stretch)$/iu,'stretching','ប៉ូនឹងលាតសន្ធឹងខ្លួន។','I will stretch.'],
    [/^(?:គិត|think)$/iu,'thinking','ប៉ូកំពុងគិត។','I am thinking.'],
    [/^(?:យំ|cry)$/iu,'crying','ប៉ូយំតិចណា។','I will cry.'],
    [/^(?:ហត់|be tired)$/iu,'exhausted','ប៉ូហត់បន្តិច។','I feel tired.'],
    [/^(?:ឱប|hug)$/iu,'hug','ប៉ូឱបអ្នក។','Big hug!'],
    [/^(?:ហោះ|fly)$/iu,'fly','ប៉ូនឹងហោះ។','I will fly.'],
    [/^(?:រីករាយ|សប្បាយ|be happy)$/iu,'happy','ប៉ូសប្បាយចិត្តណាស់។','I am happy.'],
    [/^(?:ក្រៀមក្រំ|សោកសៅ|be sad)$/iu,'sad','ប៉ូក្រៀមក្រំបន្តិច។','I feel sad.'],
    [/^(?:សើច|laugh)$/iu,'laughing','ហាហាហា។','Haha!'],
    [/^(?:ខឹង|be angry)$/iu,'angry','ប៉ូធ្វើមុខខឹង។','I will look angry.'],
    [/^(?:អៀន|be shy)$/iu,'shy','ប៉ូអៀនណាស់។','I feel shy.'],
    [/^(?:ភ្ញាក់ផ្អើល|be surprised)$/iu,'surprised','អូហូ!','Wow!'],
    [/^(?:ចង់ដឹង|be curious)$/iu,'curious','ប៉ូចង់ដឹងណាស់។','I am curious.'],
    [/^(?:បង្ហាញក្តីស្រឡាញ់|show love)$/iu,'love','ប៉ូស្រឡាញ់អ្នក។','I love you!'],
    [/^(?:អបអរ|celebrate)$/iu,'celebrating','ជយោ!','Hooray!'],
    [/^(?:ធុញ|be bored)$/iu,'bored','ប៉ូអផ្សុកបន្តិច។','I am bored.'],
    [/^(?:ស្ងាប|yawn)$/iu,'yawning','ប៉ូងងុយតិច។','I feel sleepy.'],
    [/^(?:ឱ្យអាហារ|ញ៉ាំអី|feed|eat)$/iu,'feed','ប៉ូញ៉ាំអាហារ។','I will eat.'],
    [/^(?:ផឹកទឹក|drink water)$/iu,'water','ប៉ូផឹកទឹក។','I will drink water.'],
    [/^(?:លេង|play)$/iu,'play','ប៉ូនឹងលេង។','I will play.'],

    [/^(?:អង្គុយដេក|អង្គុយគេង|ដេកដោយអង្គុយ|គេងដោយអង្គុយ|ដេកអង្គុយ|គេងអង្គុយ|sleep sitting|sleep sitting down)$/iu,'sleep-sitting','ប៉ូសម្រាកសិនណា។','I will rest.'],
    [/^(?:សម្រាក(?:ចុះ|សិន|ទៅ)?|ទៅសម្រាក|គេង|ដេក|ដេកធម្មតា|គេងធម្មតា|sleep|lie down)$/iu,'sleep','ប៉ូសម្រាកសិនណា។','I will rest.'],
    [/^(?:ភ្ញាក់|ភ្ញាក់ឡើង|ក្រោក|ក្រោកឡើង|wake up)$/iu,'wake','ប៉ូភ្ញាក់ហើយ។','I am awake.']
  ];
  for(const [pattern,name,khmer,english] of actions)if(pattern.test(text))return {name,khmer,english};
  return null;
}


// Explicit voice reminder commands. Khmer spoken numbers and ASR-dropped
// spaces are accepted, but a missing or invalid time is never invented.
function spokenNumber(value:string):number{
 const s=value.replace(/[០-៩]/g,d=>String(d.charCodeAt(0)-0x17e0)).replace(/\s+/gu,'').trim();
 if(/^\d{1,3}$/.test(s))return Number(s);
 const ones=['សូន្យ','មួយ','ពីរ','បី','បួន','ប្រាំ','ប្រាំមួយ','ប្រាំពីរ','ប្រាំបី','ប្រាំបួន'];
 if(ones.includes(s))return ones.indexOf(s);
 for(const [prefix,tens] of [['ដប់',10],['ម្ភៃ',20],['សាមសិប',30],['សែសិប',40],['ហាសិប',50],['ហុកសិប',60]] as const){
  if(s===prefix)return tens;
  if(s.startsWith(prefix)){const n=ones.indexOf(s.slice(prefix.length));if(n>0)return tens+n;}
 }
 return -1;
}
const reminderPrefix=/^(?:(?:hey\s+po|ប៉ូ|ពូ|po)[,៖។\s]*)?(?:សូមអ្នក|សូមជួយ|សូម|ជួយ|អ្នក|សុំ)?\s*(?:កំណត់(?:ពេល|ម៉ោង)?\s*(?:ការ)?)?រំលឹក(?:ឱ្យខ្ញុំ|អោយខ្ញុំ|ខ្ញុំ)?\s*/iu;
function normalizeReminder(message:string){return message.trim().replace(/[០-៩]/g,d=>String(d.charCodeAt(0)-0x17e0)).replace(/[។.!?]+$/u,'').trim();}
export function reminderIntent(message:string):{minutes:number;text:string}|null{
 const raw=normalizeReminder(message);
 const km=reminderPrefix.test(raw)?raw.replace(reminderPrefix,'').match(/^(.*?)\s*(?:ក្នុង|ក្រោយ|រយៈពេល)\s*([\d\u1780-\u17ff\s]+?)\s*(នាទី|ម៉ោង)(?:ទៀត|ក្រោយ)?$/u):null;
 const en=raw.match(/^(?:please )?remind me(?: to)?\s*(.*?)\s+in (\d+)\s*(minutes?|hours?)$/iu);
 const match=km||en;if(!match)return null;
 const quantity=spokenNumber(match[2]),minutes=quantity*(/ម៉ោង|hours?/iu.test(match[3])?60:1);
 return Number.isInteger(minutes)&&minutes>0&&minutes<=1440?{minutes,text:match[1].trim()||'ការរំលឹក'}:null;
}
export function clockReminderIntent(message:string,now:Date=new Date()):{title:string;time:string;repeat:'once'|'daily';date?:string}|null{
 const raw=normalizeReminder(message);
 const isKm=reminderPrefix.test(raw);
 const km=isKm?raw.replace(reminderPrefix,'').match(/^(.+?)\s*(?:នៅ)?ម៉ោង\s*(.+)$/u):null;
 const en=raw.match(/^(?:please )?remind me(?: to)?\s*(.+?)\s+at\s+(.+)$/iu);
 const match=km||en;if(!match)return null;
 let title=match[1].trim(),clock=match[2].trim();
 const daily=/រៀងរាល់ថ្ងៃ|every day|daily/iu.test(clock);
 clock=clock.replace(/(?:រៀងរាល់ថ្ងៃ|every day|daily)/giu,'').trim();
 const tomorrow=/ថ្ងៃស្អែក|ស្អែក|tomorrow/iu.test(title+' '+clock);
 const today=/ថ្ងៃនេះ|today/iu.test(title+' '+clock);
 if(tomorrow&&today)return null;
 title=title.replace(/(?:ថ្ងៃស្អែក|ស្អែក|ថ្ងៃនេះ|\btomorrow\b|\btoday\b)/giu,'').trim();
 clock=clock.replace(/(?:ថ្ងៃស្អែក|ស្អែក|ថ្ងៃនេះ|\btomorrow\b|\btoday\b)/giu,'').trim();
 const period=clock.match(/(ព្រឹក|ថ្ងៃត្រង់|រសៀល|ល្ងាច|យប់|am|pm)/iu)?.[1].toLowerCase();
 if(period)clock=clock.replace(new RegExp(period,'iu'),'').trim();
 let h=-1,m=0;
 const numeric=clock.match(/^(\d{1,2})(?:\s*[:.]\s*(\d{1,2})|\s*(?:និង\s*)?(\d{1,2})\s*នាទី)?$/u);
 const half=clock.match(/^(.+?)\s*(?:កន្លះ|half)$/iu);
 const spoken=clock.match(/^(.+?)\s*(?:និង|[:.])\s*(.+?)(?:\s*នាទី)?$/u);
 if(numeric){h=Number(numeric[1]);m=Number(numeric[2]||numeric[3]||0);}
 else if(half){h=spokenNumber(half[1]);m=30;}
 else if(spoken){h=spokenNumber(spoken[1]);m=spokenNumber(spoken[2].replace(/នាទី$/u,''));}
 else h=spokenNumber(clock);
 if(!title||h<0||h>23||m<0||m>59)return null;
 if(period){
  if(h<1||h>12)return null;
  if(/^(?:pm|រសៀល|ល្ងាច|យប់|ថ្ងៃត្រង់)$/iu.test(period)&&h<12)h+=12;
  else if(/^(?:am|ព្រឹក)$/iu.test(period)&&h===12)h=0;
 }
 const d=new Date(now);if(tomorrow)d.setDate(d.getDate()+1);
 const date=tomorrow||today?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:undefined;
 return {title,time:`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`,repeat:daily?'daily':'once',...(date?{date}:{})};
}
