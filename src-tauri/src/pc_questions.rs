// Only user-requested local metadata in ordinary document folders. Never shell-evaluate,
// follow links, access hidden folders, scan credentials, or return results to a model.
use std::{collections::{VecDeque,BTreeSet,BTreeMap},fs,io::Read,path::{Path,PathBuf},process::Command,time::{Instant,Duration,UNIX_EPOCH}};
use serde_json::{Value,json};
fn command(exe:&str,args:&[&str])->Option<String>{
 let out=Command::new(exe).args(args).output().ok()?;
 out.status.success().then(||String::from_utf8_lossy(&out.stdout).into_owned())
}
fn safe_name(name:&str)->bool{
 let n=name.to_lowercase();
 !n.starts_with('.')&&!["node_modules","vendor","target","library","credentials","secrets","keychain","passwords","private keys"].contains(&n.as_str())
 &&!["password","credential","private_key","private-key","api_key","api-key","secret","id_rsa","id_ed25519"].iter().any(|x|n.contains(x))
 &&![".pem",".key",".p12",".pfx",".kdbx",".mobileprovision",".env",".app",".bundle"].iter().any(|x|n.ends_with(x))
}
fn root_dirs(home:&Path,scope:&str)->Vec<PathBuf>{
 ["Desktop","Documents","Downloads"].iter().filter(|r|scope=="all"||scope==**r)
 .filter_map(|r|{let p=home.join(r);let m=fs::symlink_metadata(&p).ok()?;(m.is_dir()&&!m.file_type().is_symlink()).then_some(p)}).collect()
}
fn document_query(home:&Path,kind:&str,query:&str,scope:&str)->Value{
 let roots=root_dirs(home,scope);
 if roots.is_empty(){return json!({"error":"No accessible document folder"})}
 if kind=="folder"{
  if roots.len()!=1{return json!({"error":"Select one folder"})}
  let Ok(entries)=fs::read_dir(&roots[0]) else{return json!({"error":"Folder not accessible"})};
  let(mut files,mut folders)=(0,0);let mut names=Vec::new();
  for e in entries.flatten(){let n=e.file_name().to_string_lossy().into_owned();if !safe_name(&n){continue}let Ok(t)=e.file_type() else{continue};if t.is_file(){files+=1}else if t.is_dir(){folders+=1}else{continue}if names.len()<6{names.push(n)}}
  return json!({"files":files,"folders":folders,"names":names});
 }
 if query.trim().is_empty()||query.chars().count()>120||query.contains(['/', '\\'])||!safe_name(query){return json!({"error":"Invalid file name"})}
 let term=query.trim().to_lowercase();let mut queue=VecDeque::from(roots);let mut found=Vec::new();let begin=Instant::now();let mut scanned=0;let mut partial=false;
 'search:while let Some(dir)=queue.pop_front(){
  if begin.elapsed()>Duration::from_millis(1400)||scanned>=25000{partial=true;break}
  let Ok(entries)=fs::read_dir(dir) else{partial=true;continue};
  for e in entries.flatten(){
   scanned+=1;if scanned>=25000||begin.elapsed()>Duration::from_millis(1400){partial=true;break 'search}
   let n=e.file_name().to_string_lossy().into_owned();if !safe_name(&n){continue}
   let Ok(t)=e.file_type() else{continue};
   if t.is_dir(){queue.push_back(e.path());continue}
   if t.is_file()&&n.to_lowercase().contains(&term){found.push((n.to_lowercase()==term,e.path()));if found.len()>=100{partial=true;break 'search}}
  }
 }
 found.sort_by_key(|(exact,p)|(!*exact,p.clone()));
 let exact_count=found.iter().filter(|(exact,_)|*exact).count();
 let matches:Vec<_>=found.iter().take(5).filter_map(|(_,p)|{
  let m=fs::symlink_metadata(p).ok()?;if !m.is_file()||m.file_type().is_symlink(){return None}
  let modified=m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64;
  Some(json!({"path":p.strip_prefix(home).ok()?.to_string_lossy(),"size":m.len(),"modified":modified}))
 }).collect();
 let mut result=json!({"matches":matches,"partial":partial||found.len()>5});
 if kind=="read"&&(exact_count==1||found.len()==1)&&!partial{
  if let Some((_,p))=found.first(){
   let ext=p.extension().and_then(|v|v.to_str()).unwrap_or("").to_lowercase();
   if ["txt","md","csv","log","rtf"].contains(&ext.as_str()){
    if let Ok(m)=fs::symlink_metadata(p){if m.is_file()&&!m.file_type().is_symlink(){
     if let Ok(f)=fs::File::open(p){let mut data=Vec::new();if f.take(4096).read_to_end(&mut data).is_ok(){
      let text=String::from_utf8_lossy(&data).chars().filter(|c|!c.is_control()||*c=='\n'||*c=='\t').take(650).collect::<String>();
      result["text"]=json!(text);
     }}
    }}
   }
  }
 }
 result
}
pub fn query(home:&Path,kind:&str,query:&str,scope:&str)->Value{
 match kind{
  "files"|"folder"|"read"|"file-info"=>document_query(home,kind,query,scope),
  "disk"=>{let Some(s)=command("/bin/df",&["-k","/System/Volumes/Data"]) else{return json!({"error":"Disk unavailable"})};
   let Some(line)=s.lines().last() else{return json!({"error":"Disk unavailable"})};let c:Vec<&str>=line.split_whitespace().collect();
   match(c.get(1).and_then(|v|v.parse::<u64>().ok()),c.get(3).and_then(|v|v.parse::<u64>().ok())){(Some(t),Some(f))=>json!({"total":t*1024,"free":f*1024}),_=>json!({"error":"Disk unavailable"})}},
  "hardware"=>json!({"model":command("/usr/sbin/sysctl",&["-n","hw.model"]).map(|s|s.trim().to_owned()),"chip":command("/usr/sbin/sysctl",&["-n","machdep.cpu.brand_string"]).map(|s|s.trim().to_owned()),"memory":command("/usr/sbin/sysctl",&["-n","hw.memsize"]).and_then(|s|s.trim().parse::<u64>().ok())}),
  "apps"=>{let mut names=BTreeSet::new();for p in [PathBuf::from("/Applications"),PathBuf::from("/System/Applications"),PathBuf::from("/System/Applications/Utilities"),home.join("Applications")]{if let Ok(entries)=fs::read_dir(p){for e in entries.flatten(){let n=e.file_name().to_string_lossy().into_owned();if let Some(app)=n.strip_suffix(".app"){names.insert(app.to_owned());}}}}json!({"count":names.len(),"names":names.into_iter().take(12).collect::<Vec<_>>()})},
  "cpu-apps"|"ram-apps"=>{let Some(raw)=command("/bin/ps",&["-axo","%cpu=,rss=,comm="]) else{return json!({"error":"Process list unavailable"})};
   let mut apps:BTreeMap<String,(f64,u64)>=BTreeMap::new();for line in raw.lines(){let s=line.trim_start();let Some((cpu,rest))=s.split_once(char::is_whitespace) else{continue};let Some((rss,exe))=rest.trim_start().split_once(char::is_whitespace) else{continue};let exe=exe.trim();let name=if let Some((before,_))=exe.split_once(".app/"){before.rsplit('/').next().unwrap_or(before)}else{exe.rsplit('/').next().unwrap_or(exe)};let entry=apps.entry(name.to_owned()).or_default();entry.0+=cpu.parse::<f64>().unwrap_or(0.);entry.1+=rss.parse::<u64>().unwrap_or(0)*1024;}
   let mut list=apps.into_iter().collect::<Vec<_>>();list.sort_by(|a,b|if kind=="cpu-apps"{b.1.0.total_cmp(&a.1.0)}else{b.1.1.cmp(&a.1.1)});json!({"apps":list.into_iter().take(3).map(|(n,(cpu,ram))|json!({"name":n,"cpu":cpu.round(),"ram":ram})).collect::<Vec<_>>()})},
  _=>json!({"error":"Unsupported question"})
 }
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test] fn safety(){assert!(!safe_name(".ssh"));assert!(!safe_name("api-key.txt"));assert!(!safe_name("node_modules"));assert!(safe_name("lesson.pdf"));}
 #[test] fn invalid_scope(){assert!(document_query(Path::new("/"),"file-info","etc","Library")["error"].is_string());}
}
