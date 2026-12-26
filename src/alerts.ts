// Decides when Mochi should sleep, wake or speak up. Pure logic, no Electron:
// it is given what the PC is doing and returns a list of events.

const AWAY_SECONDS = 300; // nobody at the PC for this long: nap
const NIGHT_AWAY_SECONDS = 60;
const BACK_SECONDS = 10;
const MEMORY_HIGH = 0.92;
const MEMORY_AGAIN_MS = 30 * 60000;

const isNight = (hour) => hour >= 23 || hour < 5;
const scheduledNight = (hour:number,start:number,end:number) => start===end ? false : start<end ? hour>=start&&hour<end : hour>=start||hour<end;
const dayRestSeconds = (random=Math.random()) => 5 + Math.max(0,Math.min(1,random))*10;
const dayPart = (hour: number) => isNight(hour) ? 'tonight' : hour < 12 ? 'this morning' : hour < 18 ? 'this afternoon' : 'this evening';
const waterQuestion = (hour: number, variant=0) => [`💧 Have you had some water ${dayPart(hour)}?`,`💧 Have you had a glass of water ${dayPart(hour)}?`,`💧 Have you had some water ${dayPart(hour)}?`][variant%3];

function createMonitor() {
  let last = null;
  let away = false;
  let active = 0; // minutes at the PC since the last long pause
  let sinceWater = 0;
  let waterCount = 0;
  let warnedLevel = null; // lowest battery warning already given
  let saidFull = false;
  let charging = null;
  let memorySince = null;
  let memoryWarned = -Infinity;
  let bedtimeAt = -Infinity;
  const mealSaid = {}; // meal -> the day it was mentioned

  // input: { idleSeconds, hour, battery: {level 0-100, charging} | null,
  //          memory 0-1, focus, settings: {autoSleep, breakMinutes, waterMinutes, pcAlerts} }, 0 minutes = off
  return function update(input, now = Date.now()) {
    const events = [];
    const { idleSeconds, hour, battery, memory, focus, settings } = input;
    // Optional caller-owned daily progress survives app restarts.
    const progress=input.careProgress;
    if(progress){active=Number(progress.active)||0;sinceWater=Number(progress.sinceWater)||0;waterCount=Number(progress.waterCount)||0;Object.assign(mealSaid,progress.mealSaid||{});}
    // A long gap means the PC was suspended, which is not time spent working.
    const minutes = last === null || now-last>60000 ? 0 : Math.max(0,(now-last)/60000);
    last = now;
    const say = (text, notify = false) => events.push({ type: 'say', text, notify });

    // Sleep and wake.
    const limit = isNight(hour) ? NIGHT_AWAY_SECONDS : AWAY_SECONDS;
    if (settings.autoSleep && !away && !focus && idleSeconds >= limit) {
      away = true;
      events.push({ type: 'sleep' });
    } else if (away && idleSeconds < BACK_SECONDS) {
      away = false;
      events.push({ type: 'wake' });
    }

    // Breaks and water, counted only while someone is working.
    if (idleSeconds >= AWAY_SECONDS) active = 0;
    else if (idleSeconds < 120) {
      active += minutes;
      sinceWater += minutes;
    }
    if (!focus) {
      if (settings.breakMinutes && active >= settings.breakMinutes-0.001) {
        active = 0;
        say(settings.breakMinutes===120?'🚶 You have used the computer for two hours. Please stand up and walk outside to enjoy the scenery for five minutes before returning to work.':'🧘 You have been busy for a while. Stand up and stretch with me! Have you stretched yet?', true);
      }
      if (settings.waterMinutes && sinceWater >= settings.waterMinutes) {
        sinceWater = 0;
        events.push({ type: 'say', text: waterQuestion(hour,waterCount++), notify: false, action: 'water' });
      }
    }

    // Late at night, ask again every half hour for as long as someone is still up.
    if (!isNight(hour)) bedtimeAt = -Infinity;
    else if (settings.autoSleep && idleSeconds < 60 && now - bedtimeAt >= 30 * 60000) {
      bedtimeAt = now;
      say("🌙 It's late. Time to sleep, okay? I'll see you after you rest.", true);
    }

    const meal = { 8: 'breakfast', 12: 'lunch', 19: 'dinner' }[hour];
    const today = new Date(now).toDateString();
    if (settings.mealReminders && meal && !focus && idleSeconds < 120 && mealSaid[meal] !== today) {
      mealSaid[meal] = today;
      say(`🍚 It's ${meal} time. Have you eaten yet?`, true);
    }

    if(progress)Object.assign(progress,{active,sinceWater,waterCount,mealSaid:{...mealSaid}});
    if (!settings.pcAlerts) return events;

    if (battery) {
      const { level } = battery;
      if (charging !== null && charging !== battery.charging) {
        say(battery.charging ? `🔌 Charging now, at ${level}%.` : `🔋 Unplugged, at ${level}%.`);
      }
      charging = battery.charging;
      if (battery.charging) {
        warnedLevel = null;
        if (level >= 100 && !saidFull) {
          saidFull = true;
          say('🔋 Battery is full. You can unplug.', true);
        }
      } else {
        saidFull = false;
        const step = level <= 10 ? 10 : level <= 20 ? 20 : null;
        if (step && (warnedLevel === null || step < warnedLevel)) {
          warnedLevel = step;
          say(`🪫 Battery at ${level}%. Please plug me in!`, true);
        }
      }
    }

    // Memory has to stay high for a minute, so short spikes are ignored.
    if (memory < MEMORY_HIGH) memorySince = null;
    else {
      memorySince ??= now;
      if (now - memorySince >= 60000 && now - memoryWarned >= MEMORY_AGAIN_MS) {
        memoryWarned = now;
        say(`🐘 Memory is ${Math.round(memory * 100)}% full. Closing some apps would help.`);
      }
    }

    return events;
  };
}

// Short seated daytime naps after real inactivity, controlled by the caller.
function createDayNapCycle(random=Math.random) {
  let until=0,next=0;
  return {
    check(now:number,idle:number,allowed:boolean):'start'|'end'|null {
      if(until){if(!allowed||idle<10||now>=until){until=0;next=now+180000;return 'end';}return null;}
      if(allowed&&idle>=300&&now>=next){until=now+dayRestSeconds(random())*1000;return 'start';}
      return null;
    },
    cancel(now:number){until=0;next=now+180000;},
  };
}
function sleepPoseForHour(hour:number,start=22,end=6):'normal'|'seated'{
 return scheduledNight(hour,start,end)?'normal':'seated';
}
export { createDayNapCycle,sleepPoseForHour,createMonitor, isNight, dayPart, waterQuestion, scheduledNight, dayRestSeconds };
