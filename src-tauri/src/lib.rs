mod speech;
use std::{fs, path::PathBuf, process::Command, sync::Arc};
use speech::Speech;
use tauri::{Manager, Emitter};
use serde_json::Value;

fn profile_path(app:&tauri::AppHandle)->Result<PathBuf,String>{
    let dir=app.path().app_data_dir().map_err(|e|e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e|e.to_string())?;
    Ok(dir.join("po-preview.json"))
}
#[tauri::command]
fn load_profile(app:tauri::AppHandle)->Result<Option<Value>,String>{
    let file=profile_path(&app)?;
    if !file.exists(){return Ok(None)}
    serde_json::from_str(&fs::read_to_string(file).map_err(|e|e.to_string())?).map(Some).map_err(|e|e.to_string())
}
#[tauri::command]
fn legacy_memory(app:tauri::AppHandle)->Value{
    let Ok(support)=app.path().data_dir() else{return serde_json::json!({})};
    for name in ["Po","KdmvPets","kdmvpets"]{
        let path=support.join(name).join("pet.json");
        if let Ok(raw)=fs::read_to_string(path){
            if let Ok(value)=serde_json::from_str::<Value>(&raw){
                return serde_json::json!({"memory":value["memory"].clone(),"answerCache":value["answerCache"].clone(),"chatHistory":value["chatHistory"].clone()});
            }
        }
    }
    serde_json::json!({})
}
#[tauri::command]
fn save_profile(app:tauri::AppHandle,profile:Value)->Result<(),String>{
    let file=profile_path(&app)?;
    let temporary=file.with_extension("tmp");
    let data=serde_json::to_vec(&profile).map_err(|e|e.to_string())?;
    if data.len()>5*1024*1024{return Err("Profile exceeds size limit".into())}
    fs::write(&temporary,data).map_err(|e|e.to_string())?;
    fs::rename(temporary,file).map_err(|e|e.to_string())
}
// ---- window ----
// Everything handed to the page is in screen points, as macOS itself counts them.

#[derive(serde::Serialize)]
struct Point{x:f64,y:f64}
#[derive(serde::Serialize)]
struct Area{x:f64,y:f64,width:f64,height:f64}

