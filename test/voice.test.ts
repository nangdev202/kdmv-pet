const test = require('node:test');
const assert = require('node:assert');
const { createVoice, VOICE_DEFAULTS, WAKE_REPLY } = require('../out/voice');

function setup(extra: any = {}, installed = true, heard = '') {
  const data: any = { ...VOICE_DEFAULTS, petName: 'Po', wakeWord: true, ...extra };
  const spoken: any[] = [];
  const voice = createVoice({
    data: () => data, installed: () => installed,
    speak: async (text: string, speed: number) => { spoken.push([text, speed]); return new Uint8Array([1]); },
    transcribe: async (_wav: any, language: string) => language,
    wake: async () => heard,
    wakeClip: async () => new Uint8Array([9]),
  });
  return { voice, spoken };
}

test('Khmer goes to the local voice and English to the system one', async () => {
  const { voice, spoken } = setup();
  const { parts } = await voice.speak('សួស្តី Chrome');
  assert.deepStrictEqual(parts.map((p: any) => (p.audio ? 'local model' : p.local)), ['local model', 'Chrome']);
  assert.strictEqual(spoken.length, 1);
  assert.strictEqual((await voice.speak('Hello')).local, 'Hello');
});

test('it stays silent when spoken replies are off, unless trying the voice', async () => {
  const { voice } = setup({ speakReplies: false });
  assert.deepStrictEqual(await voice.speak('Hello'), {});
  assert.strictEqual((await voice.speak('Hello', true)).local, 'Hello');
});

test('the greeting on waking is the recorded one', async () => {
  const { voice, spoken } = setup();
  assert.deepStrictEqual([...(await voice.speak(WAKE_REPLY, true, true)).audio], [9]);
  assert.strictEqual(spoken.length, 0);
});

test('only the name wakes it, and only when switched on', async () => {
  assert.deepStrictEqual(await setup({}, true, 'Hey Po what time').voice.wakeCheck(new Uint8Array()), { rest: 'what time' });
  assert.strictEqual(await setup({}, true, 'good morning').voice.wakeCheck(new Uint8Array()), null);
  assert.strictEqual(await setup({ wakeWord: false }, true, 'Hey Po').voice.wakeCheck(new Uint8Array()), null);
});

test('without the speech setup it says so', async () => {
  assert.deepStrictEqual(await setup({}, false).voice.transcribe(new Uint8Array()), { missing: true });
});
