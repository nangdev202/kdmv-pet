// Live CPU and memory figures for the chat panel.

import { execFile } from 'node:child_process';
import os = require('node:os');

const GB = 1024 ** 3;

// Whole-computer CPU use between two readings of os.cpus(), 0-100.
function cpuBetween(before, after) {
  let all = 0;
  let idle = 0;
  after.forEach(({ times }, i) => {
    for (const key of Object.keys(times)) all += times[key] - before[i].times[key];
    idle += times.idle - before[i].times.idle;
  });
  return all > 0 ? Math.round(100 * (1 - idle / all)) : 0;
}

// macOS keeps little memory "free", so count what Activity Monitor calls used:
// app memory, wired and compressed.
function usedFromVmStat(text) {
  const page = Number(text.match(/page size of (\d+)/)?.[1]);
  const pages = (name) => Number(text.match(new RegExp(`${name}:\\s+(\\d+)`))?.[1]);
  const used = pages('Anonymous pages') - pages('Pages purgeable') + pages('Pages wired down') + pages('Pages occupied by compressor');
  return used * page || null;
}

function usedMemory(): Promise<number> {
  const fallback = os.totalmem() - os.freemem();
  if (process.platform !== 'darwin') return Promise.resolve(fallback);
  return new Promise((resolve) => {
    execFile('vm_stat', (error, output) => resolve((!error && usedFromVmStat(output)) || fallback));
  });
}

// metrics is Electron's app.getAppMetrics(); modelBytes is what Ollama has loaded.
function describe({ cpu, used, total, metrics, modelBytes }) {
  const petCpu = metrics.reduce((sum, p) => sum + p.cpu.percentCPUUsage, 0);
  const petMb = metrics.reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024;
  const model = modelBytes ? `AI model ${(modelBytes / GB).toFixed(1)} GB` : 'AI model not loaded';
  return `CPU ${cpu}% · RAM ${(used / GB).toFixed(1)}/${Math.round(total / GB)} GB\n` +
    `Pet ${Math.round(petCpu)}% CPU · ${Math.round(petMb)} MB · ${model}`;
}

export { cpuBetween, usedFromVmStat, usedMemory, describe };
