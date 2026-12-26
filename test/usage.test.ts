const test = require('node:test');
const assert = require('node:assert');
const usage = require('../out/usage');

test('CPU use is the busy share between two readings', () => {
  const at = (user, idle) => [{ times: { user, nice: 0, sys: 0, idle, irq: 0 } }];
  assert.strictEqual(usage.cpuBetween(at(0, 0), at(25, 75)), 25);
  assert.strictEqual(usage.cpuBetween(at(5, 5), at(5, 5)), 0);
});

test('Mac memory counts app, wired and compressed pages', () => {
  const text = 'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages wired down: 10.\nPages purgeable: 5.\nAnonymous pages: 100.\nPages occupied by compressor: 20.\n';
  assert.strictEqual(usage.usedFromVmStat(text), 125 * 16384);
  assert.strictEqual(usage.usedFromVmStat('nonsense'), null);
});

test('the usage line adds up every process of the pet', () => {
  const part = (cpu, kb) => ({ cpu: { percentCPUUsage: cpu }, memory: { workingSetSize: kb } });
  const line = usage.describe({ cpu: 30, used: 9 * 1024 ** 3, total: 18 * 1024 ** 3, metrics: [part(2, 1024 * 100), part(1, 1024 * 50)], modelBytes: 0 });
  assert.strictEqual(line, 'CPU 30% · RAM 9.0/18 GB\nPet 3% CPU · 150 MB · AI model not loaded');
});
