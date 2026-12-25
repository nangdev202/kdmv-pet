// Plays the user's own songs one after another. The pet dances, and its mouth follows the sound.

const music = (() => {
  let audio = null;
  let context = null;
  let timer = null;
  let names = [];
  let at = 0;
  let turn = 0; // a newer request replaces an older one

  // How open the mouth is, 0 to 1, from the loudness where singing voices are.
  function follow(analyser) {
    const bins = new Uint8Array(analyser.frequencyBinCount);
    const hz = analyser.context.sampleRate / analyser.fftSize;
    const [from, to] = [Math.floor(300 / hz), Math.ceil(3000 / hz)];
    let low = 0;
    let high = 1;
    return () => {
      analyser.getByteFrequencyData(bins);
      let sum = 0;
      for (let i = from; i < to; i++) sum += bins[i];
      const level = sum / (to - from);
      // Measured against the quietest and loudest of the last moments, so any song moves it.
      low = Math.min(level, low + 1.4);
      high = Math.max(level, high - 1.4);
      // Bent, so it closes between words and only the loud moments open it wide.
      return high - low < 8 ? 0 : ((level - low) / (high - low)) ** 1.4;
    };
  }

  function release() {
    clearInterval(timer);
    if (audio) {
      audio.pause();
      URL.revokeObjectURL(audio.src);
    }
    context?.close();
    audio = context = null;
    window.petMouth = 0;
  }

  function stop() {
    turn++;
    const was = audio !== null;
    release();
    if (was) onChange(null);
  }

  async function play(index) {
    const mine = ++turn;
    release();
    names = await window.pet.musicList();
    if (mine !== turn) return;
    if (!names.length || index >= names.length) return onChange(null);
    at = Math.max(0, index);
    const bytes = await window.pet.musicTrack(names[at]);
    if (mine !== turn) return;
    if (!bytes) return play(at + 1);
    audio = new Audio(URL.createObjectURL(new Blob([bytes])));
    context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.2;
    context.createMediaElementSource(audio).connect(analyser).connect(context.destination);
    const level = follow(analyser);
    timer = setInterval(() => { window.petMouth = audio.paused ? 0 : level(); onLevel(window.petMouth); }, 70);
    audio.addEventListener('ended', () => play(at + 1));
    // A file that cannot be played is passed over.
    try {
      await audio.play();
    } catch (error) {
      console.warn(names[at], error.message);
      if (mine === turn) play(at + 1);
      return;
    }
    onChange(names[at].replace(/\.\w+$/, ''), at, names.length);
  }

  let onChange = () => {};
  let onLevel = () => {};

  return {
    play,
    stop,
    next: () => play(at + 1),
    pause: () => audio?.pause(),
    resume: () => audio?.play(),
    volume: (v) => { if (audio) audio.volume = v; },
    playing: () => audio !== null,
    watch: (change, level) => { onChange = change; onLevel = level; },
  };
})();
