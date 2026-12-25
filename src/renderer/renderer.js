const $ = (id) => document.getElementById(id);
const THEMES = {
  mint: { skin: '#b4ecce', belly: '#f1fff6', limb: '#8fd6b1', leaf: '#6cc24a', vein: '#3f8f36', iris: '#4f8f86' },
  sakura: { skin: '#ffc4d6', belly: '#fff3f6', limb: '#f7a1bb', leaf: '#86cc62', vein: '#4f9440', iris: '#9a5a86' },
  sky: { skin: '#b6dcff', belly: '#f2f9ff', limb: '#8fc2f5', leaf: '#5fc7a6', vein: '#31907a', iris: '#4a6fb5' },
  honey: { skin: '#ffe19a', belly: '#fffaec', limb: '#f5c766', leaf: '#8fc44a', vein: '#5b8d2c', iris: '#96682f' },
  grape: { skin: '#d9c6ff', belly: '#f8f4ff', limb: '#bba2f2', leaf: '#77c96a', vein: '#468f43', iris: '#6c55a8' },
  peach: { skin: '#ffcdb2', belly: '#fff5ef', limb: '#f7ae8a', leaf: '#86c95e', vein: '#4f9440', iris: '#a5604a' },
  cloud: { skin: '#eef0f8', belly: '#ffffff', limb: '#cdd3e6', leaf: '#6cc24a', vein: '#3f8f36', iris: '#5a6488' },
};
// Blends two #rrggbb colours; amount is how much of the second one.
function blend(from, to, amount) {
  const part = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(part(from, i) * (1 - amount) + part(to, i) * amount).toString(16).padStart(2, '0')).join('')}`;
}

// A whole theme from one colour. Dark picks are lightened so the face still shows.
function paletteFrom(color) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const brightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const skin = blend(color, '#ffffff', Math.max(0, (0.68 - brightness) / (1 - brightness || 1)));
  return { skin, belly: blend(skin, '#ffffff', 0.8), limb: blend(skin, '#000000', 0.12), leaf: '#6cc24a', vein: '#3f8f36', iris: blend(color, '#252a41', 0.4) };
}

const creature = $('creature');
const bubble = $('bubble');
const panel = $('panel');
const input = $('input');
const face = creature.querySelector('.face');
let threeD = false;

let mood = 'idle';
let sleeping = false;
let petName = 'Mochi';
let reaction = null; // short-lived emotion that overrides the mood
let reactionTimer;
let bubbleTimer;
let talkTimer;
let thinking = false;
let walking = false;
let running = false;
// The flat drawing has fewer faces, so new moods borrow the closest one.
const FLAT = {
  excited: 'happy', dancing: 'happy', jumping: 'happy', spinning: 'happy', wink: 'happy', stretching: 'happy',
  yawning: 'sleepy', crying: 'sad', dizzy: 'surprised', shy: 'love', curious: 'surprised', butterfly: 'happy', ball: 'happy',
  proud: 'happy', laughing: 'happy', celebrating: 'happy', scared: 'surprised', confused: 'surprised', bored: 'sleepy',
  fly: 'happy', swim: 'happy', hop: 'happy', roll: 'happy', flip: 'happy', sing: 'happy', magic: 'happy', splash: 'happy',
  roar: 'angry', fire: 'angry', dig: 'happy', hide: 'sleepy', giggle: 'happy', whistle: 'happy', hiccup: 'surprised', hug: 'love',
};
let press = null; // pointer is down on the pet
let landing = false;
let answering = false;
let listening = false;
let speaking = false;
let speechId = 0; // newer speech replaces older

// A small pill that says what is happening with your voice.
let writing = false; // turning the recording into text
let noticed = ''; // the wake word listener heard something
let youSaid = '';

function showStatus() {
  const [kind, text] = listening ? ['listening', 'Listening… speak']
    : writing ? ['writing', 'Got it, writing…']
      : thinking ? ['thinking', youSaid ? `You said: “${youSaid}”` : 'Thinking…']
        : speaking ? ['speaking', 'Speaking…']
          : noticed ? ['noticed', noticed] : ['', ''];
  $('status').hidden = !kind;
  $('status').className = kind;
  // With the chat open, your turn is shown in the input's place, left of the buttons.
  const inRow = !panel.hidden && ['listening', 'writing', 'thinking'].includes(kind);
  if (inRow !== ($('status').parentElement === $('form'))) {
    if (inRow) $('form').insertBefore($('status'), $('type'));
    else $('stack').insertBefore($('status'), panel);
  }
  input.hidden = inRow;
  const talking = listening ? 'Stop listening' : `Talk (${navigator.platform.startsWith('Mac') ? '⌘⌥V' : 'Ctrl+Alt+V'})`;
  $('mic').title = talking;
  $('mic').setAttribute('aria-label', talking);
  $('status-text').textContent = text;
}

for (const name of Object.keys(SKILLS)) if (name !== 'running') FLAT[name] ??= 'happy';

function render() {
  showStatus();
  let look = sleeping ? 'sleeping' : mood;
  if (reaction) look = reaction;
  if (thinking) look = 'thinking';
  if (press?.dragging) look = 'dragged';
  const classes = [threeD && window.pet3dReady ? look : FLAT[look] || look];
  if (walking && !press?.dragging) classes.push('walking');
  if (running && !press?.dragging) classes.push('running');
  if (landing) classes.push('landing');
  if (talkTimer || speaking) classes.push('talking');
  if (listening) classes.push('listening');
  // Dancing along to music; the mouth is moved by the sound.
  if (musicOn && !sleeping && !press?.dragging) classes.push('dancing', 'grooving', 'talking');
  // Fall back to the drawing if 3D could not start.
  if (threeD && window.pet3dReady) classes.push('three');
  creature.setAttribute('class', classes.join(' '));
}

function react(emotion, ms = 3000) {
  clearTimeout(reactionTimer);
  reaction = emotion;
  reactionTimer = setTimeout(() => {
    reaction = null;
    render();
  }, ms);
  render();
}

function talk(ms) {
  clearTimeout(talkTimer);
  talkTimer = setTimeout(() => {
    talkTimer = null;
    render();
  }, ms);
  render();
}

function say(text, ms = Math.min(30000, 4000 + text.length * 60)) {
  clearTimeout(bubbleTimer);
  bubble.textContent = text;
  bubble.hidden = !text;
  bubble.scrollTop = bubble.scrollHeight;
  if (ms) bubbleTimer = setTimeout(() => { bubble.hidden = true; }, ms);
}

function setChat(open) {
  if (!open) {
    voiceIO.stopRecording();
    hush();
    showLook(false);
  }
  if (panel.hidden === open) sfx.play(open ? 'open' : 'close');
  panel.hidden = !open;
  if (!open) {
    panel.classList.remove('typing');
    showSettings(false);
  }
  showStatus(); // moves between the chat row and above the pet
  window.pet.chatOpen(open);
  if (open) input.focus();
}

function hush() {
  speechId++;
  music.volume(1);
  speaking = false;
  voiceIO.stopPlaying();
  render();
}

let voicing = false; // a voice is being made
async function speak(text, trying = false) {
  hush();
  const id = speechId;
  voicing = true;
  music.volume(0.2); // quieter while the pet talks
  const result = await window.pet.speak(text, trying);
  voicing = false;
  if (id !== speechId) return;
  if (result.error) return say(`${text}\n\n(No voice: ${result.error})`);
  if (!result.audio && !result.local) return talk(Math.min(4000, text.length * 40));
  speaking = true;
  render();
  await (result.audio ? voiceIO.play(result.audio, result.type, result.rate) : voiceIO.speakLocal(result.local, result));
  if (id !== speechId) return;
  speaking = false;
  music.volume(1);
  render();
}

function showKeyForm() {
  showLook(false);
  $('keyform').hidden = false;
  panel.classList.add('keys');
  $('key').focus();
}

function showLook(open) {
  $('lookform').hidden = !open;
  panel.classList.toggle('customizing', open);
  if (open) {
    $('keyform').hidden = true;
    panel.classList.remove('keys');
    bubble.hidden = true;
  }
}

function drawAnimal2D(kind) {
  const svg = $('pet2d');
  const group = () => document.createElementNS(svg.namespaceURI, 'g');
  const back = group(), front = group();
  function shape(layer, type, fill, x, y, w, h, angle = 0) {
    const el = document.createElementNS(svg.namespaceURI, type);
    el.setAttribute('fill', fill);
    el.setAttribute('transform', `translate(${100+x*65} ${161-y*70}) rotate(${-angle*180/Math.PI})`);
    if (type === 'ellipse') {
      el.setAttribute('rx', w*65);
      el.setAttribute('ry', h*70);
    } else el.setAttribute('points', `0,${-35*h} ${65*w},${35*h} ${-65*w},${35*h}`);
    if (layer === back) {
      el.setAttribute('stroke', '#2d3142');
      el.setAttribute('stroke-width', '2.5');
    }
    layer.append(el);
  }
  animalDetails(kind,
    (c,x,y,w,h,a,z) => shape(z > .9 ? front : back, 'ellipse', c,x,y,w,h,a),
    (...args) => shape(front, 'ellipse', ...args),
    (c,x,y,w,h,a,z) => shape(z > .9 ? front : back, 'polygon', c,x,y,w,h,a)
  );
  svg.querySelectorAll('.animal-detail').forEach(el => el.remove());
  for (const layer of [back, front]) layer.classList.add('animal-detail');
  svg.querySelector('.sprout').style.display = back.childElementCount ? 'none' : '';
  svg.querySelector('.skin').before(back);
  svg.querySelector('.face').after(front);
}

for (const [id, icon, name] of PETS) {
  const button = document.createElement('button');
  button.type = 'button';
  Object.assign(button.dataset, { look: 'pet', value: id });
  button.textContent = `${icon} ${name}`;
  $('pets').appendChild(button);
}

// The gallery of ready-made styles, each with a dab of its colours.
for (const group of [null, ...new Set(STYLES.map((s) => s.group))]) {
  if (group) $('gallery').appendChild(Object.assign(document.createElement('h4'), { textContent: group }));
  for (const style of group ? STYLES.filter((s) => s.group === group) : [{ id: '', name: 'My own look' }]) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: style.name });
    Object.assign(button.dataset, { look: 'style', value: style.id });
    if (style.id) {
      button.style.setProperty('--dab', style.pattern === 'rainbow'
        ? 'linear-gradient(#ff7b7b, #ffd85c, #7be08a, #6fc4ff, #b58cff)'
        : `linear-gradient(135deg, ${style.color} 55%, ${style.second} 55%)`);
    }
    $('gallery').appendChild(button);
  }
}
$('browse').addEventListener('click', () => {
  const open = $('lookform').classList.toggle('browsing');
  $('browse').textContent = open ? 'Back' : '50 styles';
});

// Marks the current choices in the Customize panel.
let look = {};
function showChoices(state) {
  look = state;
  for (const button of document.querySelectorAll('[data-look]')) {
    const key = button.dataset.look;
    button.setAttribute('aria-pressed', String(String(state[key === 'pet' ? 'kind' : key]) === button.dataset.value));
    if (key === 'theme') button.style.background = THEMES[button.dataset.value].skin;
  }
  if (document.activeElement !== $('petname')) $('petname').value = state.petName;
  $('color').value = state.color;
  $('color').classList.toggle('chosen', state.theme === 'custom');
  for (const option of $('wear').options) {
    const need = state.rewards[option.value] || 0;
    option.dataset.label ||= option.textContent;
    option.disabled = state.level < need;
    option.textContent = option.disabled ? `${option.dataset.label} (level ${need})` : option.dataset.label;
  }
  $('wear').value = state.chosen;
}

for (const button of document.querySelectorAll('[data-look]')) {
  button.addEventListener('click', () => {
    const { look: key, value } = button.dataset;
    window.pet.customize(key, key === 'size' ? Number(value) : value);
    sfx.play('wink');
  });
}
$('color').addEventListener('change', () => window.pet.customize('color', $('color').value));
$('wear').addEventListener('change', () => window.pet.customize('accessory', $('wear').value));
$('petname').addEventListener('change', () => window.pet.customize('name', $('petname').value));
$('lookform').addEventListener('submit', (event) => {
  event.preventDefault();
  $('petname').blur();
});
$('surprise').addEventListener('click', () => {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const other = (key) => pick([...document.querySelectorAll(`[data-look="${key}"]`)].map((b) => b.dataset.value).filter((v) => v !== look[key]));
  window.pet.customize('pet', pick(PETS.map(([id]) => id).filter((id) => id !== look.kind)));
  window.pet.customize('accessory', pick([...$('wear').options].filter((o) => !o.disabled && o.value !== look.chosen).map((o) => o.value)));
  sfx.play('excited');
  react('excited', 2000);
});
$('style').addEventListener('click', () => showLook(true));
$('lookdone').addEventListener('click', () => showLook(false));

const send = (message) => message && ask(() => window.pet.chat(message));

async function ask(request) {
  if (answering) return;
  hush();
  answering = true;
  thinking = true;
  say('Hmm…', 0);
  render();
  const reply = await request();
  answering = false;
  thinking = false;
  say([reply.text || 'Done!', reply.note].filter(Boolean).join('\n\n'));
  if (reply.text) {
    bubble.appendChild(document.createElement('br'));
    alertButton('📋 Copy', () => window.pet.copy(reply.text));
  }
  react(reply.emotion || 'happy', 5000);
  speak(reply.text || 'Done!');
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (answering) return;
  const message = input.value.trim();
  input.value = '';
  send(message);
});

// Press once to talk; press again, or just stop talking, to send.
async function listen() {
  stopSinging(); // talking to the pet ends the song
  music.pause(); // and holds the music while you speak
  if (listening) return voiceIO.stopRecording();
  if (answering) return;
  hush();
  listening = true;
  window.pet.warmVoice();
  $('mic').classList.add('on');
  say(`${petName} is listening…`, 0);
  render();
  try {
    youSaid = '';
    const wav = await voiceIO.record((level) => $('status').style.setProperty('--level', level));
    listening = false;
    sfx.play('close');
    writing = Boolean(wav);
    render();
    if (!wav) return say("I didn't hear anything.");
    say('Writing that down…', 0);
    const result = await window.pet.transcribe(wav);
    writing = false;
    render();
    if (result.missing) return say('Voice is not set up on this computer yet.');
    if (result.error) return say(`I couldn't hear that. ${result.error}`);
    if (!result.text) return say("I didn't catch that.");
    youSaid = result.text;
    await send(result.text);
  } catch (error) {
    console.error(error);
    say(`I can't use the microphone. ${error.message}`);
  } finally {
    youSaid = '';
    writing = false;
    listening = false;
    $('mic').classList.remove('on');
    music.resume();
    render();
  }
}

