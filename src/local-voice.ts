// Starts the local speech server (speech_server.py) when first needed and talks to it.

import { spawn } from 'node:child_process';
import crypto = require('node:crypto');
import fs = require('node:fs');
import path = require('node:path');

const SERVER = path.join(__dirname, 'speech_server.py');
const token = crypto.randomBytes(24).toString('hex');

let python = '';
let child = null;
let ready = null; // promise of the server's port

// folder holds the Python environment made for speech.
function init(folder) {
  python = path.join(folder, 'venv', 'bin', 'python');
}

const installed = () => Boolean(python) && fs.existsSync(python);

function start() {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    child = spawn(python, ['-u', SERVER], { env: { ...process.env, PET_SPEECH_TOKEN: token, PYTHONUTF8: '1' } });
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
      reject(new Error(`Local speech stopped: ${reason}`));
    };
    child.once('error', (error) => failed(error.message));
    child.once('exit', (code) => failed(errors.trim().split('\n').pop() || `code ${code}`));
  });
  return ready;
}

async function post(route, type, body, timeout = 120000) {
  const port = await start();
  const res = await fetch(`http://127.0.0.1:${port}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': type, 'X-Token': token },
    body,
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`Local speech ${res.status}`);
  return res;
}

// wav is 16 kHz mono. language is like 'km-KH', or '' to auto-detect.
async function transcribe(wav, language) {
  const res = await post(`/transcribe?language=${language.slice(0, 2)}`, 'audio/wav', wav);
  return (await res.json()).text;
}

// Fast bounded decode for the short wake word; all audio remains on this computer.
async function wake(wav) {
  const res = await post('/wake?language=en', 'audio/wav', wav, 8000);
  return (await res.json()).text;
}

// Loads the listening model ahead of the first recording.
async function warm(language) {
  await post(`/warm?language=${language.slice(0, 2)}`, 'application/json', '{}');
}

// Returns WAV bytes of Khmer speech.
async function speak(text, speed = 1) {
  const res = await post('/speak', 'application/json', JSON.stringify({ text, speed }));
  return new Uint8Array(await res.arrayBuffer());
}

function stop() {
  child?.kill();
}

export { init, installed, warm, transcribe, wake, speak, stop };
