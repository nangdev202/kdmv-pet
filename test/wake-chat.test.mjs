import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('Hey Po uses chat-only mode; manual menu opens normal mode and close clears it',()=>{
 const source=fs.readFileSync(new URL('../src/renderer/renderer.ts',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../src/renderer/style.css',import.meta.url),'utf8');
 const wake=source.slice(source.indexOf('async function onClip'),source.indexOf('function updateWake'));
 assert.match(wake,/setChat\(true,'wake'\)/);
 assert.match(source,/mode:'normal'\|'wake'='normal'/);
 assert.match(source,/panel\.classList\.toggle\('wake-chat',wakeChat\)/);
 assert.match(source,/if\(choice\.action==='open'\)\{setChat\(true\)/);
 assert.match(source,/classList\.remove\('typing','keys','wake-chat'\)/);
 assert.match(css,/#panel\.wake-chat > :not\(#form\) \{display:none !important;\}/);
 assert.match(css,/#panel\.wake-chat #chat-controls > :not\(#mic\):not\(button\[type="submit"\]\) \{display:none !important;\}/);
});

test('wake chat hides after listening without dismissing the speech turn',()=>{
 const source=fs.readFileSync(new URL('../src/renderer/renderer.ts',import.meta.url),'utf8');
 assert.match(source,/WAKE_CHAT_HIDE_MS=3000/);
 assert.match(source,/listening = false;\s+scheduleWakeChatHide\(\);/);
 const hide=source.slice(source.indexOf('function scheduleWakeChatHide'),source.indexOf('let talkTimer'));
 assert.match(hide,/closeOutside\(\)/);
 assert.doesNotMatch(hide,/dismissTurn|hush\(/);
 const html=fs.readFileSync(new URL('../src/renderer/index.html',import.meta.url),'utf8');
 assert.ok(html.indexOf('id="routine-rows"')<html.indexOf('id="rtitle"'));
});

test('reminder form has explicit exact time/date and a Done control that hides the panel',()=>{
 const source=fs.readFileSync(new URL('../src/renderer/renderer.ts',import.meta.url),'utf8');
 const html=fs.readFileSync(new URL('../src/renderer/index.html',import.meta.url),'utf8');
 assert.match(source,/reminderdone'\)\.addEventListener\('click', closeOutside\)/);
 assert.match(html,/id="rtime" type="time" step="60" required/);
 assert.match(html,/id="rdate" type="date" required/);
});

test('wake acknowledgement transfers the live audio context to recording',()=>{
 const audio=fs.readFileSync(new URL('../src/renderer/audio.ts',import.meta.url),'utf8');
 const renderer=fs.readFileSync(new URL('../src/renderer/renderer.ts',import.meta.url),'utf8');
 assert.ok(audio.includes('const warm=prepared;prepared=null;'));
 assert.ok(audio.includes('const processor = warm?.node||context.createScriptProcessor'));
 assert.ok(audio.includes('ready.node.onaudioprocess=null;prepared=ready'));
 const wake=renderer.slice(renderer.indexOf('async function onClip'),renderer.indexOf('function updateWake'));
 assert.ok(wake.indexOf('voiceIO.prepareWakeRecording()')<wake.indexOf('await speak(greeting'));
 assert.ok(wake.includes('voiceIO.discardPrepared()'));
});

test('voice replies offer one follow-up and close silently after seven seconds without speech',()=>{
 const source=fs.readFileSync(new URL('../src/renderer/renderer.ts',import.meta.url),'utf8');
 const audio=fs.readFileSync(new URL('../src/renderer/audio.ts',import.meta.url),'utf8');
 assert.ok(source.includes('FOLLOWUP_WAIT_MS=7000'));
 assert.ok(source.includes('តើបងមានអ្វីបន្ថែមទេ?'));
 assert.ok(source.includes('if(!wav&&followup){bubble.hidden=true;closeOutside();return;}'));
 assert.ok(source.includes('await voiceIO.prepareFollowupRecording()'));
 assert.ok(audio.includes('now-started > noSpeechMs'));
});
