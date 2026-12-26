const test=require('node:test'),assert=require('node:assert/strict');
const {poKhmerCalendar}=require('../out/renderer/khmer-calendar');
const {quickReply}=require('../out/quick-replies');
const engine=require('../out/renderer/vendor/momentkh.js');
test('offline engine exactly matches official MPTC lunar date and Khmer New Year reference',()=>{
 const date=new Date('2026-12-26T06:10:00Z'),lunar=poKhmerCalendar(date);
 assert.equal(lunar.text,'ថ្ងៃសៅរ៍ ២រោច ខែមិគសិរ ឆ្នាំមមី អដ្ឋស័ក ពុទ្ធសករាជ ២៥៧០');
 assert.equal(lunar.solar,'ថ្ងៃទី២៦ ខែធ្នូ ឆ្នាំ២០២៦');
 assert.deepEqual(engine.getNewYear(2026),{year:2026,month:4,day:14,hour:10,minute:48});
 assert.match(quickReply('ថ្ងៃនេះថ្ងៃអ្វី',{now:date,language:'km',battery:null,name:'Po'}),/២រោច ខែមិគសិរ/);
});
test('calendar rolls over at Cambodian midnight and marks actual last waning day',()=>{
 assert.equal(poKhmerCalendar(new Date('2026-12-09T16:59:00Z')).darkMoon,true);
 const next=poKhmerCalendar(new Date('2026-12-09T17:00:00Z'));
 assert.equal(next.day,1); assert.equal(next.waxing,true);assert.equal(next.darkMoon,false);
});
test('local bundled records include every day of 2026–2028 with matching official engine output',()=>{
 const table=require('../out/renderer/vendor/khmer-calendar-years.js');
 for(const [year,days] of Object.entries(table.years) as [string,Record<string,any>][]) {
  const n=Number(year);const expected=(Date.UTC(n+1,0,1)-Date.UTC(n,0,1))/86400000;
  assert.equal(Object.keys(days).length,expected);
  for(let i=0;i<expected;i++){
   const date=new Date(Date.UTC(n,0,i+1));const iso=date.toISOString().slice(0,10),d=days[iso];
   assert.ok(d,iso);
   const reference=engine.fromGregorian(n,date.getUTCMonth()+1,date.getUTCDate());
   assert.equal(d.text,engine.format(reference),iso);
   assert.equal(poKhmerCalendar(new Date(date.getTime()-7*3600000)).text,d.text,iso);
  }
 }
});
test('calendar table is readable in a browser sandbox with neither network nor calendar engine',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
 const c=vm.createContext({Intl,Date});
 for(const file of ['vendor/khmer-calendar-years.js','khmer-calendar.js']){
  vm.runInContext(fs.readFileSync(path.resolve('out/renderer',file),'utf8'),c);
 }
 assert.equal(c.poKhmerCalendar(new Date('2027-01-01T07:00:00Z')).solar,'ថ្ងៃទី១ ខែមករា ឆ្នាំ២០២៧');
 assert.equal(c.poKhmerCalendar(new Date('2028-02-29T07:00:00Z')).solar,'ថ្ងៃទី២៩ ខែកុម្ភៈ ឆ្នាំ២០២៨');
});

test('clipped and multi-part date questions use the real local calendar',()=>{
 const date=new Date('2026-12-26T09:00:00Z'),c={now:date,language:'km',battery:null,name:'Po'};
 for(const question of ['ជាថ្ងៃអ្វី','តើថ្ងៃនេះជាថ្ងៃទីប៉ុន្មាន? ខែអ្វី','ថ្ងៃនេះជាថ្ងៃទីប៉ុន្មាន ខែអ្វី','ថ្ងៃនេះថ្ងៃទីប៉ុន្មានខែអ្វីឆ្នាំអ្វី','ថ្ងៃនេះខែអ្វី','ថ្ងៃនេះជាឆ្នាំអ្វី']){
  const r=quickReply(question,c);
  assert.match(r,/ថ្ងៃសៅរ៍/);assert.match(r,/ថ្ងៃទី២៦ ខែធ្នូ ឆ្នាំ២០២៦/);
 }
 assert.equal(quickReply('ថ្ងៃស្អែកជាថ្ងៃអ្វី',c),null);
});
