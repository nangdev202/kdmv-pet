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

test('startup greeting speaks both complete sentences as separate Khmer clips',async()=>{
 const {voice,spoken}=setup();
 const {startupGreeting}=require('../out/quick-replies');
 const text=startupGreeting(new Date(2026,11,26,14), 'km');
 const result=await voice.speak(text,true,true);
 assert.equal(result.parts.length,2);
 assert.match(spoken[0][0],/ទិវាសួស្តី/);
 assert.match(spoken[1][0],/ខ្ញុំប៉ូ ជាជំនួយការប្រចាំថ្ងៃរបស់អ្នក/);
});
test('long Khmer speech preserves all words and pads the PCM end',()=>{
 const {khmerSpeechPhrases,padVoiceTail}=require('../out/speech');
 const sentence='ខ្ញុំប៉ូ ជាជំនួយការប្រចាំថ្ងៃរបស់អ្នក! ';
 const text=sentence.repeat(20).trim();let parts=khmerSpeechPhrases(text);
 assert.ok(parts.every(p=>p.length<=180));assert.equal(parts.join(' '),text);
 const b=new Uint8Array(44+3200),v=new DataView(b.buffer);
 const ascii=(offset,str)=>[...str].forEach((c,i)=>b[offset+i]=c.charCodeAt(0));
 ascii(0,'RIFF');v.setUint32(4,b.length-8,true);ascii(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,3200,true);b.fill(5,44);
 const padded=padVoiceTail(b),w=new DataView(padded.buffer);
 assert.equal(padded.length,b.length+9600);assert.equal(w.getUint32(40,true),12800);assert.deepEqual(padded.slice(44,b.length),b.slice(44));assert.ok(padded.slice(b.length).every(x=>x===0));
});
