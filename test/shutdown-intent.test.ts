const test=require('node:test'),assert=require('node:assert/strict');
const {shutdownIntent}=require('../out/shutdown-intent');
const {petActionIntent}=require('../out/quick-replies');
test('shutdown requests require deliberate exact commands and a distinct confirmation',()=>{
 for(const phrase of ['Hey Po សូមបិទកុំព្យូទ័រ','ប៉ូ សូមបិទម៉ាស៊ីន','សូមអ្នកបិទម៉ាស៊ីន'])assert.equal(shutdownIntent(phrase),'request');
 assert.equal(shutdownIntent('យល់ព្រម'),'confirm');
 assert.equal(shutdownIntent('បោះបង់'),'cancel');
 assert.equal(shutdownIntent('តើអាចបិទម៉ាស៊ីនបានទេ'),null);
 assert.equal(shutdownIntent('កុំបិទកុំព្យូទ័រ'),null);
 assert.equal(petActionIntent('សូមអ្នកផឹកទឹក')?.name,'water');
 assert.equal(petActionIntent('អ្នកផឹកទឹក')?.name,'water');
 assert.equal(petActionIntent('សូមអ្នកសម្រាក')?.name,'sleep');
});
