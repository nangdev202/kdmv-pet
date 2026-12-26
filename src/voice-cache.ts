import fs = require('node:fs');
import path = require('node:path');
import crypto = require('node:crypto');
const LIMIT = 12 * 1024 * 1024;
const MAX_CLIP = 512 * 1024;
export function cacheableVoice(text:string):boolean {
  return text.length>0 && text.length<=220 && !/[0-9០-៩]|password|api.key|ពាក្យសម្ងាត់/i.test(text);
}
function filename(folder:string,text:string,rate:number) {
  return path.join(folder,crypto.createHash('sha256').update('local-khmer-v1:'+rate+':'+text).digest('hex')+'.wav');
}
export async function cachedVoice(folder:string,text:string,rate:number,generate:()=>Promise<Uint8Array>):Promise<Uint8Array>{
  if(!cacheableVoice(text))return generate();
  const file=filename(folder,text,rate);
  try {const bytes=fs.readFileSync(file);fs.utimesSync(file,new Date(),new Date());return new Uint8Array(bytes);} catch{}
  const bytes=await generate();
  if(bytes.byteLength>MAX_CLIP)return bytes;
  try{
    fs.mkdirSync(folder,{recursive:true});
    fs.writeFileSync(file,bytes);
    const files=fs.readdirSync(folder).filter(x=>/^[a-f0-9]{64}\.wav$/.test(x)).map(x=>({file:path.join(folder,x),stat:fs.statSync(path.join(folder,x))})).sort((a,b)=>a.stat.mtimeMs-b.stat.mtimeMs);
    let total=files.reduce((n,x)=>n+x.stat.size,0);
    for(const old of files){if(total<=LIMIT)break;fs.unlinkSync(old.file);total-=old.stat.size;}
  }catch{}
  return bytes;
}
