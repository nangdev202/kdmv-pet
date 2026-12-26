const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {cachedVoice,cacheableVoice}=require('../out/voice-cache');
test('repeat fixed output voice comes from a local file and only synthesizes once',async t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'po-voice-'));t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  let calls=0;const make=async()=>{calls++;return new Uint8Array([1,2,3]);};
  await cachedVoice(folder,'សួស្តី',1,make);await cachedVoice(folder,'សួស្តី',1,make);
  assert.equal(calls,1);assert.equal(cacheableVoice('ថ្ម 74%'),false);
});
