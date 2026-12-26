// Microphone recording and speech playback.

const voiceIO = (() => {
  const RATE = 16000;
  const MAX_MS = 30000;
  const QUIET_MS = 1500; // stop this long after the user stops talking
  const NO_SPEECH_MS = 12000;
  const LOUD = 0.02;

  let recording = null;
  let player = null;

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

  // Resolves with WAV bytes, or null if nothing was said.
  async function record(onLevel: (level: number) => void = () => {}) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const context = new AudioContext({ sampleRate: RATE });
    void context.resume();
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);

    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const window_ = new Float32Array(analyser.fftSize);
    const started = Date.now();
    let lastLoud = 0;
    const meter = setInterval(() => {
      analyser.getFloatTimeDomainData(window_);
      const level = Math.sqrt(window_.reduce((sum, s) => sum + s * s, 0) / window_.length);
      const now = Date.now();
      onLevel(Math.min(1, level / (LOUD * 6)));
      if (level > LOUD) lastLoud = now;
      const quiet = lastLoud ? now - lastLoud > QUIET_MS : now - started > NO_SPEECH_MS;
      if (quiet || now - started > MAX_MS) stopRecording();
    }, 100);

    const stopped = new Promise<any>((resolve) => { recorder.onstop = resolve; });
    recorder.start();
    recording = recorder;
    try {
      await stopped;
      if (!lastLoud) return null;
      const audio = await context.decodeAudioData(await new Blob(chunks).arrayBuffer());
      return toWav(audio.getChannelData(0));
    } finally {
      clearInterval(meter);
      stream.getTracks().forEach((track) => track.stop());
      context.close();
      recording = null;
    }
  }

  function stopRecording() {
    if (recording?.state === 'recording') recording.stop();
  }

  function stopPlaying() {
    player?.finish();
    speechSynthesis.cancel();
  }

  function play(bytes, type = 'audio/wav', rate = 1) {
    stopPlaying();
    return new Promise<void>((resolve) => {
      const url = URL.createObjectURL(new Blob([bytes], { type }));
      const audio = new Audio(url);
      audio.preservesPitch = false; // so that the rate also gives the voice its character
      audio.playbackRate = rate;
      const finish = () => {
        audio.pause();
        URL.revokeObjectURL(url);
        player = null;
        resolve();
      };
      player = { finish };
      audio.onended = finish;
      audio.onerror = finish;
      audio.play().catch(finish);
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
      utterance.onend = resolve;
      utterance.onerror = resolve;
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
    if (ears) return;
    const mine: any = ears = {};
    try {
      mine.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (error) {
      if (ears === mine) ears = null;
      throw error;
    }
    mine.context = new AudioContext({ sampleRate: RATE });
    void mine.context.resume();
    if (ears !== mine) return release(mine); // switched off while the microphone was opening
    const node = mine.context.createScriptProcessor(2048, 1, 1);
    let before = []; // a little sound from before the voice got loud
    let clip = null;
    let quiet = 0;
    node.onaudioprocess = ({ inputBuffer }) => {
      const part = Float32Array.from(inputBuffer.getChannelData(0));
      const loud = Math.sqrt(part.reduce((sum, s) => sum + s * s, 0) / part.length) > 0.012;
      if (!clip) {
        before = [...before.slice(-3), part];
        if (!loud) return;
        clip = [...before];
        quiet = 0;
        return;
      }
      clip.push(part);
      quiet = loud ? 0 : quiet + part.length;
      const length = clip.length * part.length;
      if (quiet < RATE * 0.38 && length < RATE * 2.7) return;
      const samples = new Float32Array(length);
      clip.forEach((piece, i) => samples.set(piece, i * part.length));
      clip = null;
      before = [];
      onClip(toWav(samples));
    };
    mine.context.createMediaStreamSource(mine.stream).connect(node);
    node.connect(mine.context.destination); // it only runs while connected; it outputs silence
  }

  function release(old) {
    old.stream?.getTracks().forEach((track) => track.stop());
    old.context?.close();
  }

  function stopWake() {
    if (ears) release(ears);
    ears = null;
  }

  return { chime, record, stopRecording, play, speakLocal, stopPlaying, toWav, startWake, stopWake };
})();