$('mic').addEventListener('click', listen);

function showSettings(open) {
  $('settingsform').hidden = !open;
  panel.classList.toggle('settings', open);
  if (open) bubble.hidden = true;
}
$('options').addEventListener('click', () => showSettings(true));
$('settingsdone').addEventListener('click', () => showSettings(false));
$('settingsform').addEventListener('submit', (event) => event.preventDefault());
for (const field of document.querySelectorAll('[data-setting]')) {
  field.addEventListener('change', () => {
    const value = field.type === 'checkbox' ? field.checked
      : ['voiceRate', 'skillEvery', 'singEvery'].includes(field.dataset.setting) ? Number(field.value) : field.value;
    window.pet.setSetting(field.dataset.setting, value);
  });
}
// The small chat is only icons until you choose to type.
$('type').addEventListener('click', () => {
  if (panel.classList.toggle('typing')) input.focus();
});

// "Hey Mochi": off unless switched on in the menu, and never while the pet is hidden.
let wakeWord = false;
let checkingWake = false;
let noticedTimer;
const busyTalking = () => listening || speaking || answering;

async function onClip(wav) {
  if (checkingWake || busyTalking()) return;
  checkingWake = true;
  clearTimeout(noticedTimer);
  noticed = '👂 I hear something…';
  showStatus();
  try {
    const heard = await window.pet.wakeCheck(wav);
    noticed = heard ? '' : `Say “Hey ${petName}” to talk to me`;
    noticedTimer = setTimeout(() => { noticed = ''; showStatus(); }, 1800);
    showStatus();
    if (!heard || busyTalking()) return;
    setChat(true);
    if (heard.rest) await send(heard.rest);
    else {
      voiceIO.chime();
      // Let the chime finish so it is not recorded.
      await new Promise((resolve) => setTimeout(resolve, 600));
      if (!busyTalking()) await listen();
    }
  } finally {
    checkingWake = false;
  }
}

