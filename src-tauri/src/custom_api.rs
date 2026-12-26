// User-configured endpoints. This module's request transport is strictly loopback.
// Online settings are validated and persisted separately; no online request is made here.
use serde_json::{Value,json};
use tauri::Url;
use std::{io::Write,path::Path,process::{Command,Stdio}};

pub fn endpoint(mode:&str,base:&str)->Result<String,String>{
    let mut url=Url::parse(base.trim()).map_err(|_|"Invalid Base URL")?;
    if !url.username().is_empty()||url.password().is_some()||url.query().is_some()||url.fragment().is_some(){return Err("Base URL must not contain a key, username, query, or fragment".into())}
    match mode{
        "custom-local"=>{
            if url.scheme()!="http"||!matches!(url.host_str(),Some("localhost"|"127.0.0.1"|"[::1]")){return Err("Local API must use http://127.0.0.1 or localhost".into())}
            if url.host_str()==Some("localhost"){url.set_host(Some("127.0.0.1")).map_err(|_|"Invalid host")?;}
        },
        "custom-online"=>{if url.scheme()!="https"||url.host_str().is_none(){return Err("Online API must use HTTPS".into())}},
        _=>return Err("Unknown custom API type".into())
    }
    let path=url.path().trim_end_matches('/').to_string();
    if !path.ends_with("/chat/completions"){url.set_path(&format!("{path}/chat/completions"));}
    Ok(url.to_string())
}
pub fn validate_model(model:&str)->Result<String,String>{
    let model=model.trim();
    if model.is_empty()||model.len()>200||model.chars().any(char::is_control){return Err("Enter a model name".into())}
    Ok(model.into())
}
pub fn local(folder:&Path,base:&str,model:&str,use_key:bool,message:&str,language:&str)->Result<String,String>{
    if message.len()>16000{return Err("Question too long".into())}
    let url=endpoint("custom-local",base)?;
    let model=validate_model(model)?;
    let key=if use_key{Some(crate::credentials::load(folder,"custom-local")?)}else{None};
    if key.as_ref().is_some_and(|s|s.chars().any(char::is_control)){return Err("Invalid local API key".into())}
    let body=json!({"model":model,"messages":[{"role":"system","content":format!("You are Po, a friendly panda assistant. Answer briefly in {}.",if language=="en"{"English"}else{"Khmer"})},{"role":"user","content":message}],"max_tokens":128,"stream":false}).to_string();
    // All arguments containing the key and text travel through stdin, not process args.
    // The URL is canonical loopback, proxies/redirects are disabled and curlrc is ignored.
    let quote=|s:&str|serde_json::to_string(s).unwrap_or_default();
    let mut config=format!("url = {}\nheader = {}\ndata-binary = {}\n",quote(&url),quote("Content-Type: application/json"),quote(&body));
    if let Some(key)=key{config.push_str(&format!("header = {}\n",quote(&format!("Authorization: Bearer {key}"))));}
    let mut child=Command::new(if cfg!(windows){"curl.exe"}else{"/usr/bin/curl"}).args(["--disable","--silent","--fail","--noproxy","*","--proto","=http","--connect-timeout","2","--max-time","15","--max-redirs","0","--config","-"]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|_|"Local custom API unavailable")?;
    child.stdin.take().ok_or("Local request unavailable")?.write_all(config.as_bytes()).map_err(|_|"Local request failed")?;
    let o=child.wait_with_output().map_err(|_|"Local request failed")?;
    if !o.status.success(){return Err("Local custom API could not answer".into())}
    let v:Value=serde_json::from_slice(&o.stdout).map_err(|_|"Invalid custom API response")?;
    let answer=v["choices"][0]["message"]["content"].as_str().unwrap_or("").trim();
    if answer.is_empty(){return Err("Local custom API returned no answer".into())}
    Ok(answer.into())
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn only_loopback_is_local(){
        assert_eq!(endpoint("custom-local","http://localhost:11434/v1").unwrap(),"http://127.0.0.1:11434/v1/chat/completions");
        assert!(endpoint("custom-local","https://example.com/v1").is_err());
        assert!(endpoint("custom-local","http://127.0.0.1.evil.test/v1").is_err());
        assert!(endpoint("custom-local","http://user:key@127.0.0.1/v1").is_err());
        assert!(endpoint("custom-online","http://example.com/v1").is_err());
        assert!(endpoint("custom-online","https://example.com/v1").is_ok());
    }
}

#[cfg(all(test,target_os="macos"))]
#[test]
fn local_request_uses_only_question(){
    use std::{net::TcpListener,io::{BufRead,BufReader,Read,Write}};
    let listener=TcpListener::bind("127.0.0.1:0").unwrap();
    let port=listener.local_addr().unwrap().port();
    let worker=std::thread::spawn(move||{
        let (mut stream,_)=listener.accept().unwrap();
        let mut reader=BufReader::new(&mut stream);
        let mut first=String::new();reader.read_line(&mut first).unwrap();
        assert!(first.starts_with("POST /v1/chat/completions "));
        let mut length=0;
        loop{let mut line=String::new();reader.read_line(&mut line).unwrap();if line.trim().is_empty(){break}if let Some(v)=line.to_lowercase().strip_prefix("content-length:"){length=v.trim().parse().unwrap();}}
        let mut body=vec![0;length];reader.read_exact(&mut body).unwrap();
        let request:Value=serde_json::from_slice(&body).unwrap();
        assert_eq!(request["model"],"test-model");assert_eq!(request["messages"][1]["content"],"hello from Po");
        assert_eq!(request["messages"].as_array().unwrap().len(),2);
        let body=r#"{"choices":[{"message":{"content":"Local answer"}}]}"#;
        write!(stream,"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",body.len(),body).unwrap();
    });
    assert_eq!(local(std::path::Path::new("."),&format!("http://127.0.0.1:{port}/v1"),"test-model",false,"hello from Po","en").unwrap(),"Local answer");
    worker.join().unwrap();
}
