const assert=require('node:assert/strict');
const test=require('node:test');
const {pcQuestion,pcAnswer}=require('../out/pc-questions');
test('Khmer PC questions route to bounded local actions before chat',()=>{
 for(const [phrase,kind] of [
 ['ប៉ូ តើកម្មវិធីណាប្រើ CPU ច្រើនជាងគេ','cpu-apps'],
 ['ទំហំផ្ទុកនៅសល់ប៉ុន្មាន','disk'],['ស្វែងរកឯកសារ lesson.pdf','files'],
 ['តើក្នុង Downloads មានឯកសារប៉ុន្មាន','folder'],
 ['សូមអានឯកសារ notes.txt','read'],['ទំហំឯកសារ report.pdf','file-info'],
 ['តើម៉ូដែលកុំព្យូទ័រជាអ្វី','hardware']
 ])assert.equal(pcQuestion(phrase)?.kind,kind);
 assert.equal(pcQuestion('រកឯកសារ ../passwords.txt'),null);
 assert.equal(pcQuestion('លុបឯកសារ test.txt'),null);
 assert.match(pcAnswer(pcQuestion('ទំហំផ្ទុកនៅសល់ប៉ុន្មាន')!,{free:10e9,total:100e9},'km'),/10.0 GB/);
});