function updateWake() {
  if (wakeWord && !musicOn && !document.hidden) voiceIO.startWake(onClip).catch((error) => say(`I can't use the microphone. ${error.message}`));
  else voiceIO.stopWake();
}
document.addEventListener('visibilitychange', updateWake);
$('gear').addEventListener('click', () => {
  if ($('keyform').hidden) showKeyForm();
  else {
    $('keyform').hidden = true;
    panel.classList.remove('keys');
  }
});
$('getkey').addEventListener('click', () => window.pet.openKeyPage($('service').value));
for (const button of document.querySelectorAll('[data-minutes]')) {
  button.addEventListener('click', () => {
    window.pet.timer(Number(button.dataset.minutes), input.value);
    input.value = '';
  });
}
$('keyform').addEventListener('submit', async (event) => {
  event.preventDefault();
  const key = $('key').value;
  $('key').value = '';
  say('Checking…', 0);
  const message = await window.pet.saveKey($('service').value, key);
  say(message);
  if (message.startsWith('Key ')) {
    $('keyform').hidden = true;
    panel.classList.remove('keys');
  }
});

for (const button of document.querySelectorAll('[data-clip]')) {
  button.addEventListener('click', () => ask(() => window.pet.clip(button.dataset.clip)));
}
$('see').addEventListener('click', () => {
  if (answering) return;
  const question = input.value.trim();
  input.value = '';
  ask(() => window.pet.look(question));
});
$('file').addEventListener('click', () => ask(() => window.pet.file()));
$('task').addEventListener('click', () => {
  if (!input.value.trim()) return say('Type a task in the box first, then press 📝.');
  window.pet.addTask(input.value);
  input.value = '';
});

