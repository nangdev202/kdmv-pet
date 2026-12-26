// Runs voice/local_speech_server.py, which hears and speaks on this computer, and talks to it.
use std::{fs, io::{BufRead, BufReader, Read, Write}, net::TcpStream, path::{Path, PathBuf}, process::{Child, Command, Stdio}, sync::Mutex, time::Duration};

const SERVER: &str = include_str!("../../voice/local_speech_server.py");
const CACHE_LIMIT: u64 = 12 * 1024 * 1024;
const MAX_CLIP: usize = 512 * 1024;

struct Running { child: Child, port: u16, token: String }

pub struct Speech { folder: PathBuf, others: Vec<PathBuf>, running: Mutex<Option<Running>> }

impl Speech {
    /// `folder` is this app's data folder. `others` may hold a speech setup made for the Electron app.
    pub fn new(folder: PathBuf, others: Vec<PathBuf>) -> Self { Speech { folder, others, running: Mutex::new(None) } }

    fn python(&self) -> Option<PathBuf> {
        std::iter::once(&self.folder).chain(&self.others).map(|f| f.join("speech/venv/bin/python")).find(|p| p.exists())
    }
    pub fn installed(&self) -> bool { self.python().is_some() }

    fn start(&self) -> Result<(u16, String), String> {
        let mut running = self.running.lock().map_err(|e| e.to_string())?;
        if let Some(server) = running.as_mut() {
            if matches!(server.child.try_wait(), Ok(None)) { return Ok((server.port, server.token.clone())) }
        }
        let python = self.python().ok_or("Local speech is not set up on this computer.")?;
        fs::create_dir_all(&self.folder).map_err(|e| e.to_string())?;
        let script = self.folder.join("speech_server.py");
        fs::write(&script, SERVER).map_err(|e| e.to_string())?;
        let log = fs::File::create(self.folder.join("speech.log")).map_err(|e| e.to_string())?;
        let mut random = [0u8; 24];
        fs::File::open("/dev/urandom").and_then(|mut f| f.read_exact(&mut random)).map_err(|e| e.to_string())?;
        let token: String = random.iter().map(|b| format!("{b:02x}")).collect();
        // The server stops when its stdin closes, which happens however the app ends.
        let mut child = Command::new(python).arg("-u").arg(&script)
            .env("PET_SPEECH_TOKEN", &token).env("PYTHONUTF8", "1")
            .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(log)
            .spawn().map_err(|e| e.to_string())?;
        let mut lines = BufReader::new(child.stdout.take().ok_or("No output")?).lines();
        let port = lines.by_ref().map_while(Result::ok).find_map(|line| line.strip_prefix("READY ").and_then(|p| p.trim().parse().ok()));
        let Some(port) = port else {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Local speech stopped; see speech.log in the app's data folder.".into());
        };
        // Keep reading so the server is never blocked on a full pipe.
        std::thread::spawn(move || for _ in lines {});
        *running = Some(Running { child, port, token: token.clone() });
        Ok((port, token))
    }

    pub fn post(&self, route: &str, kind: &str, body: &[u8], seconds: u64) -> Result<Vec<u8>, String> {
        let (port, token) = self.start()?;
        let fail = |e: std::io::Error| format!("Local speech: {e}");
        let mut stream = TcpStream::connect(("127.0.0.1", port)).map_err(fail)?;
        stream.set_read_timeout(Some(Duration::from_secs(seconds))).map_err(fail)?;
        write!(stream, "POST {route} HTTP/1.0\r\nContent-Type: {kind}\r\nX-Token: {token}\r\nContent-Length: {}\r\n\r\n", body.len()).map_err(fail)?;
        stream.write_all(body).map_err(fail)?;
        let mut reply = Vec::new();
        stream.read_to_end(&mut reply).map_err(fail)?;
        let split = reply.windows(4).position(|w| w == b"\r\n\r\n").ok_or("Local speech gave no reply")?;
        let status = String::from_utf8_lossy(&reply[..split]).split_whitespace().nth(1).unwrap_or("").to_string();
        if status != "200" { return Err(format!("Local speech {status}")) }
        Ok(reply.split_off(split + 4))
    }

