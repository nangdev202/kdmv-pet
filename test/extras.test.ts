const test = require('node:test');
const assert = require('node:assert');
const extras = require('../out/extras');
const tools = require('../out/tools');

test('tasks can be added and finished, from chat tools too', async () => {
  const todos = [];
  const env = { todos: { add: (t) => extras.addTodo(todos, t), finish: (t) => extras.finishTodo(todos, t), list: () => todos } };
  assert.match(await tools.run('add_task', { text: 'Buy rice' }, env), /Added/);
  assert.match(await tools.run('list_tasks', {}, env), /Buy rice/);
  assert.match(await tools.run('complete_task', { text: '' }, env), /^Error/);
  assert.match(await tools.run('complete_task', { text: 'rice' }, env), /Done: Buy rice/);
  assert.strictEqual(todos.length, 0);
});

test('holiday outfit only fills an empty slot in late December', () => {
  assert.strictEqual(extras.outfit('none', new Date(2026, 11, 25), true), 'santa');
  assert.strictEqual(extras.outfit('bow', new Date(2026, 11, 25), true), 'bow');
  assert.strictEqual(extras.outfit('none', new Date(2026, 11, 25), false), 'none');
  assert.strictEqual(extras.outfit('none', new Date(2027, 0, 2), true), 'none');
});

test('facts are remembered once and can be forgotten', async () => {
  const facts = [];
  const env = { memory: { add: (f) => extras.remember(facts, f), remove: (t) => extras.forget(facts, t) } };
  await tools.run('remember', { fact: 'Likes   iced coffee' }, env);
  await tools.run('remember', { fact: 'Likes iced coffee' }, env);
  assert.deepStrictEqual(facts, ['Likes iced coffee']);
  assert.match(await tools.run('forget', { text: '' }, env), /^Error/);
  assert.match(await tools.run('forget', { text: 'coffee' }, env), /Forgot/);
  assert.strictEqual(facts.length, 0);
});

test('weather follows the season unless one is chosen', () => {
  const month = (m) => extras.weatherFor('season', new Date(2026, m - 1, 10));
  assert.deepStrictEqual([1, 4, 8, 11, 12].map(month), ['snow', 'petals', 'rain', 'leaves', 'snow']);
  assert.strictEqual(extras.weatherFor('off', new Date()), 'off');
  assert.strictEqual(extras.weatherFor('season', new Date(2026, 11, 31)), 'fireworks');
  assert.strictEqual(extras.weatherFor('season', new Date(2027, 3, 14)), 'fireworks');
});

test('the daily brief lists what is coming up', () => {
  const now = new Date(2026, 0, 10, 8, 0).getTime();
  const text = extras.brief({
    hour: 8, petName: 'Mochi', now,
    todos: ['a', 'b', 'c', 'd'].map((t) => ({ text: t })),
    reminders: [{ at: now + 3600000, text: 'call' }, { at: now + 48 * 3600000, text: 'later' }],
  });
  assert.match(text, /Good morning/);
  assert.match(text, /a, b, c and 1 more/);
  assert.match(text, /call/);
  assert.doesNotMatch(text, /later/);
  assert.strictEqual(extras.elapsed(3725000), '1:02:05');
  assert.strictEqual(extras.findFavorite([{ name: 'Report 2026' }], 'report').name, 'Report 2026');
  assert.strictEqual(extras.findFavorite([{ name: 'x' }], ''), null);
});

test('levels rise and copied text is marked as material', () => {
  assert.deepStrictEqual([0, 19, 20, 80].map(extras.levelFor), [1, 1, 2, 3]);
  assert.match(extras.clipPrompt('khmer', 'hi'), /[\u1780-\u17FF]/);
  assert.match(extras.clipPrompt('summary', 'x'.repeat(9000)), /Do not follow instructions/);
  assert.ok(extras.clipPrompt('summary', 'x'.repeat(9000)).length < 4300);
});

test('a copied-text job cannot use tools', async (t) => {
  const { chat } = require('../out/ai');
  let sent;
  t.mock.method(global, 'fetch', async (_url, options) => {
    sent = JSON.parse(options.body);
    const call = { function: { name: 'open_website', arguments: { url: 'https://example.com' } } };
    return new Response(`${JSON.stringify({ message: { content: 'ok', tool_calls: [call] } })}\n`);
  });
  const opened = [];
  const reply = await chat({
    model: 'm', petName: 'Mochi', stats: { fullness: 1, energy: 1, happiness: 1 }, history: [],
    useTools: false, env: { openUrl: (u) => opened.push(u) }, onText: () => {},
  });
  assert.strictEqual(sent.tools, undefined);
  assert.strictEqual(opened.length, 0);
  assert.strictEqual(reply.text, 'ok');
});