const HANDS = ['✊', '✋', '✌️'];
$('game').addEventListener('click', () => {
  // A worn-out pet says so instead of starting a game.
  if ($('energy').value < 15) {
    react('yawning', 2500);
    return say('So tired… let me rest a bit. 💤', 3500);
  }
  say('Rock, paper, scissors! Your move:', 30000);
  bubble.appendChild(document.createElement('br'));
  HANDS.forEach((hand, mine) => alertButton(hand, () => {
    const theirs = Math.floor(Math.random() * 3);
    const result = (mine - theirs + 3) % 3; // 0 draw, 1 you win, 2 Mochi wins
    sfx.play(['draw', 'win', 'lose'][result]);
    say(`${HANDS[mine]} against ${HANDS[theirs]}: ${['A draw!', 'You win!', 'I win!'][result]}`, 6000);
    react(['wink', 'crying', 'dancing'][result], 2500);
    window.pet.care('game');
  }));
});

window.pet.on('listen', () => { if (!listening) listen(); });
window.pet.on('open-key', showKeyForm);
window.pet.on('open-look', () => showLook(true));

window.pet.on('partial', ({ text }) => {
  if (!answering || !text) return;
  thinking = false;
  say(text, 0);
  talk(400);
});

window.pet.on('state', (state) => {
  ({ mood, sleeping, petName, threeD } = state);
  if (creature.dataset.kind !== state.kind) drawAnimal2D(state.kind);
  Object.assign(creature.dataset, { theme: state.theme, accessory: state.accessory, food: state.food, kind: state.kind, weather: state.weather });
  if (state.activity !== activity) {
    activity = state.activity;
    planFidget();
  }
  // A style's colours are used as they are.
  THEMES.custom = findStyle(state.style)
    ? { ...paletteFrom(state.color), skin: state.color, belly: blend(state.color, '#ffffff', 0.7), limb: blend(state.color, '#000000', 0.12) }
    : paletteFrom(state.color);
  creature.dataset.style = state.style;
  creature.dataset.color = state.color;
  creature.dataset.build = state.build;
  showChoices(state);
  for (const part of ['skin', 'belly', 'limb', 'leaf']) {
    document.documentElement.style.setProperty(`--${part}`, (THEMES[state.theme] || THEMES.mint)[part]);
  }
  sfx.enable(state.sounds);
  chosenEffect = state.effect;
  replyLanguage = state.settings.replyIn;
  if (sleeping || !effectTimer) petEffects.set(sleeping ? 'none' : state.effect);
  englishVoice = state.settings.englishVoice;
  singVoice = state.settings.singVoice;
  for (const field of document.querySelectorAll('[data-setting]')) {
    const value = state.settings[field.dataset.setting];
    if (field.type === 'checkbox') field.checked = value;
    else field.value = value;
  }
  panel.classList.toggle('compact', !state.fullChat);
  if (wakeWord !== state.wakeWord) {
    wakeWord = state.wakeWord;
    updateWake();
  }
  input.placeholder = `Ask ${petName} anything…`;
  for (const key of ['fullness', 'energy', 'happiness']) $(key).value = state.stats[key];
  render();
});