    /// Fixed lines are spoken once and then played from disk.
    pub fn speak(&self, text: &str, speed: f64, cache: bool) -> Result<Vec<u8>, String> {
        let file = (cache && cacheable(text)).then(|| self.cache_folder().join(format!("{:016x}.wav", key(text, speed))));
        if let Some(bytes) = file.as_ref().and_then(|f| fs::read(f).ok()) { return Ok(bytes) }
        let body = serde_json::json!({ "text": text, "speed": speed }).to_string();
        let bytes = self.post("/speak", "application/json", body.as_bytes(), 120)?;
        if let Some(file) = file.filter(|_| bytes.len() <= MAX_CLIP) {
            if fs::create_dir_all(self.cache_folder()).and_then(|_| fs::write(file, &bytes)).is_ok() { trim(&self.cache_folder(), CACHE_LIMIT) }
        }
        Ok(bytes)
    }

    pub fn cache_folder(&self) -> PathBuf { self.folder.join("voice-cache") }
    pub fn clear_cache(&self) { trim(&self.cache_folder(), 0) }
}

// Anything with figures or secrets in it changes often or should not be left on disk.
fn cacheable(text: &str) -> bool {
    let lower = text.to_lowercase();
    !text.is_empty() && text.chars().count() <= 220
        && !text.chars().any(|c| c.is_ascii_digit() || ('០'..='៩').contains(&c))
        && !["password", "api key", "api_key", "ពាក្យសម្ងាត់"].iter().any(|w| lower.contains(w))
}

// FNV-1a: the same line keeps the same file name between runs.
fn key(text: &str, speed: f64) -> u64 {
    format!("{speed}:{text}").bytes().fold(0xcbf29ce484222325, |hash, byte| (hash ^ byte as u64).wrapping_mul(0x100000001b3))
}

// Deletes the oldest clips until what is left fits.
fn trim(folder: &Path, limit: u64) {
    let Ok(entries) = fs::read_dir(folder) else { return };
    let mut clips: Vec<_> = entries.flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "wav"))
        .filter_map(|e| e.metadata().ok().map(|m| (m.modified().ok(), m.len(), e.path())))
        .collect();
    clips.sort();
    let mut total: u64 = clips.iter().map(|c| c.1).sum();
    for (_, size, path) in clips {
        if total <= limit { break }
        if fs::remove_file(path).is_ok() { total -= size }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_fixed_lines_are_kept() {
        assert!(cacheable("បាទ ខ្ញុំស្តាប់។"));
        assert!(!cacheable("ម៉ោង 5"));
        assert!(!cacheable("Your password is here"));
        assert_eq!(key("a", 1.0), key("a", 1.0));
        assert_ne!(key("a", 1.0), key("a", 1.2));
    }

    // Uses the real models: cargo test -- --ignored. PO_WAKE_WAV is a 16 kHz mono clip saying "Hey Po".
    #[test]
    #[ignore]
    fn speaks_and_hears_with_the_local_models() {
        let support = PathBuf::from(std::env::var("HOME").unwrap()).join("Library/Application Support");
        let folder = std::env::temp_dir().join("po-speech-test");
        let speech = Speech::new(folder, vec![support.join("KdmvPets")]);
        let spoken = speech.speak("សួស្តី", 1.0, false).unwrap();
        assert!(spoken.starts_with(b"RIFF"));
        let heard = speech.post("/transcribe?language=km", "audio/wav", &spoken, 120).unwrap();
        println!("khmer: {}", String::from_utf8_lossy(&heard));
        let wake = fs::read(std::env::var("PO_WAKE_WAV").unwrap()).unwrap();
        let heard = speech.post("/wake?language=en", "audio/wav", &wake, 60).unwrap();
        println!("wake: {}", String::from_utf8_lossy(&heard));
    }
}
