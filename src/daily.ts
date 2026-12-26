// Reminders, to-dos, countdowns, timers and daily care. The host shows what is announced and
// saves the profile, so this can be tested.
import * as planner from './reminders.js';
import * as countdowns from './countdowns.js';
import { createMonitor } from './alerts.js';
import { toKhmer } from './khmer.js';

export const MOST_TODOS = 30;
export const DAILY_DEFAULTS = {
  breakMinutes: 50, waterMinutes: 60, eyes: true, eyeInterval: 20, mealReminders: true,
  hourlyChime: false, reminderLanguage: 'km', quiet: false,
};

export type Announcement = { text: string; snooze: string; action: string; sound: boolean; quiet: boolean; notify: boolean; reminderVoice?: boolean };

export type DailyHost = {
  data: () => any; // the pet's saved profile
  nightAsleep: () => boolean;
  show: (announcement: Announcement) => void;
  wake: () => void;
  focusDone: () => void;
  save: () => void;
  now: () => number;
};

const clockLeft = (until: number, now: number) => {
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
};

export function createDaily(host: DailyHost) {
  const monitor = createMonitor();
  let focus: { kind: 'focus' | 'break'; minutes: number; until: number } | null = null;
  let stopwatch = 0;
  let eyeMinutes = 0;
  let chimed = -1;

  function announce(message: string, { notify = false, snooze = '', action = '', reminder = true } = {}) {
    const data = host.data();
    const night = host.nightAsleep();
    if (night && !snooze && !/^(?:🔔|⏰)/u.test(message)) return;
    const important = notify || Boolean(snooze);
    if (!important && data.quiet) return;
    const translated = toKhmer(message);
    const language = reminder ? data.reminderLanguage : data.settings.replyIn;
    const text = language === 'en' ? message : language === 'both' && translated !== message ? `${translated}\n${message}` : translated;
    host.show({ text, snooze, action, notify, sound: !data.quiet && data.sounds && important, quiet: data.quiet || night, reminderVoice: reminder ? Boolean(data.speakReminders) : undefined });
  }

  // Counts for today, started afresh each day.
  function count(key: string, amount = 1) {
    const data = host.data();
    const date = new Date(host.now()).toDateString();
    if (data.today?.date !== date) data.today = { date };
    data.today[key] = (data.today[key] || 0) + amount;
    return data.today[key];
  }

  const list = () => [...host.data().reminders].sort((a, b) => a.at - b.at).map((r) => planner.view(r, host.now()));
  const day = () => ({ todos: host.data().todos.map((t: any) => t.text), countdowns: countdowns.upcoming(host.data().countdowns, host.now()) });

  function startFocus(kind: 'focus' | 'break', minutes: number) {
    focus = { kind, minutes, until: host.now() + minutes * 60000 };
    host.wake();
    announce(kind === 'focus' ? `🍅 Focus time: ${minutes} minutes. I'll stay quiet.` : `☕ Break time: ${minutes} minutes.`, { reminder: false });
  }

  return {
    announce,
    count,
    list,
    day,
    startFocus,
    stopFocus() { focus = null; },
    focusing: () => focus !== null,
    stopwatching: () => stopwatch !== 0,

    saveReminder(asked: any) {
      const data = host.data();
      const { record, error } = planner.make({ ...asked }, host.now());
      if (error) return { error };
      const at = data.reminders.findIndex((r: any) => r.id === record!.id);
      if (at >= 0) data.reminders[at] = record;
      else if (data.reminders.length >= planner.MOST) return { error: 'That is a lot of reminders. Delete one first.' };
      else data.reminders.push(record);
      host.save();
      return { list: list(), saved: planner.view(record!, host.now()).when };
    },
    deleteReminder(id: string) {
      const data = host.data();
      data.reminders = data.reminders.filter((r: any) => r.id !== id);
      host.save();
      return list();
    },

    addTodo(text: string) {
      const data = host.data();
      const clean = String(text || '').trim().slice(0, 120);
      const added = Boolean(clean) && data.todos.length < MOST_TODOS;
      if (added) {
        data.todos.push({ text: clean });
        host.save();
      }
      return added;
    },
    // The text says which one is meant, in case the list changed under the window.
    removeTodo(text: string, done: boolean) {
      const data = host.data();
      const at = data.todos.findIndex((t: any) => t.text === text);
      if (at >= 0) {
        data.todos.splice(at, 1);
        if (done) count('tasks');
        host.save();
      }
      return day();
    },
    addCountdown(title: string, date: string) {
      const data = host.data();
      const record = data.countdowns.length < countdowns.MOST && countdowns.make(title, date, host.now());
      if (record) {
        data.countdowns.push(record);
        host.save();
      }
      return { ...day(), added: Boolean(record) };
    },
    removeCountdown(id: string) {
      const data = host.data();
      data.countdowns = data.countdowns.filter((c: any) => c.id !== id);
      host.save();
      return day();
    },

    timer(minutes: number, text?: string) {
      if (!(minutes > 0 && minutes <= 1440)) return;
      const data = host.data();
      const what = String(text || '').trim().slice(0, 200) || `${minutes} minute timer`;
      data.reminders.push({ id: planner.newId(), at: host.now() + minutes * 60000, text: what });
      host.save();
      announce(`⏱️ OK! I will alert you in ${minutes} min.`, { reminder: false });
    },

    toggleStopwatch() {
      if (stopwatch) {
        const seconds = Math.floor((host.now() - stopwatch) / 1000);
        announce(`⏱️ Stopped at ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.`, { notify: true, reminder: false });
      }
      stopwatch = stopwatch ? 0 : host.now();
    },

    badge(): string[] {
      const data = host.data();
      const now = host.now();
      const parts: string[] = [];
      if (focus) parts.push(`${focus.kind === 'focus' ? '🍅' : '☕'} ${clockLeft(focus.until, now)}`);
      const next = Math.min(...data.reminders.map((r: any) => r.at));
      if (next - now < 3600000) parts.push(`⏰ ${clockLeft(next, now)}`);
      if (stopwatch) parts.push(`⏱ ${clockLeft(now + (now - stopwatch), now)}`);
      if (data.todos.length) parts.push(`📝 ${data.todos.length}`);
      return parts;
    },

    everySecond() {
      const data = host.data();
      const now = host.now();
      if (focus && now >= focus.until) {
        const finished = focus;
        focus = null;
        if (finished.kind === 'focus') {
          count('focus', finished.minutes);
          startFocus('break', 5);
          announce('🎉 Focus done! Take a 5 minute break.', { notify: true });
          host.focusDone();
          host.save();
        } else announce('⏰ Break is over. Ready when you are!', { notify: true });
      }
      const at = new Date(now);
      if (data.hourlyChime && at.getMinutes() === 0 && chimed !== at.getHours() && !data.quiet && !focus) {
        chimed = at.getHours();
        announce(`🕘 It's ${at.getHours() % 12 || 12} o'clock.`, { notify: true });
      }
      const { due, soon, keep } = planner.check(data.reminders, now);
      if (!due.length && !soon.length) return;
      data.reminders = keep;
      host.save();
      host.wake();
      for (const r of soon) announce(`🔔 In ${Math.max(1, Math.round((r.at - now) / 60000))} minutes: ${r.text}`, { notify: true });
      for (const r of due) announce(`⏰ ${r.text}`, { notify: true, snooze: r.text });
    },

    // Breaks, water, meals, bedtime and eye rest. Call every five seconds.
    care(idleSeconds: number) {
      const data = host.data();
      const hour = new Date(host.now()).getHours();
      const events = monitor({
        idleSeconds, hour, battery: null, memory: 0, focus: focus?.kind === 'focus',
        settings: { ...data, autoSleep: true, pcAlerts: false, ...(data.quiet ? { breakMinutes: 0, waterMinutes: 0, mealReminders: false } : {}) },
      }, host.now());
      if (idleSeconds >= 120) eyeMinutes = 0;
      else eyeMinutes += 5 / 60;
      // A little slack, so adding up fractions does not make it a tick late.
      if (data.eyes && !data.quiet && !focus && eyeMinutes >= data.eyeInterval - 0.001) {
        eyeMinutes = 0;
        announce('👀 Rest your eyes: look at something far away for 20 seconds.');
      }
      // Sleeping and waking follow the night schedule, so only what it says is used.
      for (const event of events) if (event.type === 'say') announce(event.text, { notify: event.notify, action: event.action });
    },
  };
}