window.pet.on('walk', (direction) => {
  walking = direction !== 0;
  running = Math.abs(direction) === 2;
  creature.dataset.direction = Math.sign(direction);
  render();
});

window.pet.on('look', ({ x, y }) => {
  const distance = Math.hypot(x, y) || 1;
  const reach = Math.min(1, distance / 200);
  window.petLook = { x: (x / distance) * reach, y: (y / distance) * reach };
  face.setAttribute('transform', `translate(${(x / distance) * 7 * reach} ${(y / distance) * 5 * reach})`);
});

const TRICKS = {
  // Skills take their length from the shared list.
  ...Object.fromEntries(Object.entries(SKILLS).filter(([, [, ms]]) => ms).map(([name, [, ms]]) => [name, ms])),
  dancing: 6000, jumping: 3300, spinning: 1400, wink: 2000, yawning: 2500, stretching: 2200,
  curious: 3000, butterfly: 7000, ball: 6000, excited: 3000, crying: 4000, dizzy: 3500, shy: 3000,
  proud: 3000, laughing: 3000, scared: 2500, confused: 3000, bored: 4000, celebrating: 4000,
  ...Object.fromEntries(Object.entries(FEELINGS).map(([name, [, ms]]) => [name, ms])),
};

// What goes with a feeling: a few words, and an effect for as long as it lasts.
let chosenEffect = 'none';
let replyLanguage = 'en';
let effectTimer = null;
function express(name) {
  const [, ms, english, khmer, effect] = FEELINGS[name];
  // A reply that is still showing stays up.
  if (bubble.hidden) say(replyLanguage === 'en' ? english : khmer, ms);
  showEffect(effect, ms);
}

