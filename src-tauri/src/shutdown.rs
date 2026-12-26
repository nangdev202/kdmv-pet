// A Mac shutdown is available only after a fresh, single-use explicit confirmation.
// This module never uses sudo, force-quit, shell interpolation, or automatic shutdown.
use std::{sync::Mutex,time::{Instant,Duration}};
#[derive(Default)]
pub struct ShutdownApproval(Mutex<Option<Instant>>);
impl ShutdownApproval{
 pub fn arm(&self)->Result<(),String>{*self.0.lock().map_err(|_|"Unavailable")?=Some(Instant::now()+Duration::from_secs(60));Ok(())}
 pub fn cancel(&self){if let Ok(mut guard)=self.0.lock(){*guard=None;}}
 pub fn consume(&self)->bool{self.0.lock().ok().and_then(|mut g|g.take()).is_some_and(|until|Instant::now()<until)}
}
#[tauri::command]
pub fn arm_shutdown(state:tauri::State<'_,ShutdownApproval>)->Result<(),String>{
 #[cfg(target_os="macos")] {state.arm()}
 #[cfg(not(target_os="macos"))] {let _=state;Err("This feature is supported on Mac only.".into())}
}
#[tauri::command]
pub fn cancel_shutdown(state:tauri::State<'_,ShutdownApproval>){state.cancel()}
#[tauri::command]
pub async fn confirm_shutdown(state:tauri::State<'_,ShutdownApproval>)->Result<(),String>{
 if !state.consume(){return Err("Shutdown confirmation expired or was cancelled.".into())}
 #[cfg(target_os="macos")]
 {
   // macOS handles unsaved-document prompts and permission checks. No forced shutdown.
   tauri::async_runtime::spawn_blocking(||{
      let output=std::process::Command::new("/usr/bin/osascript").args(["-e","tell application \"System Events\" to shut down"]).output().map_err(|e|e.to_string())?;
      if output.status.success(){Ok(())}else{Err("macOS did not authorize or complete shutdown.".into())}
   }).await.map_err(|e|e.to_string())?
 }
 #[cfg(not(target_os="macos"))]{Err("This feature is supported on Mac only.".into())}
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn single_use_confirmation_is_required(){
   let guard=ShutdownApproval::default();assert!(!guard.consume());guard.arm().unwrap();assert!(guard.consume());assert!(!guard.consume());guard.arm().unwrap();guard.cancel();assert!(!guard.consume());
 }
}
