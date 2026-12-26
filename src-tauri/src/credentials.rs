// OS-protected credentials, not stored in the profile/chat or returned to the webview.
use std::path::Path;
const ACCOUNT:&str="Po";
fn valid(service:&str)->Result<String,String>{
    match service {"gemini"|"openai"|"openrouter"|"custom-local"|"custom-online"=>Ok(format!("com.kdmv.po.api.{service}")),_=>Err("Unknown API provider".into())}
}
#[cfg(target_os="macos")]
mod platform {
    use std::{ffi::c_void,ptr::{null,null_mut}};
    #[link(name="Security",kind="framework")]
    unsafe extern "C" {
        fn SecKeychainFindGenericPassword(keychain:*const c_void,service_len:u32,service:*const u8,account_len:u32,account:*const u8,password_len:*mut u32,password:*mut *mut c_void,item:*mut *mut c_void)->i32;
        fn SecKeychainAddGenericPassword(keychain:*const c_void,service_len:u32,service:*const u8,account_len:u32,account:*const u8,password_len:u32,password:*const u8,item:*mut *mut c_void)->i32;
        fn SecKeychainItemFreeContent(attrs:*const c_void,data:*mut c_void)->i32;
        fn SecKeychainItemModifyAttributesAndData(item:*mut c_void,attrs:*const c_void,length:u32,data:*const u8)->i32;
    }
    #[link(name="CoreFoundation",kind="framework")]
    unsafe extern "C" {fn CFRelease(item:*const c_void);}
    fn find(service:&str)->(i32,*mut c_void){
        let mut item=null_mut();
        let account=super::ACCOUNT;
        let code=unsafe{SecKeychainFindGenericPassword(null(),service.len() as u32,service.as_ptr(),account.len() as u32,account.as_ptr(),null_mut(),null_mut(),&mut item)};
        (code,item)
    }
    pub fn exists(_: &std::path::Path,service:&str)->Result<bool,String>{
        let (status,item)=find(service);if !item.is_null(){unsafe{CFRelease(item)}}
        match status{0=>Ok(true),-25300=>Ok(false),n=>Err(format!("Keychain is unavailable ({n})"))}
    }
    // Used solely inside the selected local API transport, never returned to UI.
    pub fn load(_: &std::path::Path,service:&str)->Result<String,String>{
        let mut length=0u32;let mut ptr=null_mut();
        let code=unsafe{SecKeychainFindGenericPassword(null(),service.len() as u32,service.as_ptr(),super::ACCOUNT.len() as u32,super::ACCOUNT.as_ptr(),&mut length,&mut ptr,null_mut())};
        if code!=0||ptr.is_null(){return Err(format!("Keychain could not read the saved key ({code})"))}
        let value=unsafe{String::from_utf8(std::slice::from_raw_parts(ptr.cast::<u8>(),length as usize).to_vec())};
        unsafe{SecKeychainItemFreeContent(null(),ptr);}
        value.map_err(|_|"Invalid stored key".into())
    }
    pub fn save(_: &std::path::Path,service:&str,key:&str)->Result<(),String>{
        let (status,item)=find(service);
        let code=match status{
            0 if !item.is_null()=>unsafe{SecKeychainItemModifyAttributesAndData(item,null(),key.len() as u32,key.as_ptr())},
            -25300=>unsafe{SecKeychainAddGenericPassword(null(),service.len() as u32,service.as_ptr(),super::ACCOUNT.len() as u32,super::ACCOUNT.as_ptr(),key.len() as u32,key.as_ptr(),null_mut())},
            n=>n
        };
        if !item.is_null(){unsafe{CFRelease(item)}}
        if code==0{Ok(())}else{Err(format!("Keychain could not save the key ({code})"))}
    }
}
#[cfg(target_os="windows")]
mod platform{
    use std::{fs,io::Write,path::Path,process::{Command,Stdio}};
    fn file(folder:&Path,service:&str)->std::path::PathBuf{folder.join("credentials").join(format!("{service}.dpapi"))}
    pub fn exists(folder:&Path,service:&str)->Result<bool,String>{Ok(file(folder,service).is_file())}
    pub fn load(folder:&Path,service:&str)->Result<String,String>{
        let encrypted=fs::read(file(folder,service)).map_err(|_|"No saved key")?;
        let mut child=Command::new("powershell.exe").args(["-NoProfile","-NonInteractive","-Command","$s=ConvertTo-SecureString ([Console]::In.ReadToEnd().Trim()); [Console]::Write(([Net.NetworkCredential]::new('', $s)).Password)"]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|_|"Cannot read protected key")?;
        child.stdin.take().ok_or("Cannot read key")?.write_all(&encrypted).map_err(|_|"Cannot read key")?;
        let result=child.wait_with_output().map_err(|_|"Cannot read protected key")?;
        if !result.status.success(){return Err("Credential unavailable".into())}
        String::from_utf8(result.stdout).map_err(|_|"Invalid stored key".into())
    }
    pub fn save(folder:&Path,service:&str,key:&str)->Result<(),String>{
        let path=file(folder,service);
        fs::create_dir_all(path.parent().unwrap()).map_err(|_|"Cannot create credential folder")?;
        let mut child=Command::new("powershell.exe").args(["-NoProfile","-NonInteractive","-Command","$s=[Console]::In.ReadToEnd(); ConvertFrom-SecureString (ConvertTo-SecureString $s -AsPlainText -Force)"]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|_|"Cannot start Windows credential protection")?;
        child.stdin.take().ok_or("Cannot protect key")?.write_all(key.as_bytes()).map_err(|_|"Cannot protect key")?;
        let result=child.wait_with_output().map_err(|_|"Cannot protect key")?;
        if !result.status.success()||result.stdout.is_empty(){return Err("Windows credential protection failed".into())}
        fs::write(path,result.stdout).map_err(|_|"Cannot save protected key".into())
    }
}
#[cfg(not(any(target_os="macos",target_os="windows")))]
mod platform {
    pub fn exists(_: &std::path::Path,_:&str)->Result<bool,String>{Ok(false)}
    pub fn load(_: &std::path::Path,_:&str)->Result<String,String>{Err("No stored key".into())}
    pub fn save(_: &std::path::Path,_:&str,_:&str)->Result<(),String>{Err("No credential store on this platform".into())}
}
pub fn save(folder:&Path,service:&str,key:&str)->Result<(),String>{
    let service=valid(service)?;
    let key=key.trim();
    if key.is_empty()||key.len()>4096||key.chars().any(char::is_control){return Err("Enter a valid API key".into())}
    platform::save(folder,&service,key)
}
pub fn exists(folder:&Path,service:&str)->Result<bool,String>{platform::exists(folder,&valid(service)?)}

pub fn load(folder:&Path,service:&str)->Result<String,String>{platform::load(folder,&valid(service)?)}