// An effect for a moment, then back to the chosen one.
function showEffect(effect, ms) {
  clearTimeout(effectTimer);
  effectTimer = null;
  petEffects.set(effect || chosenEffect);
  if (effect) effectTimer = setTimeout(() => { effectTimer = null; petEffects.set(sleeping ? 'none' : chosenEffect); }, ms);
}

let songTimers = [];
let nextSong = 0;

function stopSinging() {
  if (!songTimers.length) return;
  songTimers.forEach(clearTimeout);
  songTimers = [];
  sfx.quiet();
  bubble.hidden = true;
  showEffect(null);
  react('wink', 1000);
}

// Sings the named songs one after another, showing the words as it goes.
let singVoice = true;
async function sing(ids, waited = 0) {
  stopSinging();
  music.stop();
  // Let a reply be spoken first. It takes a moment to make, and a voice that never
  // reports finishing must not keep the pet quiet for good.
  if ((speaking || answering || voicing) && waited < 60) {
    songTimers = [setTimeout(() => sing(ids, waited + 0.5), 500)];
    return;
  }
  if (speaking) hush();
  // Holds the place while the voice is prepared, so that Stop still works.
  const turn = setTimeout(() => {}, 0);
  songTimers = [turn];
  let clips = {};
  if (singVoice) {
    const words = ids.flatMap((id) => arrange(id).notes.map((note) => note[3]));
    clips = await window.pet.singVoice(words).catch((error) => (console.warn(error.message), {}));
  }
  if (songTimers[0] !== turn) return;
  let start = 0;
  for (const id of ids) {
    const { words, notes, seconds } = arrange(id);
    const later = (after, run) => songTimers.push(setTimeout(run, (start + after) * 1000));
    later(0, () => {
      sfx.hum(notes, clips);
      react('sing', seconds * 1000);
      showEffect('notes', seconds * 1000);
    });
    for (const [at, line] of words) later(at, () => say(`🎵 ${line}`, 0));
    start += seconds + 1;
  }
  songTimers.push(setTimeout(() => {
    songTimers = [];
    bubble.hidden = true;
  }, start * 1000));
}

// "sing" picks the next song, a Christmas one in December.
function singRequest(what) {
  const choice = what.split(':')[1];
  if (choice === 'stop') return stopSinging();
  if (choice === 'christmas') return sing(CHRISTMAS);
  if (SONGS[choice]) return sing([choice]);
  const list = new Date().getMonth() === 11 ? CHRISTMAS : Object.keys(SONGS);
  return sing([list[nextSong++ % list.length]]);
}
let petted = [];