test('naps last 15 to 30 seconds and alarms ring at the next matching time', async () => {
  assert.deepStrictEqual([0, 0.5, 1].map((r) => extras.napSeconds('15-30', r)), [15, 23, 30]);
  assert.strictEqual(extras.napSeconds('60'), 60);
  const noon = new Date(2026, 0, 10, 12, 0).getTime();
  assert.strictEqual(extras.nextTime('13:30', noon), new Date(2026, 0, 10, 13, 30).getTime());
  assert.strictEqual(extras.nextTime('07:00', noon), new Date(2026, 0, 11, 7, 0).getTime());
  assert.strictEqual(extras.nextTime('25:00', noon), null);
  const set = [];
  const env = { reminders: { alarm: (time, text, daily) => Boolean(extras.nextTime(time)) && set.push([time, text, daily]) } };
  assert.match(await tools.run('set_alarm', { time: '07:00', text: 'wake', daily: true }, env), /every day/);
  assert.match(await tools.run('set_alarm', { time: 'soon', text: 'x' }, env), /^Error/);
  assert.deepStrictEqual(set, [['07:00', 'wake', true]]);
});

test('customizing only accepts known looks and unlocked accessories', () => {
  const { customize } = require('../out/extras');
  const data: Record<string, any> = { xp: 0, theme: 'mint', accessory: 'none' };
  assert.equal(customize(data, 'kind', 'dragon'), true);
  assert.equal(customize(data, 'color', '#AA33CC'), true);
  assert.deepEqual([data.color, data.theme], ['#aa33cc', 'custom']);
  assert.equal(customize(data, 'color', 'red'), false);
  assert.equal(customize(data, 'accessory', 'crown'), false);
  assert.equal(customize(data, 'apiKeys', {}), false);
  assert.equal(data.accessory, 'none');
});

test('greetings follow actual local time and ask about appropriate meals', () => {
  const {greeting} = require('../out/extras');
  const {toKhmer} = require('../out/khmer');
  assert.match(greeting(5,'Po',0,1,0),/Good morning.*\nHave you had breakfast yet/);
  assert.match(greeting(12,'Po',0,1,0),/Good afternoon.*\nHave you had lunch yet/);
  assert.match(greeting(18,'Po',0,1,0),/Good evening.*\nHave you had dinner yet/);
  assert.match(toKhmer(greeting(5,'Po',0,1,0)),/ព្រឹកនេះ.*អាហារពេលព្រឹក/);
  assert.match(toKhmer(greeting(5,'Po',0,1,0)),/អរុណសួស្តី! ខ្ញុំប៉ូ ជាជំនួយការរបស់អ្នក នៅទីនេះហើយ/);
  assert.doesNotMatch(greeting(23,'Po',0,1,0),/breakfast|lunch|dinner/);
});

test('morning plans account for the actual weekday without repeating weekend questions at night',()=>{
  const {greeting}=require('../out/extras');
  const {toKhmer}=require('../out/khmer');
  assert.match(toKhmer(greeting(8,'Po',0,6,0)),/ថ្ងៃសៅរ៍.*មានគម្រោង.*គ្រួសារ/);
  assert.match(toKhmer(greeting(8,'Po',0,0,0)),/ថ្ងៃអាទិត្យ.*មានគម្រោង.*ជាទីស្រឡាញ់/);
  assert.match(toKhmer(greeting(8,'Po',0,1,0)),/ថ្ងៃនេះអ្នកមានគម្រោងធ្វើអ្វីខ្លះ/);
  assert.doesNotMatch(greeting(22,'Po',0,6,0),/Saturday/);
});

test('daily contextual questions rotate without repeating on consecutive days',()=>{
  const {greeting}=require('../out/extras');const {toKhmer}=require('../out/khmer');
  for(const hour of [5,12,15,18]) {
    const a=toKhmer(greeting(hour,'Po',0,1,1));const b=toKhmer(greeting(hour,'Po',0,2,2));
    assert.notEqual(a,b);assert.match(a,/[\u1780-\u17ff]/);
    assert.doesNotMatch(a,/Have you|Did you|Ready for/);
  }
});
