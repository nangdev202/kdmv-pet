/** Read-only questions about the user's own computer. Never execute a shell supplied by chat. */
export type PCQuestion={kind:'files'|'folder'|'read'|'file-info'|'disk'|'apps'|'cpu-apps'|'ram-apps'|'hardware',query:string,scope:'all'|'Desktop'|'Documents'|'Downloads'};
export function pcQuestion(text:string):PCQuestion|null{
 let s=text.trim().replace(/^(?:hey\s+po|po|ប៉ូ|ពូ)[\s,៖។:]*/iu,'').replace(/^(?:សូមជួយ|សូម|ជួយ|please|តើ)\s*/iu,'').trim().replace(/[?។!]+$/u,'');
 if(/(?:delete|remove|execute|run command|shutdown|លុប|បិទម៉ាស៊ីន|ពាក្យសម្ងាត់|password|api.?key|private key)/iu.test(s))return null;
 const make=(kind:PCQuestion['kind'],query='',scope:PCQuestion['scope']='all'):PCQuestion=>({kind,query,scope});
 if(/(?:disk|storage|ssd|hard drive|ទំហំថាស|ថាសរឹង|ទំហំផ្ទុក|កន្លែងផ្ទុក).*(?:free|left|available|remaining|size|capacity|នៅសល់|ទំនេរ|ប៉ុន្មាន|ប្រើ)|(?:free|available).*(?:storage|disk)|^(?:storage|disk space|ទំហំផ្ទុក)$/iu.test(s))return make('disk');
 if(/(?:app|កម្មវិធី|process).*(?:cpu|ស៊ីភីយូ).*(?:most|highest|ច្រើន|ខ្ពស់)|(?:cpu|ស៊ីភីយូ).*(?:most|highest|ច្រើន|ខ្ពស់)/iu.test(s))return make('cpu-apps');
 if(/(?:app|កម្មវិធី|process).*(?:ram|memory|រ៉េម|អង្គចងចាំ).*(?:most|highest|ច្រើន|ខ្ពស់)/iu.test(s))return make('ram-apps');
 if(/(?:installed apps|apps installed|list (?:my )?apps|កម្មវិធីដែលបានដំឡើង|កម្មវិធី.*ដំឡើង.*(?:ប៉ុន្មាន|អ្វីខ្លះ)|មានកម្មវិធីអ្វីខ្លះ)/iu.test(s))return make('apps');
 if(/(?:mac model|computer specs|system information|hardware info|ម៉ូដែលម៉ាស៊ីន|ម៉ូដែលកុំព្យូទ័រ|លក្ខណៈបច្ចេកទេស|ព័ត៌មានម៉ាស៊ីន|ព័ត៌មានកុំព្យូទ័រ)/iu.test(s))return make('hardware');
 let scope:PCQuestion['scope']='all';
 const folder=s.match(/\b(Desktop|Documents|Downloads)\b|ផ្ទៃតុ|ថតឯកសារ|ថតទាញយក/iu)?.[0];
 if(folder)scope=/desktop|ផ្ទៃតុ/iu.test(folder)?'Desktop':/downloads|ទាញយក/iu.test(folder)?'Downloads':'Documents';
 if(folder&&/(?:ប៉ុន្មាន|អ្វីខ្លះ|បញ្ជី|ចំនួន|list|how many|what files)/iu.test(s))return make('folder','',scope);
 const read=s.match(/^(?:read|show (?:the )?contents of|អាន(?:ខ្លឹមសារ)?|បង្ហាញខ្លឹមសារ)\s*(?:file|document|ឯកសារ|ហ្វាល់)?\s*(.+)$/iu);
 const info=s.match(/^(?:file info(?: for)?|size of|details of|ព័ត៌មាន(?:របស់)?ឯកសារ|ទំហំ(?:របស់)?ឯកសារ|កាលបរិច្ឆេទ(?:របស់)?ឯកសារ)\s*(?:file|document|ឯកសារ)?\s*(.+)$/iu);
 const find=s.match(/^(?:find|search(?: for)?|locate|where is|រកមើល|ស្វែងរក|រក)\s*(?:my\s+)?(?:file|document|ឯកសារ|ហ្វាល់)?\s*(.+)$/iu)||s.match(/^(?:ឯកសារ|file)\s*(.+?)\s*(?:នៅឯណា|នៅទីណា|នៅកន្លែងណា|where is it)$/iu);
 const m=read||info||find;
 if(!m)return null;
 let q=m[1].trim().replace(/^ឈ្មោះ\s*/u,'').replace(/\s*(?:នៅក្នុង|ក្នុងថត|in(?: the)?)[\s]*(?:Desktop|Documents|Downloads|ផ្ទៃតុ|ថតឯកសារ|ថតទាញយក)$/iu,'').replace(/^["“']|["”']$/gu,'').trim();
 if(!q||q.length>120||/[\\/\x00-\x1f]/u.test(q)||q==='.'||q==='..')return null;
 return make(read?'read':info?'file-info':'files',q,scope);
}
export function pcAnswer(q:PCQuestion,result:any,language:string):string{
 const en=language==='en',bytes=(n:number)=>n>=1e9?(n/1e9).toFixed(1)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':n>=1e3?(n/1e3).toFixed(1)+' KB':n+' B';
 if(!result||result.error)return en?'I cannot read that information on this Mac.':'ប៉ូមិនអាចអានព័ត៌មាននេះពីម៉ាស៊ីនបានទេ។';
 if(q.kind==='disk')return en?`Available: ${bytes(result.free)} of ${bytes(result.total)}.`:`ថាសមានទំហំទំនេរ ${bytes(result.free)} ក្នុងចំណោម ${bytes(result.total)}។`;
 if(q.kind==='hardware')return en?`Mac: ${result.model||'unknown'}. Chip: ${result.chip||'unknown'}. Memory: ${bytes(result.memory||0)}.`:`ម៉ូដែល Mac៖ ${result.model||'មិនស្គាល់'}។ បន្ទះឈីប៖ ${result.chip||'មិនស្គាល់'}។ អង្គចងចាំ៖ ${bytes(result.memory||0)}។`;
 if(q.kind==='apps')return (en?`Installed apps found: ${result.count}.`:`រកឃើញកម្មវិធីចំនួន ${result.count}។`)+(result.names?.length?'\n'+result.names.join(' · '):'');
 if(q.kind==='cpu-apps'||q.kind==='ram-apps')return (en?'Top apps now:':'កម្មវិធីប្រើច្រើនជាងគេពេលនេះ៖')+'\n'+(result.apps||[]).map((a:any)=>a.name+' '+(q.kind==='cpu-apps'?a.cpu+'%':bytes(a.ram))).join('\n');
 if(q.kind==='folder')return (en?`${q.scope}: ${result.files} files, ${result.folders} folders.`:`ថត ${q.scope} មានឯកសារ ${result.files} និងថតរង ${result.folders}។`)+(result.names?.length?'\n'+result.names.join(' · '):'');
 const rows=Array.isArray(result.matches)?result.matches:[];
 if(!rows.length)return en?'No matching file was found in the accessible folders.':'រកមិនឃើញឯកសារដែលត្រូវគ្នាក្នុងថតដែលប៉ូអាចអានបានទេ។';
 const list=rows.map((r:any)=>r.path+(q.kind==='file-info'?` · ${bytes(r.size)} · ${new Date(r.modified).toLocaleDateString(en?'en-US':'km-KH')}`:'')).join('\n');
 if(q.kind==='read'){
  if(typeof result.text==='string')return (en?'File excerpt:':'ផ្នែកមួយនៃឯកសារ៖')+'\n'+rows[0].path+'\n'+result.text;
  return (en?'I cannot read its contents directly, or more than one file matches:':'ប៉ូមិនអាចអានខ្លឹមសារឯកសារនេះដោយផ្ទាល់បានទេ ឬមានឯកសារច្រើនត្រូវគ្នា៖')+'\n'+list;
 }
 return (en?'Matching files:':'ឯកសារដែលរកឃើញ៖')+'\n'+list+(result.partial?(en?'\nSearch was limited.':'\nការស្វែងរកមានកម្រិត។'):'');
}
