// Reminders: a title, a moment, how often it repeats and an early warning. No Electron here.
// A record is {id, text, at, repeat?, early?, warned?, day?}; old daily alarms have `clock`.

const REPEATS = { once: 'Once', daily: 'Every day', weekdays: 'Monday to Friday', weekly: 'Every week', monthly: 'Every month' };
const EARLY = [0, 5, 10, 20, 30, 60]; // minutes of warning before the time itself
const MOST = 50;

const repeatOf = (r) => r.repeat || (r.clock ? 'daily' : 'once');
const isWeekend = (date) => date.getDay() === 0 || date.getDay() === 6;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// The time after this one that is still to come, or null for a reminder that happens once.
function after(record, now) {
  const repeat = repeatOf(record);
  if (repeat === 'once') return null;
  const next = new Date(record.at);
  const day = record.day || next.getDate(); // a monthly 31st stays the last day of short months
  do {
    if (repeat === 'monthly') {
      next.setDate(1);
      next.setMonth(next.getMonth() + 1);
      next.setDate(Math.min(day, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
    } else next.setDate(next.getDate() + (repeat === 'weekly' ? 7 : 1));
  } while (next.getTime() <= now || (repeat === 'weekdays' && isWeekend(next)));
  return next.getTime();
}

// Checks what the form asked for. Returns {record} or {error}.
// date is YYYY-MM-DD (today when empty) and time is HH:MM.
function make({ id, title, date, time, repeat = 'once', early = 0, earlyPercent = 0 }: { id?: string; title?: string; date?: string; time?: string; repeat?: string; early?: number; earlyPercent?: number }, now = Date.now()) {
  const text = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!text) return { error: 'Give the reminder a title.' };
  const clock = String(time || '').match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!clock) return { error: 'Set the time.' };
  if (!Object.hasOwn(REPEATS, repeat)) return { error: 'Choose how often.' };
  if (!EARLY.includes(Number(early)) || ![0,20].includes(Number(earlyPercent))) return { error: 'Choose the early warning.' };
  const at = new Date(now);
  if (date) {
    const day = String(date).match(/^(\d{4})-(\d\d)-(\d\d)$/);
    if (!day) return { error: 'That date is not right.' };
    at.setFullYear(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
  }
  at.setHours(Number(clock[1]), Number(clock[2]), 0, 0);
  let record = { id: id || newId(), text, at: at.getTime(), repeat, early: Number(early), day: at.getDate() };
  if (record.at <= now) {
    // A time that has passed today means tomorrow, unless a day was picked.
    if (repeat !== 'once') record.at = after(record, now);
    else if (!date) record.at = at.setDate(at.getDate() + 1);
    else return { error: 'That time has already passed.' };
  } else if (repeat === 'weekdays' && isWeekend(at)) record.at = after(record, now);
  return { record: {...record,earlyPercent:Number(earlyPercent),startAt:now} };
}

// Percentage warning uses the interval from creation (or the last occurrence).
// Keep fixed-minute warnings backwards compatible.
function remainingPercent(record:{at:number;startAt?:number|null},now:number):number|null{
 if(typeof record.startAt!=='number'||!Number.isFinite(record.startAt)||record.startAt>=record.at)return null;
 return Math.min(100,Math.max(0,Math.ceil((record.at-now)/(record.at-record.startAt)*100)));
}
function warningAt(record:any):number{
  if(record.earlyPercent===20 && Number.isFinite(record.startAt)&&record.startAt<record.at)
    return record.at-(record.at-record.startAt)*.20;
  return record.early?record.at-record.early*60000:Infinity;
}

// Sorts out what is due: what to announce now, what to warn about, and what stays.
function check(list, now = Date.now()) {
  const due = [];
  const soon = [];
  const keep = [];
  for (const record of list) {
    if (record.at <= now) {
      due.push(record);
      const next = after(record, now);
      if (next) keep.push({ ...record, at: next, startAt: record.at, warned: false });
    } else if (!record.warned && warningAt(record) <= now) {
      soon.push(record);
      keep.push({ ...record, warned: true });
    } else keep.push(record);
  }
  return { due, soon, keep };
}

const two = (n) => String(n).padStart(2, '0');

// What the window needs to list a reminder and to fill the form again.
function view(record, now = Date.now()) {
  const at = new Date(record.at);
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
  const day = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : at.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
  const clock = `${two(at.getHours())}:${two(at.getMinutes())}`;
  const repeat = repeatOf(record);
  return {
    id: record.id,
    at: record.at,
    startAt: Number.isFinite(record.startAt)?record.startAt:null,
    title: record.text,
    date: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`,
    time: clock,
    repeat,
    early: record.early || 0,
    earlyPercent:record.earlyPercent||0,
    when: [`${day} ${clock}`, repeat !== 'once' && REPEATS[repeat], record.earlyPercent===20?'នៅសល់ ២០% រំលឹក':record.early && `warns ${record.early} min before`].filter(Boolean).join(' · '),
  };
}

export { REPEATS, EARLY, MOST, make, check, after, view, newId,warningAt,remainingPercent };
