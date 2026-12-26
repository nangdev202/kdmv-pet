// Little synthesized sounds for playing with the pet. No audio files needed.

const sfx = (() => {
  // Each note: [start, length, pitch, end pitch, wave, loudness, wobble]. Times are in seconds, pitches in Hz.
  const boing = (at, pitch = 220) => [at, 0.22, pitch, pitch * 2.4, 'sine', 0.2, 18];
  const melody = (pitches, gap, length = gap * 1.4, wave = 'triangle') =>
    pitches.map((pitch, i) => [i * gap, length, pitch, pitch, wave, 0.14]);

  const SOUNDS: Record<string, any[]> = {
    pet: [[0, 0.14, 620, 880, 'sine', 0.14], [0.13, 0.22, 880, 1040, 'sine', 0.13, 14]],
    love: melody([784, 988, 1319], 0.1, 0.22, 'sine'),
    shy: [[0, 0.4, 900, 640, 'sine', 0.13, 11]],
    eat: [0, 0.2, 0.4].map((at) => [at, 0.09, 260, 110, 'square', 0.09]),
    play: [boing(0), boing(0.24, 300), [0.5, 0.2, 990, 1320, 'triangle', 0.13]],
    water: [0, 0.16, 0.32].map((at, i) => [at, 0.11, 420 + i * 90, 1100 + i * 120, 'sine', 0.16]),
    pickup: [[0, 0.2, 300, 900, 'triangle', 0.14]],
    land: [[0, 0.13, 170, 55, 'sine', 0.3], boing(0.1, 180)],
    dizzy: [[0, 1.1, 620, 240, 'sine', 0.15, 9]],
    jumping: [boing(0), boing(0.6, 250), boing(1.2, 280)],
    spinning: [[0, 0.6, 250, 1400, 'sine', 0.13, 16]],
    dancing: melody([523, 659, 784, 659, 880, 784, 1047], 0.15),
    excited: melody([523, 659, 784, 1047], 0.08),
    wink: [[0, 0.3, 1568, 1568, 'sine', 0.11], [0.07, 0.35, 2093, 2093, 'sine', 0.09]],
    yawning: [[0, 0.5, 300, 520, 'triangle', 0.11], [0.5, 0.9, 520, 180, 'triangle', 0.11, 5]],
    stretching: [[0, 1, 220, 520, 'triangle', 0.11, 7]],
    curious: [[0, 0.14, 500, 500, 'triangle', 0.13], [0.18, 0.24, 620, 940, 'triangle', 0.14]],
    butterfly: melody([1319, 1760, 1568, 2093, 1760, 2349], 0.16, 0.18, 'sine'),
    ball: [0, 0.45, 0.82, 1.1, 1.3].map((at, i) => [at, 0.12, 240 + i * 25, 90, 'sine', 0.24 - i * 0.035]),
    crying: [0, 0.55].map((at) => [at, 0.45, 760, 420, 'sine', 0.13, 8]),
    proud: melody([523, 784, 1047], 0.14, 0.3),
    laughing: [0, 0.16, 0.32, 0.48].map((at, i) => [at, 0.11, 700 - i * 40, 950 - i * 40, 'triangle', 0.13]),
    scared: [[0, 0.5, 700, 1300, 'sine', 0.13, 22]],
    confused: [[0, 0.22, 500, 380, 'triangle', 0.13], [0.26, 0.3, 380, 620, 'triangle', 0.13]],
    bored: [[0, 0.8, 420, 200, 'sine', 0.11]],
    celebrating: melody([659, 784, 988, 1319, 988, 1319], 0.09),
    win: melody([523, 659, 784, 1047, 784, 1047], 0.11),
    lose: melody([392, 370, 349, 262], 0.2),
    draw: melody([523, 523], 0.18, 0.14),
    open: [[0, 0.09, 420, 840, 'sine', 0.13]],
    close: [[0, 0.09, 700, 350, 'sine', 0.11]],
  };

  // Schedules one sound on an audio context. Pitch shifts slightly so repeats don't feel mechanical.
  function schedule(context, name, shift = 0.95 + Math.random() * 0.1) {
    for (const [start, length, from, to, wave, loudness, wobble] of SOUNDS[name] || []) {
      const at = context.currentTime + start;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.type = wave;
      tone.frequency.setValueAtTime(from * shift, at);
      tone.frequency.exponentialRampToValueAtTime(to * shift, at + length);
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(loudness, at + 0.01);
      volume.gain.exponentialRampToValueAtTime(0.001, at + length);
      tone.connect(volume).connect(context.destination);
      if (wobble) {
        const shake = context.createOscillator();
        const depth = context.createGain();
        shake.frequency.value = wobble;
        depth.gain.value = from * 0.07;
        shake.connect(depth).connect(tone.frequency);
        shake.start(at);
        shake.stop(at + length);
      }
      tone.start(at);
      tone.stop(at + length);
    }
  }

  // New skills borrow the closest existing sound.
  Object.assign(SOUNDS, {
    giggle: [0, 0.1, 0.2, 0.34, 0.44].map((at, i) => [at, 0.07, 1000 + (i % 2) * 180, 1250, 'sine', 0.11]),
    whistle: [[0, 0.35, 900, 1900, 'sine', 0.11], [0.45, 0.6, 1800, 1000, 'sine', 0.11, 7]],
    angry: [0, 0.3, 0.6].map((at) => [at, 0.25, 160, 90, 'sawtooth', 0.14, 30]),
    hug: melody([659, 784, 1047, 1319], 0.16, 0.4, 'sine'),
    hiccup: [0, 1.1, 2.3].map((at) => [at, 0.09, 350, 900, 'square', 0.09]),
    fly: SOUNDS.butterfly, swim: SOUNDS.water, splash: SOUNDS.water, hop: SOUNDS.jumping, roll: SOUNDS.spinning,
    flip: SOUNDS.spinning, magic: SOUNDS.butterfly, dig: SOUNDS.eat, hide: SOUNDS.shy,
    roar: [[0, 0.7, 180, 70, 'sawtooth', 0.16, 24]], fire: [[0, 1, 140, 420, 'sawtooth', 0.12, 30]],
    kiss: SOUNDS.pet, sneeze: [[0, 0.3, 300, 700, 'triangle', 0.12], [0.35, 0.18, 900, 150, 'square', 0.09]],
    balloon: SOUNDS.stretching, skate: SOUNDS.spinning, read: SOUNDS.curious, guitar: SOUNDS.dancing,
    rainbow: SOUNDS.butterfly, snack: SOUNDS.eat, exercise: SOUNDS.jumping, bubbles: SOUNDS.water,
    photo: [[0, 0.05, 1800, 900, 'square', 0.1], [0.08, 0.05, 1200, 600, 'square', 0.1]], yoga: SOUNDS.open,
  });

  let shared;
  let enabled = true;
  const last = {};

  function play(name) {
    const now = Date.now();
    // Quick repeats of the same sound would pile up into noise.
    if (!enabled || !SOUNDS[name] || now - (last[name] || 0) < 250) return;
    last[name] = now;
    shared ||= new AudioContext();
    shared.resume();
    schedule(shared, name);
  }

  // A song plays on a context of its own, so that closing it stops the song at once.
  let stage;
  function hum(notes, clips = {}) {
    quiet();
    if (!enabled) return;
    stage = new AudioContext();
    const voiced = notes.some((note) => clips[note[3]]);
    // Behind a voice the tune is only a soft accompaniment.
    SOUNDS.song = notes.map(([at, length, pitch]) => [at, length, pitch, pitch, 'triangle', voiced ? 0.05 : 0.15, 6]);
    schedule(stage, 'song', 1);
    if (voiced) voice(stage, notes, clips);
  }

  // The pitch a spoken clip is on, in Hz, from how soon its wave repeats in the loudest part.
  function pitchOf(samples, rate) {
    const size = Math.min(1600, samples.length >> 1);
    let loudest = 0;
    let from = 0;
    for (let start = 0; start + size * 2 < samples.length; start += size >> 1) {
      let power = 0;
      for (let i = start; i < start + size; i++) power += samples[i] ** 2;
      if (power > loudest) [loudest, from] = [power, start];
    }
    const scores = [];
    for (let lag = Math.floor(rate / 400); lag <= rate / 80; lag++) {
      let sum = 0;
      for (let i = from; i < from + size && i + lag < samples.length; i++) sum += samples[i] * samples[i + lag];
      scores.push([lag, sum]);
    }
    const best = Math.max(...scores.map(([, sum]) => sum));
    const [lag] = scores.find(([, sum], i) => sum > best * 0.85 && sum >= (scores[i + 1]?.[1] ?? 0)) || [rate / 230];
    return rate / lag;
  }

  const heard = {}; // syllable -> {buffer, pitch, onset}
  async function voice(context, notes, clips) {
    const began = context.currentTime;
    for (const [syllable, bytes] of Object.entries(clips)) {
      if (heard[syllable]) continue;
      const buffer = await context.decodeAudioData(new Uint8Array(bytes as ArrayBuffer).buffer);
      const samples = buffer.getChannelData(0);
      const onset = Math.max(0, samples.findIndex((v) => Math.abs(v) > 0.03)) / buffer.sampleRate;
      heard[syllable] = { buffer, onset, pitch: pitchOf(samples, buffer.sampleRate) };
    }
    if (context !== stage) return; // stopped while getting ready
    for (const [at, length, pitch, syllable] of notes) {
      const clip = heard[syllable];
      if (!clip || began + at < context.currentTime - 0.1) continue;
      const source = context.createBufferSource();
      const volume = context.createGain();
      source.buffer = clip.buffer;
      // Under the tune, where the voice still sounds like words: one octave for a high
      // voice, two for the lower Khmer one.
      source.playbackRate.value = Math.min(2.8, Math.max(0.7, pitch / (clip.pitch > 190 ? 2 : 4) / clip.pitch));
      const start = Math.max(context.currentTime, began + at);
      const end = start + length + 0.08;
      volume.gain.setValueAtTime(0.9, start);
      volume.gain.setValueAtTime(0.9, end - 0.05);
      volume.gain.linearRampToValueAtTime(0, end);
      source.connect(volume).connect(context.destination);
      source.start(start, clip.onset);
      source.stop(end);
    }
  }
  function quiet() {
    stage?.close();
    stage = null;
  }

  return { play, hum, quiet, schedule, names: Object.keys(SOUNDS), enable: (on) => { enabled = on; } };
})();
