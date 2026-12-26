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
