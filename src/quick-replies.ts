// Safe, immediate replies for everyday questions. No model, network or side effects.
type Context = { now: Date; language: string; battery: {level: number; charging: boolean} | null; name: string; cpu?:number; ram?:number; brightness?:number|null; activeMinutes?:number; energy?:number };
export function quickReply(message: string, context: Context): string | null {
  const s = String(message).trim().toLowerCase().replace(/[!?។,.]+$/g, '').replace(/\s+/g, ' ');
  const km = context.language === 'km' || (context.language !== 'en' && /[\u1780-\u17ff]/.test(s));
  const time = new Intl.DateTimeFormat('en-US', {hour:'numeric',minute:'2-digit',hour12:false}).format(context.now);
  if (/^(?:what(?: is|'s) the time|what time is it|current time|time now|ម៉ោងប៉ុន្មាន(?:ហើយ)?|ឥឡូវម៉ោងប៉ុន្មាន(?:ហើយ)?|ឥឡូវនេះម៉ោងប៉ុន្មាន(?:ហើយ)?)$/.test(s))
    return km ? `ឥឡូវនេះម៉ោង ${time}។` : `It is ${time}.`;
  if (/^(?:what(?: is|'s) the date(?: today)?|what day is it|today's date|ថ្ងៃនេះថ្ងៃទីប៉ុន្មាន|ថ្ងៃនេះថ្ងៃអ្វី|ថ្ងៃនេះថ្ងៃអី)$/.test(s)) {
    const date = new Intl.DateTimeFormat(km?'km-KH':'en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'}).format(context.now);
    return km ? `ថ្ងៃនេះ ${date}។` : `Today is ${date}.`;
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