// When nothing else is going on, Mochi amuses itself.
const FIDGET_SECONDS = { calm: [35, 80], normal: [18, 35], lively: [8, 16] };
let activity = 'calm';
let lastPick = '';
let fidgetTimer;

function planFidget() {
  const [least, most] = FIDGET_SECONDS[activity] || FIDGET_SECONDS.calm;
  clearTimeout(fidgetTimer);
  fidgetTimer = setTimeout(fidget, (least + Math.random() * (most - least)) * 1000);
}

function fidget() {
  planFidget();
  if (reaction || sleeping || walking || answering || listening || speaking || press || !panel.hidden) return;
  const choices = mood === 'sleepy' ? ['yawning', 'yawning', 'stretching']
    : mood === 'sad' || mood === 'hungry' ? ['curious', 'crying', 'confused']
      : ['wink', 'wink', 'curious', 'curious', 'curious', 'stretching', 'stretching', 'yawning', 'jumping', 'excited', 'dancing', 'spinning', 'butterfly', 'ball', 'proud', 'laughing', 'bored'];
  const fresh = choices.filter((c) => c !== lastPick);
  // Now and then it shows off one of its own skills, but never one that travels far.
  const own = (PET_SKILLS[creature.dataset.kind] || []).filter((name) => !['running', 'fly', 'swim', 'hop'].includes(name));
  const pool = mood === 'sleepy' || !own.length || Math.random() < 0.6 ? (fresh.length ? fresh : choices) : own;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  lastPick = pick;
  react(pick, TRICKS[pick]);
}
planFidget();

window.pet.on('react', (what) => {
  // Petting and eating have their own names; tricks and the rest match theirs.
  if (what.startsWith('sing')) return singRequest(what);
  if (what !== 'pet' && !listening) sfx.play(what === 'feed' ? 'eat' : what === 'tired' ? 'yawning' : what);
  if (Object.hasOwn(FEELINGS, what)) express(what);
  if (what === 'feed') {
    react('eating', 2500);
    say('Nom nom!', 2500);
  } else if (what === 'tired') {
    react('yawning', 2500);
    say('So tired… let me rest a bit. 💤', 3500);
  } else if (what === 'play') {
    react('happy', 3000);
    say('Wheee!', 2500);
  } else if (what === 'pet') {
    // Lots of petting makes Mochi bashful.
    petted = [...petted.filter((at) => Date.now() - at < 4000), Date.now()];
    const feeling = petted.length >= 4 ? 'shy' : 'love';
    if (!listening) sfx.play(feeling === 'shy' ? 'shy' : petted.length > 1 ? 'love' : 'pet');
    react(feeling, 2000);
  } else if (TRICKS[what]) {
    react(what, TRICKS[what]);
  } else if (what === 'water') {
    react('happy', 2000);
  } else if (what === 'land') {
    landing = true;
    render();
    setTimeout(() => {
      landing = false;
      render();
    }, 350);
  }
});

function alertButton(label, action) {
  const button = document.createElement('button');
  button.textContent = label;
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    bubble.hidden = true;
    action?.();
  });
  bubble.appendChild(button);
}

window.pet.on('alert', ({ text, snooze, sound, quiet, action }) => {
  say(text, snooze ? 120000 : 30000);
  if (snooze) {
    bubble.appendChild(document.createElement('br'));
    for (const minutes of [3, 5, 10]) alertButton(`+${minutes}m`, () => window.pet.timer(minutes, snooze));
    alertButton('OK');
  }
  if (action === 'water') {
    bubble.appendChild(document.createElement('br'));
    alertButton('Drank one', () => window.pet.care('water'));
  }
  if (sound) voiceIO.chime();
  react('surprised', 1200);
  if (!quiet) speak(text);
});

window.pet.on('usage', (text) => {
  $('usage').textContent = text;
});

window.pet.on('badge', (text) => {
  $('info').textContent = text;
});

// Only the window can read the battery.
navigator.getBattery?.().then((battery) => {
  const report = () => window.pet.battery({ level: battery.level, charging: battery.charging });
  battery.addEventListener('levelchange', report);
  battery.addEventListener('chargingchange', report);
  report();
});

window.pet.on('open-chat', () => setChat(true));

