// Speech playback.

const voiceIO = (() => {
  let player = null;

  function stopPlaying() {
    player?.finish();
    speechSynthesis.cancel();
  }

  function play(bytes, type = 'audio/wav') {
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

  // The voice built into the system.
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

  return { chime, play, speakLocal, stopPlaying };
})();
