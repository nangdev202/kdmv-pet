// Local native playback avoids WebKit's autoplay restrictions. The WAV is written
// into a private temporary file only for playback, then removed.
use std::{fs,io::Write,process::{Command,Stdio},sync::atomic::{AtomicU64,Ordering},time::{Duration,Instant}};
#[derive(Default)]
pub struct NativeVoice { generation: AtomicU64 }
impl NativeVoice{
    pub fn stop(&self){self.generation.fetch_add(1,Ordering::SeqCst);}
    #[cfg(target_os="macos")]
    pub fn play(&self,audio:&[u8],rate:f64,on_start:impl FnOnce())->Result<(),String>{
        use std::os::unix::fs::OpenOptionsExt;
        if audio.len()<44||audio.len()>4*1024*1024||&audio[0..4]!=b"RIFF"||&audio[8..12]!=b"WAVE"||!rate.is_finite(){return Err("Invalid voice clip".into())}
        let id=self.generation.fetch_add(1,Ordering::SeqCst)+1;
        let path=std::env::temp_dir().join(format!("po-voice-{}-{}.wav",std::process::id(),id));
        let result=(||{
            let mut file=fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(&path).map_err(|_|"Unable to prepare local voice")?;
            file.write_all(audio).map_err(|_|"Unable to prepare local voice")?;drop(file);
            if self.generation.load(Ordering::SeqCst)!=id{return Ok(())}
            let mut child=Command::new("/usr/bin/afplay").args(["-r",&rate.clamp(0.5,2.).to_string()]).arg(&path).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|_|"macOS audio player unavailable")?;
            on_start();
            let start=Instant::now();
            loop{
                if self.generation.load(Ordering::SeqCst)!=id{let _=child.kill();let _=child.wait();return Ok(())}
                if start.elapsed()>Duration::from_secs(180){let _=child.kill();let _=child.wait();return Err("Voice playback timed out".into())}
                if let Some(status)=child.try_wait().map_err(|_|"Voice playback failed")?{
                    return if status.success(){Ok(())}else{Err("Voice playback failed".into())};
                }
                std::thread::sleep(Duration::from_millis(25));
            }
        })();
        let _=fs::remove_file(path);
        result
    }
    #[cfg(not(target_os="macos"))]
    pub fn play(&self,_:&[u8],_:f64,_on_start:impl FnOnce())->Result<(),String>{Err("Native voice playback is unavailable on this platform".into())}
}
