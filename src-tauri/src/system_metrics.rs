// Read-only local system information. No question text or network access.
use std::process::Command;
use serde_json::{Value,json};

fn command(program:&str,args:&[&str])->Option<String>{
    let o=Command::new(program).args(args).output().ok()?;
    o.status.success().then(||String::from_utf8_lossy(&o.stdout).into_owned())
}
fn digits(s:&str)->Option<f64>{s.trim().trim_end_matches('.').parse().ok()}
fn percent(s:&str)->Option<f64>{
    let (before,_)=s.split_once('%')?;
    let n=before.split_whitespace().last()?.parse::<f64>().ok()?;
    Some(n.clamp(0.,100.).round())
}
#[cfg(target_os="macos")]
pub fn battery()->Value{
    let power=command("/usr/bin/pmset",&["-g","batt"]).unwrap_or_default();
    power.lines().find(|l|l.contains("InternalBattery")).and_then(|l|percent(l).map(|level|{
        json!({"level":level,"charging":l.contains("; charging")||l.contains("; charged"),"plugged":power.contains("AC Power")})
    })).unwrap_or(Value::Null)
}
#[cfg(target_os="windows")]
pub fn battery()->Value{
    let script=r#"$b=Get-CimInstance Win32_Battery | Select-Object -First 1; if($b){@{level=$b.EstimatedChargeRemaining;charging=($b.BatteryStatus -in 2,3,6,7,8,9);plugged=($b.BatteryStatus -in 2,3,6,7,8,9)} | ConvertTo-Json -Compress}"#;
    command("powershell.exe",&["-NoProfile","-NonInteractive","-Command",script]).and_then(|v|serde_json::from_str(&v).ok()).unwrap_or(Value::Null)
}
#[cfg(not(any(target_os="macos",target_os="windows")))]
pub fn battery()->Value{Value::Null}
// Read the local CPU/SoC die temperature sensors, never battery temperature or
// a fabricated value. Sample only the temperature usage page; no admin helper.
#[cfg(target_os="macos")]
fn die_temperature()->Option<f64>{
    use std::ffi::{c_char,c_void,CStr};
    type Obj=*const c_void;
    #[link(name="CoreFoundation",kind="framework")]
    unsafe extern "C" {
        fn CFStringCreateWithCString(a:Obj,s:*const c_char,encoding:u32)->Obj;
        fn CFStringGetCString(s:Obj,buf:*mut c_char,len:isize,encoding:u32)->bool;
        fn CFNumberCreate(a:Obj,kind:i32,value:*const c_void)->Obj;
        fn CFDictionaryCreate(a:Obj,keys:*const Obj,values:*const Obj,count:isize,k:Obj,v:Obj)->Obj;
        fn CFArrayGetCount(a:Obj)->isize;
        fn CFArrayGetValueAtIndex(a:Obj,index:isize)->Obj;
        fn CFRelease(a:Obj);
    }
    unsafe extern "C" {fn dlopen(path:*const c_char,flags:i32)->*mut c_void;fn dlsym(h:*mut c_void,name:*const c_char)->*mut c_void;fn dlclose(h:*mut c_void)->i32;}
    struct Owned(Obj);
    impl Drop for Owned{fn drop(&mut self){if !self.0.is_null(){unsafe{CFRelease(self.0)}}}}
    impl Owned{fn new(p:Obj)->Option<Self>{(!p.is_null()).then_some(Self(p))}}
    struct Lib(*mut c_void);
    impl Drop for Lib{fn drop(&mut self){unsafe{dlclose(self.0);}}}
    unsafe{
        let h=dlopen(c"/System/Library/Frameworks/IOKit.framework/IOKit".as_ptr(),1);
        if h.is_null(){return None}let lib=Lib(h);
        macro_rules! symbol {($name:literal,$ty:ty)=>{{let ptr=dlsym(lib.0,concat!($name,"\0").as_ptr().cast());if ptr.is_null(){return None}std::mem::transmute::<*mut c_void,$ty>(ptr)}}}
        let make=symbol!("IOHIDEventSystemClientCreate",unsafe extern "C" fn(Obj)->Obj);
        let matching=symbol!("IOHIDEventSystemClientSetMatching",unsafe extern "C" fn(Obj,Obj)->());
        let services=symbol!("IOHIDEventSystemClientCopyServices",unsafe extern "C" fn(Obj)->Obj);
        let property=symbol!("IOHIDServiceClientCopyProperty",unsafe extern "C" fn(Obj,Obj)->Obj);
        let event=symbol!("IOHIDServiceClientCopyEvent",unsafe extern "C" fn(Obj,i64,i32,i64)->Obj);
        let value=symbol!("IOHIDEventGetFloatValue",unsafe extern "C" fn(Obj,i64)->f64);
        let nil=std::ptr::null();let encoding=0x08000100;
        let client=Owned::new(make(nil))?;
        let page=Owned::new(CFStringCreateWithCString(nil,c"PrimaryUsagePage".as_ptr(),encoding))?;
        let usage=Owned::new(CFStringCreateWithCString(nil,c"PrimaryUsage".as_ptr(),encoding))?;
        let product=Owned::new(CFStringCreateWithCString(nil,c"Product".as_ptr(),encoding))?;
        let page_id=0xff00i32;let usage_id=5i32;
        let pg=Owned::new(CFNumberCreate(nil,3,(&page_id as *const i32).cast()))?;
        let us=Owned::new(CFNumberCreate(nil,3,(&usage_id as *const i32).cast()))?;
        let keys=[page.0,usage.0];let values=[pg.0,us.0];
        let dict=Owned::new(CFDictionaryCreate(nil,keys.as_ptr(),values.as_ptr(),2,nil,nil))?;
        matching(client.0,dict.0);
        let list=Owned::new(services(client.0))?;
        let mut result:Option<f64>=None;
        for i in 0..CFArrayGetCount(list.0){
            let service=CFArrayGetValueAtIndex(list.0,i);
            if service.is_null(){continue}
            let Some(name)=Owned::new(property(service,product.0)) else {continue};
            let mut buf=[0i8;128];
            if !CFStringGetCString(name.0,buf.as_mut_ptr(),buf.len() as isize,encoding){continue}
            let name=CStr::from_ptr(buf.as_ptr()).to_string_lossy().to_lowercase();
            if !["pmu tdie","pacc mtr temp sensor","eacc mtr temp sensor","pmgr soc die temp sensor","soc mtr temp sensor"].iter().any(|prefix|name.starts_with(prefix)){continue}
            let Some(e)=Owned::new(event(service,15,0,0)) else {continue};
            let temp=value(e.0,15<<16);
            if temp.is_finite()&&temp>0.&&temp<150.{result=Some(result.map_or(temp,|old|old.max(temp)));}
        }
        result
    }
}
#[cfg(target_os="macos")]
pub fn read()->Value{
    let battery=battery();
    let vm=command("/usr/bin/vm_stat",&[]).unwrap_or_default();
    let pages=|name:&str|vm.lines().find_map(|l|l.strip_prefix(name).and_then(|v|v.strip_prefix(':')).and_then(digits));
    let page=vm.split("page size of ").nth(1).and_then(|v|v.split_whitespace().next()).and_then(digits);
    let total=command("/usr/sbin/sysctl",&["-n","hw.memsize"]).and_then(|v|digits(&v));
    let ram=page.zip(total).and_then(|(p,t)|Some(((pages("Anonymous pages")?-pages("Pages purgeable")?+pages("Pages wired down")?+pages("Pages occupied by compressor")?)*p/t*100.).clamp(0.,100.).round()));
    let cpu=command("/usr/bin/top",&["-l","2","-s","1","-n","0"]).and_then(|s|s.lines().filter(|l|l.starts_with("CPU usage:")).last().and_then(|l|l.split(',').last()).and_then(percent)).map(|idle|100.-idle);
    let display=command("/usr/sbin/ioreg",&["-l","-w0","-r","-c","AppleARMBacklight"]).unwrap_or_default();
    let brightness=display.split("\"brightness\"={").nth(1).and_then(|v|v.split('}').next()).and_then(|entry|{
        let field=|key:&str|entry.split(&format!("\"{key}\"=")).nth(1).and_then(|v|v.split(|c:char|!c.is_ascii_digit()).next()).and_then(digits);
        let (v,min,max)=(field("value")?,field("min").unwrap_or(0.),field("max")?);
        (max>min).then(||((v-min)/(max-min)*100.).clamp(0.,100.).round())
    });
    let temperature=die_temperature();
    json!({"battery":battery,"cpu":cpu,"ram":ram,"brightness":brightness,"temperature":temperature})
}
#[cfg(target_os="windows")]
pub fn read()->Value{
    let script=r#"$os=Get-CimInstance Win32_OperatingSystem; $cpu=Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average; $b=Get-CimInstance Win32_Battery | Select-Object -First 1; $br=Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction SilentlyContinue | Select-Object -First 1; @{cpu=$cpu.Average;ram=[math]::Round(100*(1-$os.FreePhysicalMemory/$os.TotalVisibleMemorySize));brightness=$br.CurrentBrightness;battery=$(if($b){@{level=$b.EstimatedChargeRemaining;charging=($b.BatteryStatus -in 2,3,6,7,8,9)}})} | ConvertTo-Json -Compress"#;
    command("powershell.exe",&["-NoProfile","-NonInteractive","-Command",script]).and_then(|v|serde_json::from_str(&v).ok()).unwrap_or_else(||json!({}))
}
#[cfg(not(any(target_os="macos",target_os="windows")))]
pub fn read()->Value{json!({})}
#[cfg(test)]
mod tests{use super::*;#[test]fn reads_percent(){assert_eq!(percent(" 44%; discharging"),Some(44.));assert_eq!(percent(" 75.2% idle"),Some(75.));}}
#[cfg(all(test,target_os="macos"))]
#[test]
#[ignore = "requires a live Mac"]
fn reads_live_mac(){
    let m=read();
    assert!(m["cpu"].is_number(),"CPU unavailable");
    assert!(m["ram"].is_number(),"RAM unavailable");
    eprintln!("live local metrics: {m}");
    if cfg!(target_arch="aarch64"){assert!(m["temperature"].is_number(),"Apple Silicon die temperature unavailable");}
}
