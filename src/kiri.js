// KiriTTS client: text to speech and speech to text. Runs in the main process
// so the API key never reaches the window. Docs: https://www.kiritts.com/docs/api

const BASE = 'https://api.kiritts.com/v1';
const MAX_CHARS = 4096;

// Emoji and markdown symbols are read aloud badly, so drop them.
function speakable(text) {
  return String(text)
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '')
    .replace(/[*_#`>]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, MAX_CHARS);
}

const hasKhmer = (text) => /[\u1780-\u17FF]/.test(text);

async function request(path, key, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${key}`, ...options.headers },
    signal: AbortSignal.timeout(60000),
  });
  if (res.ok) return res;
  let detail = '';
  try {
    const body = await res.json();
    detail = body.detail || body.error?.message || '';
  } catch {
    // No JSON body.
  }
  throw new Error(`KiriTTS ${res.status}${detail ? `: ${detail}` : ''}`);
}

async function speak(key, text, voice) {
  const res = await request('/audio/speech', key, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'kiritts', input: speakable(text), voice, response_format: 'mp3' }),
  });
  return new Uint8Array(await res.arrayBuffer());
}

// wav is a Uint8Array. language is a BCP-47 hint, or '' to auto-detect.
async function transcribe(key, wav, language) {
  const form = new FormData();
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', 'kiristt');
  if (language) form.append('language', language);
  const res = await request('/audio/transcriptions', key, { method: 'POST', body: form });
  const data = await res.json();
  return String(data.text || '').trim();
}

// The docs do not show the shape of this list, so accept the common ones.
function voiceNames(data) {
  const list = Array.isArray(data) ? data : data?.data || data?.voices || [];
  return list.map((v) => (typeof v === 'string' ? v : v.name || v.id)).filter(Boolean);
}

async function voices(key) {
  return voiceNames(await (await request('/voices', key)).json());
}

module.exports = { speak, transcribe, voices, voiceNames, speakable, hasKhmer };