let musicOn = false;
music.watch((title, index, count) => {
  const playing = title !== null;
  if (playing) say(`🎵 ${index + 1}/${count}  ${title}`, 8000);
  if (playing === musicOn) return;
  musicOn = playing;
  showEffect(playing ? 'notes' : null, 24 * 3600000);
  window.pet.musicState(playing);
  updateWake(); // the microphone would only hear the song
  render();
}, () => {});
window.pet.on('music', ({ action, index }) => {
  if (action === 'stop') return music.stop();
  if (action === 'next') return music.next();
  stopSinging();
  hush();
  music.play(index);
});
window.pet.on('ask', (prompt) => send(prompt));

// The system's English voices arrive a moment after the page does.
let englishVoice = '';
function listVoices() {
  const names = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.startsWith('en')).map((v) => v.name);
  $('voices').replaceChildren(new Option('Default', ''), ...names.map((name) => new Option(name, name)));
  $('voices').value = englishVoice;
}
speechSynthesis.addEventListener('voiceschanged', listVoices);
listVoices();
$('testvoice').addEventListener('click', () => speak(
  document.querySelector('[data-setting="replyIn"]').value === 'en' ? 'Hello! This is how I sound.' : 'សួស្តី! នេះជាសំឡេងរបស់ខ្ញុំ។',
  true, // heard even when spoken replies are off
));

// ---- mouse ----

// The window is click-through except over the pet, the bubble and the panel.
let ignoring = true;
function onSolid(x, y) {
  const element = document.elementFromPoint(x, y);
  if (element?.id === 'pet3d') return Boolean(window.pet3dHit?.(x, y));
  return Boolean(element?.closest('.solid'));
}

function updateClickThrough(x, y) {
  const solid = Boolean(press) || onSolid(x, y);
  if (solid === ignoring) {
    ignoring = !solid;
    window.pet.ignoreMouse(ignoring);
  }
}

creature.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  press = { x: event.screenX, y: event.screenY, dragging: false, lastX: event.screenX, way: 0, shakes: 0 };
  creature.setPointerCapture(event.pointerId);
});

window.addEventListener('pointermove', (event) => {
  if (press && !press.dragging && Math.hypot(event.screenX - press.x, event.screenY - press.y) > 4) {
    press.dragging = true;
    sfx.play('pickup');
    window.pet.drag(true);
    render();
  }
  if (press?.dragging && Math.abs(event.screenX - press.lastX) > 15) {
    const way = Math.sign(event.screenX - press.lastX);
    if (press.way && way !== press.way) press.shakes++;
    press.way = way;
    press.lastX = event.screenX;
  }
  updateClickThrough(event.clientX, event.clientY);
});

function release(event) {
  if (!press) return;
  const { dragging, shakes } = press;
  press = null;
  if (shakes >= 5) {
    react('dizzy', TRICKS.dizzy);
    sfx.play('dizzy');
  }
  if (dragging) window.pet.drag(false);
  else if (event.type === 'pointerup') window.pet.care('pet');
  render();
  updateClickThrough(event.clientX, event.clientY);
}

creature.addEventListener('pointerup', release);
creature.addEventListener('pointercancel', release);
creature.addEventListener('lostpointercapture', release);

// Rubbing the mouse back and forth over the pet, without clicking, is petting too.
let stroke = { x: 0, way: 0, turns: [], last: 0 };
window.addEventListener('pointermove', (event) => {
  if (press || !onSolid(event.clientX, event.clientY) || !event.target.closest?.('#creature')) return;
  const moved = event.clientX - stroke.x;
  if (Math.abs(moved) < 8) return;
  const way = Math.sign(moved);
  const now = Date.now();
  if (stroke.way && way !== stroke.way) stroke.turns = [...stroke.turns.filter((at) => now - at < 1500), now];
  stroke.way = way;
  stroke.x = event.clientX;
  if (stroke.turns.length >= 4 && now - stroke.last > 5000) {
    stroke.last = now;
    stroke.turns = [];
    window.pet.care('pet');
  }
});

creature.addEventListener('dblclick', () => setChat(panel.hidden));
window.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  window.pet.menu();
});

for (const button of document.querySelectorAll('[data-care]')) {
  button.addEventListener('click', () => window.pet.care(button.dataset.care));
}
$('close').addEventListener('click', () => setChat(false));
bubble.addEventListener('click', () => { if (!answering) bubble.hidden = true; });
window.addEventListener('keydown', (event) => { if (event.key === 'Escape') setChat(false); });

window.addEventListener('load', render);
window.pet.ready();
say('Hi! Double-click me to chat. 🌱', 6000);
render();
