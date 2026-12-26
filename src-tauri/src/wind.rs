// Public weather-model data for the fixed Phnom Penh reference city. No GPS,
// chat messages, accounts or other user data are sent. Cache for offline use.
use std::{fs,path::Path,process::Command,time::{SystemTime,UNIX_EPOCH}};
use serde_json::{json,Value};
const URL:&str="https://api.open-meteo.com/v1/forecast?latitude=11.56&longitude=104.93&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=kmh&timezone=Asia%2FPhnom_Penh&timeformat=unixtime";
const REFRESH_MS:u64=30*60*1000;
fn now()->u64{SystemTime::now().duration_since(UNIX_EPOCH).map(|n|n.as_millis() as u64).unwrap_or(0)}
fn valid(value:&Value)->bool{
    let speed=value["speed"].as_f64();let direction=value["direction"].as_f64();
    speed.is_some_and(|v|v.is_finite()&&(0. ..=300.).contains(&v))&&direction.is_some_and(|v|v.is_finite()&&(0. ..=360.).contains(&v))&&value["observedAt"].is_u64()&&value["fetchedAt"].is_u64()
}
pub fn cached(folder:&Path)->Option<Value>{
    let raw=fs::read(folder.join("wind-phnom-penh.json")).ok()?;
    let record:Value=serde_json::from_slice(&raw).ok()?;
    valid(&record).then_some(record)
}
fn parse(raw:&[u8],fetched_at:u64)->Option<Value>{
    let value:Value=serde_json::from_slice(raw).ok()?;
    let current=&value["current"];
    let result=json!({"speed":current["wind_speed_10m"],"direction":current["wind_direction_10m"],"observedAt":current["time"].as_u64()?.checked_mul(1000)?,"fetchedAt":fetched_at,"source":"Open-Meteo","city":"Phnom Penh"});
    valid(&result).then_some(result)
}
pub fn read(folder:&Path)->Option<Value>{
    let previous=cached(folder);let at=now();
    if let Some(record)=&previous{if at.saturating_sub(record["fetchedAt"].as_u64().unwrap_or(0))<REFRESH_MS{return previous}}
    #[cfg(target_os="macos")] let program="/usr/bin/curl";
    #[cfg(target_os="windows")] let program="curl.exe";
    #[cfg(not(any(target_os="macos",target_os="windows")))] let program="curl";
    let new=Command::new(program).args(["--fail","--silent","--show-error","--max-time","12","--max-filesize","100000","--proto","=https",URL]).output().ok()
      .filter(|o|o.status.success()&&o.stdout.len()<=100000).and_then(|o|parse(&o.stdout,at));
    if let Some(record)=new{
       if fs::create_dir_all(folder).is_ok(){
          let tmp=folder.join("wind-phnom-penh.tmp");
          if let Ok(bytes)=serde_json::to_vec(&record){if fs::write(&tmp,bytes).is_ok(){let _=fs::rename(tmp,folder.join("wind-phnom-penh.json"));}}
       }
       Some(record)
    }else{previous}
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn accepts_wind_model_and_rejects_invalid_reading(){
  let d=parse(br#"{"current":{"time":1798268400,"wind_speed_10m":21.8,"wind_direction_10m":42}}"#,123).unwrap();
  assert_eq!(d["direction"],42);assert_eq!(d["observedAt"],1798268400000u64);
  assert!(parse(br#"{"current":{"time":1,"wind_speed_10m":21,"wind_direction_10m":400}}"#,123).is_none());
 }
}