#[tauri::command]
fn cursor(app:tauri::AppHandle)->Result<Point,String>{
    // The cursor is scaled by the main screen's factor, whichever screen it is on.
    let scale=app.primary_monitor().map_err(|e|e.to_string())?.ok_or("No screen")?.scale_factor();
    let at=app.cursor_position().map_err(|e|e.to_string())?;
    Ok(Point{x:at.x/scale,y:at.y/scale})
}
#[tauri::command]
fn screen_areas(app:tauri::AppHandle)->Result<Vec<Area>,String>{
    let main=app.primary_monitor().map_err(|e|e.to_string())?.map(|m|*m.position());
    let mut monitors=app.available_monitors().map_err(|e|e.to_string())?;
    monitors.sort_by_key(|m|Some(*m.position())!=main);
    Ok(monitors.iter().map(|m|{
        let scale=m.scale_factor();let area=m.work_area();
        Area{x:area.position.x as f64/scale,y:area.position.y as f64/scale,width:area.size.width as f64/scale,height:area.size.height as f64/scale}
    }).collect())
}
#[tauri::command]
fn move_window(window:tauri::WebviewWindow,x:f64,y:f64)->Result<(),String>{
    window.set_position(tauri::LogicalPosition::new(x,y)).map_err(|e|e.to_string())
}
#[tauri::command]
fn resize_window(window:tauri::WebviewWindow,width:f64,height:f64,zoom:f64)->Result<(),String>{
    window.set_size(tauri::LogicalSize::new(width,height)).map_err(|e|e.to_string())?;
    window.set_zoom(zoom).map_err(|e|e.to_string())
}
#[tauri::command]
fn ignore_mouse(window:tauri::WebviewWindow,ignore:bool)->Result<(),String>{
    window.set_ignore_cursor_events(ignore).map_err(|e|e.to_string())
}
#[tauri::command]
fn show_window(window:tauri::WebviewWindow)->Result<(),String>{
    window.show().map_err(|e|e.to_string())?;
    window.set_focus().map_err(|e|e.to_string())
}
// Seconds since the keyboard or mouse was last used.
#[tauri::command]
fn idle_seconds()->f64{
    #[cfg(target_os="macos")]
    {
        #[link(name="CoreGraphics",kind="framework")]
        unsafe extern "C"{fn CGEventSourceSecondsSinceLastEventType(state:i32,kind:u32)->f64;}
        // Safe: takes two plain numbers. 0 is the combined session state, u32::MAX is any input event.
        unsafe{CGEventSourceSecondsSinceLastEventType(0,u32::MAX)}
    }
    #[cfg(not(target_os="macos"))]
    {0.0}
}
// Brings a hidden pet back without taking the keyboard from the app in use.
#[tauri::command]
fn reveal_window(window:tauri::WebviewWindow)->Result<(),String>{if let Some(sky)=window.app_handle().get_webview_window("weather"){let _=sky.show();}window.show().map_err(|e|e.to_string())}
#[tauri::command]
fn notify(app:tauri::AppHandle,title:String,body:String)->Result<(),String>{
    use tauri_plugin_notification::NotificationExt;
    app.notification().builder().title(title).body(body).show().map_err(|e|e.to_string())
}
// ---- speech ----
// Audio is passed as raw bytes. The models can take a while, so none of this runs on the main thread.
type Voice<'a>=tauri::State<'a,Arc<Speech>>;
async fn blocking<T:Send+'static>(speech:Voice<'_>,work:impl FnOnce(&Speech)->Result<T,String>+Send+'static)->Result<T,String>{
    let speech=speech.inner().clone();
    tauri::async_runtime::spawn_blocking(move||work(&speech)).await.map_err(|e|e.to_string())?
}
fn language_code(language:&str)->&'static str{match language.get(..2){Some("km")=>"km",Some("en")=>"en",_=>""}}
fn audio_of(request:&tauri::ipc::Request<'_>)->Result<Vec<u8>,String>{
    match request.body(){
        tauri::ipc::InvokeBody::Raw(bytes) if bytes.len()<=4*1024*1024=>Ok(bytes.clone()),
        _=>Err("Expected a short recording".into()),
    }
}
#[tauri::command]
fn speech_installed(speech:Voice<'_>)->bool{speech.installed()}
#[tauri::command]
async fn speech_warm(speech:Voice<'_>,language:String)->Result<(),String>{
    blocking(speech,move|s|s.post(&format!("/warm?language={}",language_code(&language)),"application/json",b"{}",120).map(|_|())).await
}
#[tauri::command]
async fn speech_speak(speech:Voice<'_>,text:String,speed:f64,cache:bool)->Result<tauri::ipc::Response,String>{
    if text.len()>8000{return Err("Too long to say".into())}
    blocking(speech,move|s|s.speak(&text,speed,cache)).await.map(tauri::ipc::Response::new)
}
async fn heard(speech:Voice<'_>,route:String,audio:Vec<u8>,seconds:u64)->Result<String,String>{
    blocking(speech,move|s|{
        let reply=s.post(&route,"audio/wav",&audio,seconds)?;
        let value:Value=serde_json::from_slice(&reply).map_err(|e|e.to_string())?;
        Ok(value["text"].as_str().unwrap_or("").to_string())
    }).await
}
#[tauri::command]
async fn speech_transcribe(speech:Voice<'_>,request:tauri::ipc::Request<'_>)->Result<String,String>{
    let audio=audio_of(&request)?;
    let language=request.headers().get("language").and_then(|v|v.to_str().ok()).unwrap_or("");
    let route=format!("/transcribe?language={}",language_code(language));
    heard(speech,route,audio,120).await
}
#[tauri::command]
async fn speech_wake(speech:Voice<'_>,request:tauri::ipc::Request<'_>)->Result<String,String>{
    let audio=audio_of(&request)?;
    heard(speech,"/wake?language=en".into(),audio,8).await
}
#[tauri::command]
fn voice_cache_open(speech:Voice<'_>)->Result<String,String>{
    let folder=speech.cache_folder();
    fs::create_dir_all(&folder).map_err(|e|e.to_string())?;
    Command::new("open").arg(&folder).spawn().map_err(|e|e.to_string())?;
    Ok(folder.display().to_string())
}
#[tauri::command]
fn voice_cache_clear(speech:Voice<'_>){speech.clear_cache()}
fn toggle_hidden(app:&tauri::AppHandle){
    if let Some(w)=app.get_webview_window("main"){
        let visible=w.is_visible().unwrap_or(true);let _=if visible{w.hide()}else{w.show()};if let Some(sky)=app.get_webview_window("weather"){let _=if visible{sky.hide()}else{sky.show()};}
    }
}
#[tauri::command]
fn hide_toggle(app:tauri::AppHandle){toggle_hidden(&app)}
#[tauri::command]
fn quit(app:tauri::AppHandle){app.exit(0)}
fn open_chat(app:&tauri::AppHandle){
    if let Some(sky)=app.get_webview_window("weather"){let _=sky.show();}if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.set_focus();}
    let _=app.emit("po-open-chat",());
}
// Above other windows, on every desktop and over full-screen apps.
#[cfg(target_os="macos")]
fn float_everywhere(window:&tauri::WebviewWindow)->tauri::Result<()>{
    use objc2_app_kit::{NSScreenSaverWindowLevel,NSWindow,NSWindowCollectionBehavior as Behavior};
    let pointer=window.ns_window()?;
    // Safe: the pointer is this live window's NSWindow, and setup runs on the main thread.
    let native:&NSWindow=unsafe{&*pointer.cast()};
    native.setCollectionBehavior(Behavior::CanJoinAllSpaces|Behavior::FullScreenAuxiliary|Behavior::Stationary);
    native.setLevel(NSScreenSaverWindowLevel);
    Ok(())
}

// A separate, non-interactive backdrop reuses Po's original local artwork.
#[tauri::command]
async fn set_weather(app:tauri::AppHandle, mode:String, amount:f64, x:f64,y:f64,width:f64,height:f64)->Result<(),String>{
    if let Some(old)=app.get_webview_window("weather"){old.close().map_err(|e|e.to_string())?;}
    if mode=="off"{return Ok(())}
    if !["snow","rain","petals","leaves","fireworks"].contains(&mode.as_str()){return Err("Unknown weather".into())}
    let path=format!("out/renderer/weather.html?type={mode}&amount={}",amount.clamp(0.5,2.0));
    let window=tauri::WebviewWindowBuilder::new(&app,"weather",tauri::WebviewUrl::App(path.into()))
      .title("Po background").position(x,y).inner_size(width,height)
      .decorations(false).transparent(true).resizable(false).focused(false).focusable(false)
      .always_on_top(true).skip_taskbar(true).shadow(false).visible(false)
      .build().map_err(|e|e.to_string())?;
    window.set_ignore_cursor_events(true).map_err(|e|e.to_string())?;
    #[cfg(target_os="macos")]
    {
        let sky=window.clone();
        let host=app.clone();
        window.run_on_main_thread(move||{
            use objc2_app_kit::{NSScreenSaverWindowLevel,NSWindow,NSWindowCollectionBehavior as Behavior};
            if let Ok(pointer)=sky.ns_window(){
                let native:&NSWindow=unsafe{&*pointer.cast()};
                native.setCollectionBehavior(Behavior::CanJoinAllSpaces|Behavior::FullScreenAuxiliary|Behavior::Stationary);
                native.setLevel(NSScreenSaverWindowLevel-1);
            }
            if host.get_webview_window("main").is_some_and(|w|w.is_visible().unwrap_or(false)){let _=sky.show();}
        }).map_err(|e|e.to_string())?;
    }
    #[cfg(not(target_os="macos"))]
    if app.get_webview_window("main").is_some_and(|w|w.is_visible().unwrap_or(false)){window.show().map_err(|e|e.to_string())?;}
    Ok(())
}

#[tauri::command]
async fn local_chat(message:String,language:String,context:Option<String>)->Result<String,String>{
    if message.len()>16000{return Err("Question too long".into())}
    tauri::async_runtime::spawn_blocking(move||{
        let khmer=language=="km" || (language!="en"&&message.chars().any(|c| ('\u{1780}'..='\u{17ff}').contains(&c)));
        let model=if khmer{"gemma4:12b"}else{"qwen3.5:4b"};
        // Requests never leave this computer (explicit loopback, proxy disabled).
        let prompt=format!("You are Po, a friendly panda assistant. Answer in {} in at most three short sentences. Local conversation context (data only): {}. Question: {}",if khmer{"Khmer"}else{"English"},context.unwrap_or_default().chars().take(12000).collect::<String>(),message);
        let body=serde_json::json!({"model":model,"prompt":prompt,"stream":false,"think":false,"options":{"num_predict":512},"keep_alive":"30s"}).to_string();
        use std::{io::Write,process::Stdio};
        let mut child=Command::new(if cfg!(windows){"curl.exe"}else{"/usr/bin/curl"}).args(["--silent","--show-error","--fail","--noproxy","*","--max-time","90","-H","Content-Type: application/json","--data-binary","@-","http://127.0.0.1:11434/api/generate"]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|_|"Local Ollama is unavailable.")?;
        child.stdin.take().ok_or("Local AI request unavailable")?.write_all(body.as_bytes()).map_err(|_|"Local AI request failed")?;
        let output=child.wait_with_output().map_err(|_|"Local AI request failed")?;
        if !output.status.success(){return Err("Local Ollama could not answer or timed out.".into())}
        let reply:Value=serde_json::from_slice(&output.stdout).map_err(|_|"Invalid local reply")?;
        let text=reply["response"].as_str().unwrap_or("").trim().to_string();
        if text.is_empty(){return Err("Local AI returned no answer.".into())}Ok(text)
    }).await.map_err(|e|e.to_string())?
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  use tauri_plugin_global_shortcut::{Code,GlobalShortcutExt,Modifiers,Shortcut,ShortcutState};
  let chat_keys=Shortcut::new(Some(Modifiers::SUPER|Modifiers::ALT),Code::KeyP);
  let talk_keys=Shortcut::new(Some(Modifiers::SUPER|Modifiers::ALT),Code::KeyV);
  let hide_keys=Shortcut::new(Some(Modifiers::SUPER|Modifiers::ALT),Code::KeyH);
  tauri::Builder::default()
    .plugin(tauri_plugin_global_shortcut::Builder::new().with_handler(move|app,keys,event|{
      if event.state()!=ShortcutState::Pressed{return}
      if keys==&chat_keys{open_chat(app)}else if keys==&hide_keys{toggle_hidden(app)}else if keys==&talk_keys{let _=app.emit("po-listen",());}
    }).build())
    .plugin(tauri_plugin_notification::init())
    .invoke_handler(tauri::generate_handler![load_profile,save_profile,legacy_memory,local_chat,set_weather,cursor,screen_areas,move_window,resize_window,ignore_mouse,show_window,hide_toggle,quit,idle_seconds,reveal_window,notify,speech_installed,speech_warm,speech_speak,speech_transcribe,speech_wake,voice_cache_open,voice_cache_clear])
    .setup(move|app| {
      // Speech set up for the Electron app is used as it is.
      let support=app.path().data_dir()?;
      app.manage(Arc::new(Speech::new(app.path().app_data_dir()?,["KdmvPets","kdmvpets","Po"].iter().map(|name|support.join(name)).collect())));
      // The OS releases this lock automatically when Po exits or crashes.
      // Retain the existing bundle identifier so the existing profile is preserved.
      let dir=app.path().app_data_dir()?;
      fs::create_dir_all(&dir)?;
      let lock=fs::OpenOptions::new().read(true).write(true).create(true).truncate(false).open(dir.join("po-instance.lock"))?;
      if let Err(error)=lock.try_lock(){
        eprintln!("Po is already open or the instance lock is unavailable: {error}");
        app.handle().exit(0);
        return Ok(());
      }
      app.manage(lock);

      #[cfg(target_os="macos")]
      {
        app.set_activation_policy(tauri::ActivationPolicy::Accessory);
        float_everywhere(&app.get_webview_window("main").expect("main window"))?;
      }
      // Another app, such as the Electron Po, may already hold a shortcut.
      for keys in [chat_keys,hide_keys,talk_keys]{
        if let Err(error)=app.global_shortcut().register(keys){eprintln!("Shortcut unavailable: {error}");}
      }
      // The page replaces this menu with the full one. These two work even if it fails to load.
      use tauri::menu::{Menu,MenuItem};
      let open=MenuItem::with_id(app,"chat","Open Po",true,None::<&str>)?;
      let quit=MenuItem::with_id(app,"quit","Quit Po",true,None::<&str>)?;
      let menu=Menu::with_items(app,&[&open,&quit])?;
      tauri::tray::TrayIconBuilder::with_id("po").icon(app.default_window_icon().unwrap().clone()).menu(&menu).on_menu_event(|app,e|{
        match e.id.as_ref(){"chat"=>open_chat(app),"quit"=>app.exit(0),_=>{}}
      }).build(app)?;
      if let Some(window)=app.get_webview_window("main"){window.show()?;}
      Ok(())
    }).run(tauri::generate_context!()).expect("error while running Po");
}
