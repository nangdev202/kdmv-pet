// Microphone recording and speech playback.

const voiceIO = (() => {
  const RATE = 16000;
  const MAX_MS = 30000;
  const QUIET_MS = 1100; // stop this long after the user stops talking
  const NO_SPEECH_MS = 12000;
  const LOUD = 0.02;

  let recording = null;
  let recordingId = 0;
  let prepared: {stream:MediaStream;context:AudioContext;node:ScriptProcessorNode;source:MediaStreamAudioSourceNode}|null=null;
  let player = null;
  let playbackId = 0;
  let nativeStop:Promise<any>=Promise.resolve();
  let lipFrame=0,lipStart:(()=>void)|null=null;
  function mouthLevel(level:number){window.poSpeechMouth=level;document.getElementById('status')?.style.setProperty('--speech-level',String(level));}
  function clearLip(){cancelAnimationFrame(lipFrame);lipFrame=0;lipStart=null;mouthLevel(0);}
  function followLip(profile:any,clock:()=>number,id:number){
    clearLip();
    const loop=()=>{if(id!==playbackId){clearLip();return;}mouthLevel(window.poLipSync.sample(profile,clock()));lipFrame=requestAnimationFrame(loop);};
    lipFrame=requestAnimationFrame(loop);
  }
  // Native playback sends a start event only after afplay actually starts.
  window.pet?.on('native-voice-start',token=>{if(token===playbackId)lipStart?.();});

  function toWav(samples) {
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, RATE, true);
    view.setUint32(28, RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
    return new Uint8Array(view.buffer);
  }

  // WebKit's MediaRecorder containers differ across platforms. Capture PCM directly,
  // resample the actual AudioContext rate and send a standard mono WAV to local ASR.
  function resample(samples: Float32Array, sourceRate: number): Float32Array {
    if (sourceRate === RATE) return samples;
    const out = new Float32Array(Math.floor(samples.length * RATE / sourceRate));
    for (let i = 0; i < out.length; i++) {
      const at = i * sourceRate / RATE;
      const j = Math.floor(at), fraction = at - j;
      out[i] = samples[j] * (1 - fraction) + (samples[Math.min(j + 1, samples.length - 1)] || 0) * fraction;
    }
    return out;
  }

  // Unlock the audio context directly from the click; WebKit may otherwise stall
  // after a microphone permission prompt or an asynchronous wake-word callback.
  async function resumeAudio(context:AudioContext){
    if(context.state==='running')return;
    let timer:ReturnType<typeof setTimeout>;
    try{await Promise.race([context.resume(),new Promise<void>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Microphone audio did not start; click the mic again.')),5000);})]);}
    finally{clearTimeout(timer);}
  }

  async function record(onLevel: (level: number) => void = () => {}, noSpeechMs=NO_SPEECH_MS) {
    const id = ++recordingId;
    // Reuse the wake listener's live audio stream and processor. No second
    // permission/device startup after the acknowledgement is spoken.
    const warm=prepared;prepared=null;
    const context = warm?.context||new AudioContext();
    const unlocked=resumeAudio(context).catch(()=>{});
    let stream:MediaStream=warm?.stream;

    let timer: ReturnType<typeof setTimeout>;
    try {
      if(!stream)stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if (id !== recordingId) return null;
      await unlocked;await resumeAudio(context);
      if (id !== recordingId) return null;
      const processor = warm?.node||context.createScriptProcessor(2048, 1, 1);
      const pieces: Float32Array[] = [];
      let count = 0, lastLoud = 0;
      const started = Date.now();
      const stopped = new Promise<void>((resolve) => {
        recording = { stop: resolve };
        timer = setTimeout(resolve, MAX_MS);
        processor.onaudioprocess = ({inputBuffer}) => {
          const part = Float32Array.from(inputBuffer.getChannelData(0));
          pieces.push(part); count += part.length;
          const level = Math.sqrt(part.reduce((sum,s) => sum+s*s,0)/part.length);
          const now = Date.now();
          onLevel(Math.min(1, level/(LOUD*6)));
          if (level > 0.008) lastLoud = now;
          if (lastLoud ? now-lastLoud > QUIET_MS : now-started > noSpeechMs) resolve();
        };
      });
      if(!warm){context.createMediaStreamSource(stream).connect(processor);processor.connect(context.destination);}
      await stopped;
      processor.disconnect();
      if (id !== recordingId || !lastLoud || !count) return null;
      const samples = new Float32Array(count);
      let offset=0; for (const part of pieces) { samples.set(part,offset); offset+=part.length; }
      return toWav(resample(samples,context.sampleRate));
    } finally {
      clearTimeout(timer);
      stream?.getTracks().forEach(track=>track.stop());
      if(warm){warm.node.onaudioprocess=null;warm.source.disconnect();}
      if (context) void context.close();
      if (id === recordingId) recording=null;
    }
  }

  function stopRecording() { recording?.stop(); }
  function cancelRecording() { recordingId++; recording?.stop(); recording = null; discardPrepared(); }

  function stopPlaying() {
    playbackId++;
    clearLip();
    player?.finish();
    const stop=(window.pet as any)?.stopNativeVoice;
    if(stop)nativeStop=Promise.resolve(stop()).catch(()=>{});
    speechSynthesis.cancel();
  }

  // Normalize quiet voice clips only, never music or the Mac's output volume.
  function clearerVoice(bytes:Uint8Array):Uint8Array{
    if(bytes.length<44)return bytes;
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(view.getUint32(0)!==0x52494646||view.getUint32(8)!==0x57415645)return bytes;
    let at=12,pcm=false,data=-1,length=0;
    while(at+8<=bytes.length){
      const tag=view.getUint32(at),n=view.getUint32(at+4,true);
      if(n>bytes.length-at-8)break;
      if(tag===0x666d7420&&n>=16)pcm=view.getUint16(at+8,true)===1&&view.getUint16(at+22,true)===16;
      if(tag===0x64617461){data=at+8;length=n;break;}
      at+=8+n+(n%2);
    }
    if(!pcm||data<0||length<2)return bytes;
    let peak=0,sum=0,count=0;
    for(let i=data;i+1<data+length;i+=2){const x=view.getInt16(i,true)/32768;peak=Math.max(peak,Math.abs(x));sum+=x*x;count++;}
    const rms=Math.sqrt(sum/count);
    const gain=Math.min(3,0.89/Math.max(peak,0.001),0.13/Math.max(rms,0.001));
    if(gain<=1.03)return bytes;
    const copy=bytes.slice(),out=new DataView(copy.buffer);
    for(let i=data;i+1<data+length;i+=2)out.setInt16(i,Math.round(view.getInt16(i,true)*gain),true);
    return copy;
  }

  async function play(bytes, type = 'audio/wav', rate = 1) {
    stopPlaying();
    const id=playbackId;
    const samples=type==='audio/wav'?clearerVoice(bytes):bytes;
    const profile=type==='audio/wav'?window.poLipSync.analyze(samples):null;
    const native=(window.pet as any)?.playNativeVoice;
    if(type==='audio/wav' && native && navigator.platform.startsWith('Mac')){
      await nativeStop;
      if(id!==playbackId)return;
      lipStart=()=>{const started=performance.now();followLip(profile,()=>(performance.now()-started)/1000*rate,id);};
      try{await native(samples,rate,id);return;}catch(error){if(id!==playbackId)return;console.warn('Native voice playback failed, using WebKit',error);}finally{if(id===playbackId)clearLip();}
    }
    if(id!==playbackId)return;
    return new Promise<void>((resolve, reject) => {
      const url = URL.createObjectURL(new Blob([samples], { type }));
      const audio = new Audio(url);
      audio.preservesPitch = false; // so that the rate also gives the voice its character
      audio.playbackRate = rate;
      const finish = () => {
        if(id===playbackId)clearLip();
        audio.pause();
        URL.revokeObjectURL(url);
        player = null;
        resolve();
      };
      player = { finish };
      audio.onplaying=()=>{if(id===playbackId)followLip(profile,()=>audio.currentTime,id);};
      audio.onended = finish;
      audio.onerror = () => { reject(new Error("Audio could not play")); finish(); };
      audio.play().catch(error => { reject(error); finish(); });
    });
  }

  // The voice built into the system.
  function speakLocal(text, { rate = 1, pitch = 1.4, voice = '' } = {}) {
    stopPlaying();
    return new Promise<any>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = pitch;
      const chosen = speechSynthesis.getVoices().find((v) => v.name === voice);
      if (chosen) utterance.voice = chosen;
      utterance.rate = rate;
      const id=playbackId;let wordTimer:ReturnType<typeof setTimeout>;
      const pulse=()=>{if(id!==playbackId)return;mouthLevel(.55);clearTimeout(wordTimer);wordTimer=setTimeout(()=>{if(id===playbackId)mouthLevel(0);},160);};
      const finish=()=>{clearTimeout(wordTimer);if(id===playbackId)clearLip();resolve(undefined);};
      player={finish};utterance.onstart=pulse;utterance.onboundary=pulse;
      utterance.onend=finish;utterance.onerror=finish;
      speechSynthesis.speak(utterance);
    });
  }

  // Three short rising notes.
  function chime() {
    const context = new AudioContext();
    void context.resume();
    [660, 880, 1100].forEach((frequency, i) => {
      const at = context.currentTime + i * 0.16;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.18, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
      tone.connect(volume).connect(context.destination);
      tone.start(at);
      tone.stop(at + 0.25);
    });
    setTimeout(() => context.close(), 1000);
  }

  // Keeps the microphone open and hands over each short stretch of speech, for the wake words.
  let ears = null;

  async function startWake(onClip) {
    if (ears || prepared) return;
    const mine: any = ears = {};
    try {
      mine.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (error) {
      if (ears === mine) ears = null;
      throw error;
    }
    mine.context = new AudioContext();
    try{await resumeAudio(mine.context);}catch(error){if(ears===mine)ears=null;release(mine);throw error;}
    if (ears !== mine) return release(mine); // switched off while the microphone was opening
    const node = mine.node = mine.context.createScriptProcessor(2048, 1, 1);
    let before = []; // a little sound from before the voice got loud
    let clip = null;
    let quiet = 0;
    node.onaudioprocess = ({ inputBuffer }) => {
      const part = Float32Array.from(inputBuffer.getChannelData(0));
      const loud = Math.sqrt(part.reduce((sum, s) => sum + s * s, 0) / part.length) > 0.008;
      if (!clip) {
        before = [...before.slice(-6), part];
        if (!loud) return;
        clip = [...before];
        quiet = 0;
        return;
      }
      clip.push(part);
      quiet = loud ? 0 : quiet + part.length;
      const length = clip.length * part.length;
      if (quiet < mine.context.sampleRate * 0.5 && length < mine.context.sampleRate * 5) return;
      const samples = new Float32Array(length);
      clip.forEach((piece, i) => samples.set(piece, i * part.length));
      clip = null;
      before = [];
      onClip(toWav(resample(samples,mine.context.sampleRate)));
    };
    mine.source=mine.context.createMediaStreamSource(mine.stream);mine.source.connect(node);
    node.connect(mine.context.destination); // it only runs while connected; it outputs silence
  }

  function release(old) {
    if(old.node){old.node.onaudioprocess=null;old.node.disconnect();}
    old.source?.disconnect();
    old.stream?.getTracks().forEach((track) => track.stop());
    old.context?.close();
  }

  // Transfer the already-running microphone from wake detection to the
  // next user recording. During Po's greeting, frames are neither collected
  // nor transcribed, so it will not mistake its own voice for a command.
  function prepareWakeRecording(){
    if(prepared)return true;
    if(!ears?.stream||!ears?.node||!ears?.source||ears.context?.state!=='running')return false;
    const ready=ears;ears=null;ready.node.onaudioprocess=null;prepared=ready;
    return true;
  }
  async function prepareFollowupRecording(){
    if(prepareWakeRecording())return true;
    const id=recordingId;stopWake();const context=new AudioContext();
    let stream:MediaStream;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      await resumeAudio(context);
      if(id!==recordingId){release({stream,context});return false;}
      const node=context.createScriptProcessor(2048,1,1),source=context.createMediaStreamSource(stream);
      source.connect(node);node.connect(context.destination);
      prepared={stream,context,node,source};return true;
    }catch(error){release({stream,context});return false;}
  }
  function discardPrepared(){if(prepared){release(prepared);prepared=null;}}

  function stopWake() {
    if (ears) release(ears);
    ears = null;
  }

  return { chime, record, stopRecording, cancelRecording, play, speakLocal, stopPlaying, toWav, startWake, stopWake, prepareWakeRecording, prepareFollowupRecording, discardPrepared };
})();
