// Looks at which apps are using the Mac most. It only reads; nothing is closed or deleted.

const { execFile } = require('node:child_process');

const BUSY_CPU = 100; // one whole processor core

// Adds up "rss-in-KB %cpu /path/to/program" lines by app, so helpers count with their app.
function byApp(text) {
  const apps = new Map();
  for (const line of String(text).split('\n')) {
    const found = line.match(/^\s*(\d+)\s+([\d.]+)\s+(.+)$/);
    if (!found) continue;
    const [, kb, cpu, command] = found;
    const name = command.match(/([^/]+)\.app\//)?.[1] || command.split('/').pop();
    const app = apps.get(name) || { name, mb: 0, cpu: 0 };
    app.mb += Number(kb) / 1024;
    app.cpu += Number(cpu);
    apps.set(name, app);
  }
  return [...apps.values()];
}

const top = (apps, key, count = 3) => [...apps].sort((a, b) => b[key] - a[key]).slice(0, count);

function describe(apps) {
  const memory = top(apps, 'mb').map((a) => `${a.name} ${(a.mb / 1024).toFixed(1)} GB`).join(', ');
  const cpu = top(apps, 'cpu').map((a) => `${a.name} ${Math.round(a.cpu)}%`).join(', ');
  return `Most memory: ${memory}.\nMost CPU: ${cpu}.`;
}

// Apps that were busy both last time and now, so a short burst is not reported.
function stillBusy(before, now) {
  return now.filter((app) => app.cpu >= BUSY_CPU && before.some((b) => b.name === app.name && b.cpu >= BUSY_CPU));
}

function processes() {
  return new Promise((resolve) => {
    execFile('ps', ['-axo', 'rss=,%cpu=,comm='], { maxBuffer: 4 * 1024 * 1024 }, (_error, output) => resolve(byApp(output)));
  });
}

module.exports = { byApp, top, describe, stillBusy, processes };
