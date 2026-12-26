// Single FIFO for all automatic spoken/displayed reminders and care questions.
// The quiet period begins when the previous message actually finishes speaking.
export const NOTICE_GAP_MS=60_000;
export function createNoticeSpacing<T>(host:{now:()=>number;valid:(notice:T)=>boolean;show:(notice:T,id:number)=>void}){
 let sequence=0,nextAt=-Infinity,active:number|null=null;
 const queue:Array<{id:number;notice:T}>=[];
 function pump(){
   if(active!==null||host.now()<nextAt)return;
   while(queue.length){
     const item=queue.shift()!;
     if(!host.valid(item.notice))continue;
     active=item.id;host.show(item.notice,item.id);return;
   }
 }
 return {
   enqueue(notice:T){queue.push({id:++sequence,notice});pump();},
   pump,
   finished(id:number,displayed=true){
     if(active!==id)return false;
     active=null;
     if(displayed)nextAt=host.now()+NOTICE_GAP_MS;
     pump();return true;
   },
   postpone(){nextAt=Math.max(nextAt,host.now()+NOTICE_GAP_MS);},
 };
}
