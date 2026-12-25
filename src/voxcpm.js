// Starts the local VoxCPM2 speech server when first needed and talks to it.

const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PYTHON = path.join(ROOT, '.venv-voice', ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
const SERVER = path.join(ROOT, 'voice', 'voxcpm_server.py');
const token = crypto.randomBytes(24).toString('hex');

let child = null;
let ready = null; // promise of the server's port

const installed = () => fs.existsSync(PYTHON) && fs.existsSync(SERVER);

function start() {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    child = spawn(PYTHON, ['-u', SERVER], {
      env: { ...process.env, MOCHI_VOICE_TOKEN: token, PYTHONUTF8: '1' },
      windowsHide: true,
    });
    let output = '';
    let errors = '';
    child.stdout.on('data', (data) => {
      output = (output + data).slice(-2000);
      const match = output.match(/READY (\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.stderr.on('data', (data) => { errors = (errors + data).slice(-2000); });
    const failed = (reason) => {
      child = null;
      ready = null;
      reject(new Error(`VoxCPM2 stopped: ${reason}`));
    };
    child.once('error', (error) => failed(error.message));
    child.once('exit', (code) => failed(errors.trim().split('\n').pop() || `code ${code}`));
  });
  return ready;
}

// Returns WAV bytes.
async function speak(text) {
  const port = await start();
  const res = await fetch(`http://127.0.0.1:${port}/speak`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Token': token },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(300000),
  });
  if (!res.ok) throw new Error(`VoxCPM2 ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

function stop() {
  child?.kill();
}

module.exports = { installed, start, speak, stop };
