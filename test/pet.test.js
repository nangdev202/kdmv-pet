const test = require('node:test');
const assert = require('node:assert');
const brain = require('../src/brain');
const tools = require('../src/tools');
const { parseEmotion } = require('../src/ai');
const kiri = require('../src/kiri');

test('needs drop while awake and energy returns while asleep', () => {
  const stats = { fullness: 50, energy: 50, happiness: 50 };
  assert.ok(brain.tick(stats, 10, false).fullness < 50);
  const times = { drainSeconds: 180, fillSeconds: 5 };
  let energy = 100;
  for (let i = 0; i < 180; i++) energy = brain.power(energy, 1, { ...times, asleep: false });
  assert.strictEqual(energy, 0);
  for (let i = 0; i < 5; i++) energy = brain.power(energy, 1, { ...times, asleep: true });
  assert.strictEqual(energy, 100);
  assert.strictEqual(brain.tick(stats, 100000, false).fullness, 0);
});

test('playing tires the pet until it will not play', () => {
  let stats = { fullness: 90, energy: 40, happiness: 50 };
  assert.strictEqual(brain.tooTired(stats, 'play'), false);
  stats = brain.act(brain.act(stats, 'play'), 'play');
  assert.deepStrictEqual(stats, { fullness: 78, energy: 10, happiness: 90 });
  assert.strictEqual(brain.tooTired(stats, 'play'), true);
  assert.strictEqual(brain.tooTired(stats, 'feed'), false);
});

test('mood follows the most urgent need', () => {
  assert.strictEqual(brain.mood({ fullness: 10, energy: 10, happiness: 10 }), 'sleepy');
  assert.strictEqual(brain.mood({ fullness: 10, energy: 80, happiness: 10 }), 'hungry');
  assert.strictEqual(brain.mood(brain.act({ fullness: 90, energy: 90, happiness: 90 }, 'pet')), 'happy');
});

test('emotion tag is split off, and a half tag is held back', () => {
  assert.deepStrictEqual(parseEmotion('[happy] Hi!'), { emotion: 'happy', text: 'Hi!' });
  assert.deepStrictEqual(parseEmotion('[hap'), { emotion: null, text: '' });
  assert.deepStrictEqual(parseEmotion('[weird] ok'), { emotion: 'idle', text: 'ok' });
  assert.deepStrictEqual(parseEmotion('plain'), { emotion: null, text: 'plain' });
  assert.deepStrictEqual(parseEmotion('Saved it! [happy]'), { emotion: 'happy', text: 'Saved it!' });
  assert.deepStrictEqual(parseEmotion('see item [2]'), { emotion: null, text: 'see item [2]' });
});

test('tools refuse anything outside their lists', async () => {
  const opened = [];
  const env = {
    openUrl: (url) => opened.push(url),
    launch: (target) => opened.push(target),
    reminders: { add: (...args) => opened.push(args), list: () => [] },
  };
  for (const url of ['file:///C:/Windows', 'javascript:alert(1)', 'ms-settings:', 'nonsense']) {
    assert.match(await tools.run('open_website', { url }, env), /^Error/);
  }
  assert.match(await tools.run('open_app', { name: 'cmd' }, env), /^Error/);
  assert.match(await tools.run('set_reminder', { minutes: -1, text: 'x' }, env), /^Error/);
  assert.strictEqual(opened.length, 0);

  await tools.run('set_reminder', { minutes: '5', text: 'tea' }, env);
  assert.deepStrictEqual(opened, [[5, 'tea']]);
});

test('speech text loses emoji and links but keeps Khmer', () => {
  assert.strictEqual(kiri.speakable('**Hi** 🌱 see https://a.com now'), 'Hi see now');
  const khmer = '\u179F\u17BD\u179F\u17D2\u178F\u17B8';
  assert.strictEqual(kiri.speakable(`${khmer} 💧`), khmer);
  assert.ok(kiri.hasKhmer(khmer));
});

test('KiriTTS requests carry the key and errors are readable', async (t) => {
  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/speech')) return new Response(new Uint8Array([1, 2]));
    if (url.endsWith('/transcriptions')) return Response.json({ text: ' hello ' });
    return Response.json({ detail: 'Invalid credentials' }, { status: 401 });
  });
  assert.deepStrictEqual([...await kiri.speak('k', 'hi', 'Maly')], [1, 2]);
  assert.strictEqual(await kiri.transcribe('k', new Uint8Array(4), 'km-KH'), 'hello');
  assert.strictEqual(calls[1].options.body.get('language'), 'km-KH');
  assert.strictEqual(calls[0].options.headers.Authorization, 'Bearer k');
  await assert.rejects(kiri.voices('k'), /401: Invalid credentials/);
  assert.deepStrictEqual(kiri.voiceNames({ data: [{ name: 'Maly' }] }), ['Maly']);
});

test('Mochi naps when you leave, wakes when you return, and warns once', () => {
  const monitor = require('../src/alerts').createMonitor();
  const base = {
    idleSeconds: 0, hour: 12, memory: 0.5, focus: false, battery: { level: 50, charging: false },
    settings: { autoSleep: true, breakMinutes: 50, waterMinutes: 0, pcAlerts: true },
  };
  const run = (changes, now) => monitor({ ...base, ...changes }, now);
  assert.deepStrictEqual(run({}, 0), []);
  assert.deepStrictEqual(run({ idleSeconds: 400 }, 5000), [{ type: 'sleep' }]);
  assert.deepStrictEqual(run({ idleSeconds: 1 }, 10000), [{ type: 'wake' }]);
  const low = { battery: { level: 18, charging: false } };
  assert.match(run(low, 15000)[0].text, /18%/);
  assert.deepStrictEqual(run(low, 20000), []);
  let said = [];
  for (let i = 1; i <= 51; i++) said = said.concat(run(low, 20000 + i * 60000));
  assert.strictEqual(said.filter((e) => /stretch/.test(e.text)).length, 1);
});

test('an online model is streamed, runs a tool once, and gets its result back', async (t) => {
  const { chat, chatModels } = require('../src/ai');
  const sse = (...deltas) => new Response(deltas.map((delta) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`).join('') + 'data: [DONE]\n\n');
  const bodies = [];
  t.mock.method(global, 'fetch', async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    if (bodies.length > 1) return sse({ content: '[happy] Done' });
    return sse(
      { tool_calls: [{ index: 0, id: 'a', function: { name: 'set_reminder', arguments: '{"minutes":3,' } }] },
      { tool_calls: [{ index: 0, function: { arguments: '"text":"tea"}' } }] },
    );
  });
  const added = [];
  const reply = await chat({
    provider: 'openai', model: 'm', key: 'k', petName: 'Mochi', stats: { fullness: 1, energy: 1, happiness: 1 },
    history: [], env: { reminders: { add: (...a) => added.push(a) } }, onText: () => {},
  });
  assert.deepStrictEqual(added, [[3, 'tea']]);
  assert.deepStrictEqual(reply, { emotion: 'happy', text: 'Done' });
  assert.strictEqual(bodies[1].messages.at(-1).tool_call_id, 'a');
  assert.deepStrictEqual(chatModels('gemini', ['models/gemini-3-pro', 'models/gemini-3-flash', 'models/text-embedding-004']),
    ['gemini-3-flash', 'gemini-3-pro']);
});
