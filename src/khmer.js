// Khmer for the app's own fixed messages (chat replies come from the model),
// and numbers as words for the Khmer voice, which cannot read digits.

const MEALS = { lunch: 'បាយថ្ងៃត្រង់', dinner: 'បាយល្ងាច' };
const HELLO = { 'Still up?': 'មិនទាន់គេងទេឬ?', 'Good morning!': 'អរុណសួស្តី!', 'Good afternoon!': 'ទិវាសួស្តី!', 'Good evening!': 'សាយណ្ហសួស្តី!' };

const LINES = [
  [/^🕘 It's (\d+) o'clock\.$/, (hour) => `🕘 ឥឡូវនេះម៉ោង ${hour} ហើយ។`],
  [/^🧹 I freed ([\d.]+) GB/, (size) => `🧹 ខ្ញុំបានបញ្ចេញអង្គចងចាំ ${size} GB ហើយ។`],
  [/^🧹 My AI model was not/, () => '🧹 មិនមានអ្វីត្រូវសម្អាតច្រើនទេ។'],
  [/^🔥 (.+?) has been using a lot of CPU/, (name) => `🔥 ${name} កំពុងប្រើ CPU ច្រើន។ បើមិនប្រើទេ សូមបិទវា។`],
  [/^🔍 Memory (\d+)% used\.$/, (used) => `🔍 អង្គចងចាំប្រើអស់ ${used}%។`],
  [/^Most memory: (.*)\.$/, (list) => `ប្រើអង្គចងចាំច្រើនជាងគេ៖ ${list}។`],
  [/^Most CPU: (.*)\.$/, (list) => `ប្រើ CPU ច្រើនជាងគេ៖ ${list}។`],
  [/^(Still up\?|Good morning!|Good afternoon!|Good evening!) (.+?) is here\. 🌱(?: You have (\d+) things? on your list\.)?$/,
    (hello, name, count) => `${HELLO[hello]} ${name} នៅទីនេះហើយ។ 🌱${count ? ` អ្នកមានការងារ ${count} ក្នុងបញ្ជី។` : ''}`],
  [/^Nothing planned\. Enjoy your day!$/, () => 'ថ្ងៃនេះគ្មានគម្រោងទេ។ សូមរីករាយ!'],
  [/^📝 To do: (.*)\.$/, (list) => `📝 ការងារត្រូវធ្វើ៖ ${list.replace(/ and (\d+) more$/, ' និង $1 ទៀត')}។`],
  [/It's late\. Time to sleep/, () => '🌙 យប់ជ្រៅហើយ។ ដល់ពេលចូលគេងហើយណា! ជួបគ្នាថ្ងៃស្អែក។'],
  [/^🍚 It's (lunch|dinner) time/, (meal) => `🍚 ដល់ពេលញ៉ាំ${MEALS[meal]}ហើយ។ សូមទៅញ៉ាំបាយណា!`],
  [/^🧘 /, () => '🧘 អ្នកធ្វើការយូរហើយ។ ក្រោកឈរ ហើយពត់ខ្លួនបន្តិចសិន!'],
  [/^💧 /, () => '💧 ដល់ពេលផឹកទឹកហើយ!'],
  [/^🔌 Charging now, at (\d+)%\.$/, (level) => `🔌 កំពុងសាកថ្ម ថ្មនៅ ${level}%។`],
  [/^🔋 Unplugged, at (\d+)%\.$/, (level) => `🔋 បានដកឆ្នាំងសាកហើយ ថ្មនៅ ${level}%។`],
  [/^🔋 Battery is full/, () => '🔋 ថ្មពេញហើយ។ អាចដកឆ្នាំងសាកបាន។'],
  [/^🪫 Battery at (\d+)%/, (level) => `🪫 ថ្មនៅសល់តែ ${level}%។ សូមសាកថ្មផង!`],
  [/^🐘 Memory is (\d+)% full/, (used) => `🐘 អង្គចងចាំប្រើអស់ ${used}% ហើយ។ សូមបិទកម្មវិធីខ្លះ។`],
  [/^👋 Welcome back!$/, () => '👋 ស្វាគមន៍ការត្រឡប់មកវិញ!'],
  [/^👀 Rest your eyes/, () => '👀 សម្រាកភ្នែកបន្តិច ដោយមើលទៅឆ្ងាយ ២០ វិនាទី។'],
  [/^🎉 Friendship level (\d+)!/, (level) => `🎉 មិត្តភាពឡើងដល់កម្រិត ${level}! អរគុណដែលមើលថែខ្ញុំ។`],
  [/^🍅 Focus time: (\d+) minutes/, (minutes) => `🍅 ដល់ពេលផ្ដោតអារម្មណ៍ ${minutes} នាទី។ ខ្ញុំនឹងនៅស្ងៀម។`],
  [/^☕ Break time: (\d+) minutes/, (minutes) => `☕ ដល់ពេលសម្រាក ${minutes} នាទី។`],
  [/^🎉 Focus done/, () => '🎉 ចប់ពេលផ្ដោតអារម្មណ៍ហើយ! សម្រាក ៥ នាទីសិន។'],
  [/^⏰ Break is over/, () => '⏰ ចប់ពេលសម្រាកហើយ។'],
  [/^⏱️ OK! I will alert you in (\d+) min\.$/, (minutes) => `⏱️ បាទ! ខ្ញុំនឹងរំលឹកអ្នកក្នុង ${minutes} នាទីទៀត។`],
  [/^⏱️ Stopped at (.+)\.$/, (time) => `⏱️ បានឈប់នៅ ${time}។`],
  [/^📝 Added to your list\.$/, () => '📝 បានបន្ថែមក្នុងបញ្ជីហើយ។'],
  [/^⭐ Added to your favourites\.$/, () => '⭐ បានបន្ថែមក្នុងចំណូលចិត្តហើយ។'],
];

// Line by line. Anything unknown, such as your own reminder text, stays as written.
function toKhmer(text) {
  return String(text).split('\n').map((line) => {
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
    .replace(/[០-៩]/g, (digit) => digit.charCodeAt(0) - 0x17e0)
    .replace(/\d+/g, (digits) => (digits.length <= 6 ? words(Number(digits)) : [...digits].map((d) => UNITS[d]).join(' ')))
    .replace(/%/g, 'ភាគរយ');
}

module.exports = { toKhmer, sayNumbers };
