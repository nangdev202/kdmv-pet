// Microphone recording and speech playback.

const voiceIO = (() => {
  const RATE = 16000;
  const MAX_MS = 30000;
  const QUIET_MS = 1500; // stop this long after the user stops talking
  const NO_SPEECH_MS = 7000;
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
  async function record() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const context = new AudioContext({ sampleRate: RATE });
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
      if (level > LOUD) lastLoud = now;
      const quiet = lastLoud ? now - lastLoud > QUIET_MS : now - started > NO_SPEECH_MS;
      if (quiet || now - started > MAX_MS) stopRecording();
    }, 100);

    const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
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

  function play(bytes, type = 'audio/mpeg') {
    stopPlaying();
    return new Promise((resolve) => {
      const url = URL.createObjectURL(new Blob([bytes], { type }));
      const audio = new Audio(url);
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

  // The free voice built into Windows, used when there is no KiriTTS key.
  function speakLocal(text) {
    stopPlaying();
    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = 1.4;
      utterance.onend = resolve;
      utterance.onerror = resolve;
      speechSynthesis.speak(utterance);
    });
  }

  // Three short rising notes.
  function chime() {
    const context = new AudioContext();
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

  return { chime, record, stopRecording, play, speakLocal, stopPlaying, toWav };
})();
