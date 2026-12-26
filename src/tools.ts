// What the assistant is allowed to do on the PC. The model can only pick from
// this list: there is deliberately no "run any command" tool.

import os = require('node:os');
import fs = require('node:fs');
import path = require('node:path');
const { SKILLS, FEELINGS } = require('./renderer/skills');
const { SONGS } = require('./renderer/songs');
import { usedMemory } from './usage';

// name -> [program, ...args] or a Windows URI
const macApp = (name) => ['open', '-a', name];
const APPS = process.platform === 'darwin' ? {
  notepad: macApp('TextEdit'),
  calculator: macApp('Calculator'),
  explorer: macApp('Finder'),
  paint: macApp('Preview'),
  'task manager': macApp('Activity Monitor'),
  settings: macApp('System Settings'),
} : {
  notepad: ['notepad.exe'],
  calculator: ['calc.exe'],
  explorer: ['explorer.exe'],
  paint: ['mspaint.exe'],
  'task manager': ['taskmgr.exe'],
  settings: 'ms-settings:',
};

// Discover installed application bundles only; no shell command strings or arbitrary paths.
function installedApps() {
  const apps: Record<string,string[]>={};
  if(process.platform!=='darwin')return apps;
  for(const root of ['/Applications','/System/Applications','/System/Applications/Utilities',path.join(os.homedir(),'Applications')]) {
    try {for(const entry of fs.readdirSync(root,{withFileTypes:true})) {
      if(!entry.isDirectory()||!entry.name.endsWith('.app'))continue;
      const name=entry.name.slice(0,-4).toLowerCase();
      apps[name]=['/usr/bin/open','-a',path.join(root,entry.name)];
    }}catch{}
  }
  return apps;
}
function recognizedApp(name:string) {
  const clean=String(name||'').trim().toLowerCase();
  const aliases={chrome:'google chrome',vscode:'visual studio code',code:'visual studio code',youtube:'google chrome'};
  return APPS[clean] || installedApps()[aliases[clean]||clean];
}
const definitions = [
  {
    name: 'set_reminder',
    description: 'Remind the user about something after a number of minutes. Use for timers too.',
    parameters: {
      type: 'object',
      properties: {
        minutes: { type: 'number', description: 'Minutes from now' },
        text: { type: 'string', description: 'What to remind them about' },
      },
      required: ['minutes', 'text'],
    },
  },
  {
    name: 'set_alarm',
    description: 'Set an alarm for a clock time today or tomorrow, optionally repeating every day.',
    parameters: {
      type: 'object',
      properties: {
        time: { type: 'string', description: '24 hour HH:MM' },
        text: { type: 'string' },
        daily: { type: 'boolean' },
        repeat: { type: 'string', enum: ['once', 'daily', 'weekdays', 'weekly', 'monthly'] },
      },
      required: ['time', 'text'],
    },
  },
  {
    name: 'list_reminders',
    description: 'List the reminders that are still waiting.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'add_task',
    description: 'Add something to the to-do list.',
    parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  },
  {
    name: 'list_tasks',
    description: 'Show the to-do list.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'complete_task',
    description: 'Mark a to-do item as done, found by part of its text.',
    parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  },
  {
    name: 'rename_pet',
    description: 'Change your own name, only when the user asks to rename you.',
    parameters: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  },
  {
    name: 'remember',
    description: 'Save a lasting fact about the user, only when they ask you to remember it or tell you their name or preference.',
    parameters: { type: 'object', properties: { fact: { type: 'string' } }, required: ['fact'] },
  },
  {
    name: 'forget',
    description: 'Delete a saved fact, found by part of its text.',
    parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  },
  {
    name: 'open_favorite',
    description: 'Open one of the files, folders or apps the user saved as a favourite, found by name.',
    parameters: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  },
  {
    name: 'open_app',
    description: 'Open an installed Mac application or a known utility, only on explicit user request.',
    parameters: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Exact application name, for example Google Chrome, Finder or Visual Studio Code.' } },
      required: ['name'],
    },
  },
  {
    name: 'open_website',
    description: 'Open a web page in the default browser. For a web search, use https://www.google.com/search?q=...',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string' } },
      required: ['url'],
    },
  },
  {
    name: 'pc_status',
    description: 'Get the battery level and whether it is charging, CPU and memory use right now, and the time.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'do_skill',
    description: 'Perform one of your own pet skills when the user asks, such as fly, run, swim, roll or dance, or show a feeling such as laughing, crying, singing a song (sing), angry or hug.',
    parameters: { type: 'object', properties: { skill: { type: 'string', enum: [...new Set([...Object.keys(SKILLS), ...Object.keys(FEELINGS)])] }, song: { type: 'string', enum: ['christmas', 'folder', 'stop', ...Object.keys(SONGS)], description: 'Which song, when the skill is sing. christmas means all the Christmas songs. Songs whose names start with km are sung in Khmer. folder plays the music files of the user; stop stops the music.' } }, required: ['skill'] },
  },
  {
    name: 'scan_mac',
    description: 'Find which apps use the most memory and CPU on this computer.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'free_memory',
    description: 'Free memory or clean up: unloads the AI model of the pet. It does not close other apps or delete files.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'system_info',
    description: 'Get memory use, CPU model and uptime of this PC.',
    parameters: { type: 'object', properties: {} },
  },
].map((fn) => ({ type: 'function', function: fn }));

function safeUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

async function systemInfo() {
  const used = await usedMemory();
  const gb = (bytes) => (bytes / 1024 ** 3).toFixed(1);
  return `CPU: ${os.cpus()[0].model.trim()} (${os.cpus().length} threads). ` +
    `Memory: ${gb(used)} of ${gb(os.totalmem())} GB in use. ` +
    `PC has been on for ${(os.uptime() / 3600).toFixed(1)} hours.`;
}

// env supplies the side effects: openUrl, launch, reminders.
async function run(name, args, env) {
  if (name === 'set_reminder') {
    const minutes = Number(args.minutes);
    const text = String(args.text || '').trim();
    if (!(minutes > 0 && minutes <= 60 * 24 * 30) || !text) return 'Error: need minutes above 0 and a text.';
    env.reminders.add(minutes, text);
    return `Reminder set for ${minutes} minute(s) from now: ${text}`;
  }
  if (name === 'set_alarm') {
    const text = String(args.text || '').trim();
    const daily = args.daily === true || args.daily === 'true';
    const repeat = args.repeat ? String(args.repeat) : daily ? 'daily' : 'once';
    if (!text || !env.reminders.alarm(args.time, text, repeat === 'daily' ? true : repeat !== 'once' && repeat)) return 'Error: need a time as HH:MM and a text.';
    return `Alarm set for ${args.time}${{ daily: ' every day', weekdays: ' on weekdays', weekly: ' every week', monthly: ' every month' }[repeat] || ''}: ${text}`;
  }
  if (name === 'list_reminders') {
    const list = env.reminders.list();
    if (!list.length) return 'No reminders waiting.';
    return list.map((r) => `${r.text} (in ${Math.max(1, Math.round((r.at - Date.now()) / 60000))} min)`).join('; ');
  }
  if (name === 'add_task') {
    return env.todos.add(args.text) ? `Added to the list: ${args.text}` : 'Error: the task is empty or the list is full.';
  }
  if (name === 'list_tasks') {
    return env.todos.list().map((todo) => todo.text).join('; ') || 'The list is empty.';
  }
  if (name === 'complete_task') {
    const done = env.todos.finish(args.text);
    return done ? `Done: ${done.text}` : 'Error: no task matches that.';
  }
  if (name === 'rename_pet') {
    const clean = env.rename(args.name);
    return clean ? `Your name is now ${clean}.` : 'Error: that name has no letters in it.';
  }
  if (name === 'remember') {
    return env.memory.add(args.fact) ? `Saved: ${args.fact}` : 'Error: nothing to save, or memory is full.';
  }
  if (name === 'forget') {
    const gone = env.memory.remove(args.text);
    return gone ? `Forgot: ${gone}` : 'Error: I have no saved fact like that.';
  }
  if (name === 'pc_status') return env.status();
  if (name === 'scan_mac') return env.scan();
  if (name === 'do_skill') return env.perform(String(args.skill), args.song && String(args.song));
  if (name === 'free_memory') {
    // Unloading now would only reload the model for the reply, so do it just after.
    setTimeout(() => env.freeMemory(), 15000);
    return 'The AI model will be unloaded in a few seconds. Other apps and files are not touched.';
  }
  if (name === 'open_favorite') {
    return env.openFavorite(args.name);
  }
  if (name === 'open_app') {
    const app = recognizedApp(String(args.name || ''));
    if (!app) return `Error: I can only open ${Object.keys(APPS).join(', ')}.`;
    await env.launch(app);
    return `Opened ${args.name}.`;
  }
  if (name === 'open_website') {
    const url = safeUrl(args.url);
    if (!url) return 'Error: only http and https addresses can be opened.';
    await env.openUrl(url);
    return `Opened ${url}`;
  }
  if (name === 'system_info') return systemInfo();
  return `Error: unknown tool ${name}.`;
}

export { definitions, run, safeUrl, APPS, installedApps, recognizedApp };
