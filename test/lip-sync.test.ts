const test=require('node:test');const assert=require('node:assert/strict');
const {analyze,sample}=require('../out/renderer/lip-sync');
test('mouth opens on voice samples and stays closed in silent gaps',()=>{
 const rate=16000,n=rate*2,buf=Buffer.alloc(44+n*2);
 buf.write('RIFF',0);buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*2,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++){const t=i/rate; if(t>.3&&t<.8||t>1.2&&t<1.6)buf.writeInt16LE(Math.round(8000*Math.sin(i*.08)),44+i*2);}
 const shape=analyze(buf);assert.ok(shape);assert.equal(sample(shape,.1),0);assert.ok(sample(shape,.5)>.6);assert.equal(sample(shape,1),0);assert.ok(sample(shape,1.4)>.6);assert.equal(sample(shape,2.1),0);
});
