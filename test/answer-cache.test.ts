const test = require('node:test');
const assert = require('node:assert/strict');
const {lookupAnswer,rememberAnswer,rememberExchange}=require('../out/answer-cache');
test('stable repeated questions return the saved answer, even with different case and punctuation',()=>{
  const entries=rememberAnswer([],'What is photosynthesis?','en',{text:'Plants use light to make energy.',emotion:'happy'},1000);
  assert.equal(lookupAnswer(entries,'what is photosynthesis','en',2000).text,'Plants use light to make energy.');
  assert.equal(lookupAnswer(entries,'what is photosynthesis','km',2000),null);
  assert.equal(lookupAnswer(entries,'what is photosynthesis','en',40*86400000),null);
});
test('live, personal, action and tool responses are never reused as cached facts',()=>{
  for(const q of ['what is the time now','what is my battery','open Chrome','what is the current price','what is my password'])assert.equal(rememberAnswer([],q,'en',{text:'test'}).length,0);
  assert.equal(rememberAnswer([],'what is photosynthesis','en',{text:'done',usedTools:true}).length,0);
});
test('local conversation history is bounded and excludes credential-shaped turns',()=>{
  let h=[];for(let i=0;i<300;i++)h=rememberExchange(h,'question','answer',['status']);
  assert.equal(h.length,400);assert.deepEqual(h.at(-1).actions,['status']);
  assert.equal(rememberExchange([], 'api key: secret','okay').length,0);
});
