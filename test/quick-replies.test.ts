const test = require('node:test');
const assert = require('node:assert/strict');
const {quickReply} = require('../out/quick-replies');
const context = {now:new Date(2026,11,26,5,12),language:'km',battery:{level:74,charging:false},name:'Po'};
test('quick replies use current local time, battery and language without a model',()=>{
  assert.match(quickReply('ឥឡូវម៉ោងប៉ុន្មានហើយ?',context), /05:12/);
  assert.match(quickReply('ថ្មនៅសល់ប៉ុន្មានភាគរយ?',context), /74/);
  assert.match(quickReply('What time is it?',{...context,language:'en'}), /05:12/);
  assert.equal(quickReply('what is the battery percentage',{...context,battery:null,language:'en'}),'The battery reading is not available yet.');
});
test('quick replies never intercept complex requests',()=>{
  assert.equal(quickReply('What time is it in London tomorrow?',context),null);
  assert.equal(quickReply('ថ្មនៅសល់ប៉ុន្មានហើយបិទកុំព្យូទ័រ',context),null);
});
