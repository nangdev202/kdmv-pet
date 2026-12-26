const $ = (id: string): any => document.getElementById(id);
const THEMES: Record<string, Record<string, string>> = {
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
let petName = 'Po';
const chatName = () => petName.toLowerCase() === 'po' ? 'ប៉ូ' : petName;
const chatText = (text: string) => /[\u1780-\u17ff]/.test(text) ? text.replace(/\bPo\b/gi,'ប៉ូ').replace(/\bCPU\b/gi,'ស៊ីភីយូ').replace(/\bRAM\b/gi,'រ៉េម').replace(/\bMac\b/g,'ម៉ាក់').replace(/\bAI Local\b/g,'បញ្ញាសិប្បនិម្មិតក្នុងម៉ាស៊ីន') : text;
let reaction = null; // short-lived emotion that overrides the mood
let reactionTimer;
let manualActionTimer;
let feedSpeechTimer:ReturnType<typeof setTimeout>|undefined;
let manualReactionUntil=0;
let attentionUntil=0;let attentionTimer:ReturnType<typeof setTimeout>;
let bubbleTimer;
let bubbleId = 0;
const BUBBLE_GRACE_MS = 2000;
const WAKE_CHAT_HIDE_MS=3000;
let wakeChatHideTimer:ReturnType<typeof setTimeout>|undefined;
function scheduleWakeChatHide(){
  clearTimeout(wakeChatHideTimer);
  if(panel.hidden||!panel.classList.contains('wake-chat'))return;
  wakeChatHideTimer=setTimeout(()=>{
    if(!panel.hidden&&panel.classList.contains('wake-chat')&&!listening&&!input.value.trim())closeOutside();
  },WAKE_CHAT_HIDE_MS);
}
let talkTimer;
let thinking = false;
let walking = false;
let preparingWalk = false;
let dustOff = false;
let roamingRest = false;
let running = false;
let sprinting = false;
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
let startupNoticeActive=Boolean((window as any).__TAURI__);
let speechId = 0; // newer speech replaces older
let turnId = 0; // Exit invalidates outstanding chat, recording and wake callbacks
let wakeAfter = 0;

// A small pill that says what is happening with your voice.
let writing = false; // turning the recording into text
let noticed = ''; // the wake word listener heard something
let youSaid = '';

function showStatus() {
  const [kind, text] = listening ? ['listening', 'កំពុងស្តាប់… សូមនិយាយ']
    : writing ? ['writing', 'កំពុងបម្លែងសំឡេង…']
      : thinking ? ['thinking', youSaid ? `អ្នកបាននិយាយ៖ “${youSaid}”` : 'កំពុងគិត…']
        : speaking ? ['speaking', 'កំពុងនិយាយ…']
          : noticed ? ['noticed', noticed] : ['', ''];
  $('status').hidden = !kind;
  $('status').className = kind;
  // With the chat open, your turn is shown in the input's place, left of the buttons.
  const inRow = !panel.hidden && ['listening', 'writing', 'thinking'].includes(kind);
  if (inRow !== ($('status').parentElement === $('form'))) {
    if (inRow) $('form').insertBefore($('status'), $('input'));
    else $('stack').insertBefore($('status'), panel);
  }
  input.hidden = inRow || panel.classList.contains('wake-chat');
  const talking = listening ? 'ឈប់ស្តាប់' : `និយាយ (${navigator.platform.startsWith('Mac') ? '⌘⌥V' : 'Ctrl+Alt+V'})`;
  $('mic').title = talking;
  $('mic').setAttribute('aria-label', talking);
  $('status-text').textContent = text;
}

for (const name of Object.keys(SKILLS)) if (name !== 'running') FLAT[name] ??= 'happy';

function render() {
  showStatus();
  let look = sleeping ? 'sleeping' : mood;
  if (reaction && !sleeping) look = reaction;
  if (thinking && !sleeping && Date.now()>=manualReactionUntil) look = 'thinking';
  if (creature.dataset.manualAction && !sleeping) look=({feed:'eating',play:'happy',water:'love'} as Record<string,string>)[creature.dataset.manualAction]||creature.dataset.manualAction;
  if (press?.dragging) look = 'dragged';
  const classes = [threeD && window.pet3dReady ? look : FLAT[look] || look];
  if (preparingWalk && !press?.dragging) classes.push('standing');
  if (dustOff && preparingWalk) classes.push('dustoff');
  if (roamingRest) classes.push('roam-rest');
  if (walking && !press?.dragging) classes.push('walking');
  if (running && !press?.dragging) classes.push('running');
  if (sprinting && !press?.dragging) classes.push('sprinting');
  if (landing) classes.push('landing');
  if(!sleeping&&!press?.dragging&&(Date.now()<attentionUntil||!panel.hidden))classes.push('attentive');
  if (talkTimer || speaking) classes.push('talking');
  if (listening) classes.push('listening');
  // Dancing along to music; the mouth is moved by the sound.
  if ((musicOn || ambientOn) && !sleeping && !press?.dragging && !speaking && !listening && Date.now()>=manualReactionUntil) {
    const mood=musicMoodMode==='auto'?(musicOn?playlistMood:ambientMood):musicMoodMode;
    if(mood==='energetic') classes.push('dancing','grooving','music-energy');
    else classes.push('sitting', mood==='sad'?'music-sad':'music-calm');
  }
  // Fall back to the drawing if 3D could not start.
  if (threeD && window.pet3dReady) classes.push('three');
  creature.setAttribute('class', classes.join(' '));
}

window.addEventListener('po-3d-state', render);

function react(emotion, ms = 3000) {
  if (preparingWalk) return;
  clearTimeout(reactionTimer);
  reaction = emotion;
  reactionTimer = setTimeout(() => {
    reaction = null;
    render();
  }, Math.max(ms,manualReactionUntil-Date.now()));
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

function hideBubbleAfterSpeech(id=bubbleId) {
  clearTimeout(bubbleTimer);
  bubbleTimer=setTimeout(()=>{if(id===bubbleId)bubble.hidden=true;},BUBBLE_GRACE_MS);
}

function say(text, _ms = BUBBLE_GRACE_MS) {
  bubbleId++;
  clearTimeout(bubbleTimer);
  bubble.textContent = chatText(text);
  bubble.hidden = !text;
  bubble.scrollTop = bubble.scrollHeight;
  // Unspoken notices expire immediately after the grace period. Speaking holds
  // its message visible and restarts this timer once playback finishes.
  if(text)hideBubbleAfterSpeech();
}

function dismissTurn() {
  if(startupNoticeActive&&!listening&&!answering&&!writing)return;
  turnId++;
  void (window.pet as any).cancelShutdown?.();
  wakeAfter = Date.now() + 1500;
  pendingWake = null;
  voiceIO.cancelRecording();
  voiceIO.stopWake();
  clearTimeout(bubbleTimer);
  clearTimeout(noticedTimer);
  answering = thinking = writing = listening = false;
  youSaid = noticed = '';
  $('mic').classList.remove('on');
  hush();
  bubble.hidden = true;
  bubble.textContent = '';
  music.resume();
  render();
  setTimeout(updateWake, 1500);
}

function setChat(open:boolean, mode:'normal'|'wake'='normal') {
  clearTimeout(wakeChatHideTimer);
  const wakeChat=open&&mode==='wake';
  panel.classList.toggle('wake-chat',wakeChat);
  if(wakeChat){
    // Wake-word interaction is a conversation, not the full controls menu.
    // Close any earlier settings/planning view without cancelling speech.
    showLook(false);showSettings(false);showReminders(false);showDay(false);
    $('keyform').hidden=true;panel.classList.remove('keys');panel.classList.add('typing');
  }
  if (!open) {
    dismissTurn();
    showLook(false);
    $('keyform').hidden = true;
    panel.classList.remove('keys');
  }
  if (panel.hidden === open) sfx.play(open ? 'open' : 'close');
  panel.hidden = !open;
  if (!open) {
    panel.classList.remove('typing');
    showSettings(false);
    showReminders(false);
    showDay(false);
  }
  showStatus(); // moves between the chat row and above the pet
  window.pet.chatOpen(open);
  if (open) input.focus();
}

function hush(keepMovementPaused=false) {
  speechId++;
  if(!keepMovementPaused)(window.pet as any).speechState?.(false);
  music.volume(1);
  speaking = false;
  voicing = false;
  voiceIO.stopPlaying();
  render();
}

let voicing = false; // a voice is being made
async function speak(text, trying = false, localOnly = false) {
  hush(true);
  (window.pet as any).speechState?.(true);
  const id = speechId;
  const messageId=bubbleId;
  if(!bubble.hidden)clearTimeout(bubbleTimer);
  voicing = true;
  voiceIO.stopWake();
  music.volume(0.2);
  try {
    const result = await window.pet.speak(text, trying, localOnly);
    if (id !== speechId) return;
    if (result.error) throw new Error(result.error);
    const parts = result.parts || (result.audio || result.local ? [result] : []);
    if (!parts.length) return talk(Math.min(4000, text.length * 40));
    speaking = true;
    voicing = false;
    render();
    for (const part of parts) {
      await (part.audio ? voiceIO.play(part.audio, part.type, part.rate) : voiceIO.speakLocal(part.local, part));
      if (id !== speechId) return;
    }
  } catch (error) {
    if (id === speechId) { console.warn(error); say(text + '\n\nសំឡេងមិនអាចចាក់បាន។ សូមពិនិត្យការកំណត់សំឡេង។'); }
  } finally {
    if (id === speechId) { voicing = false; speaking = false; (window.pet as any).speechState?.(false); music.volume(1); if(messageId===bubbleId && !bubble.hidden)hideBubbleAfterSpeech(messageId); render(); if(!checkingWake)updateWake(); }
  }
}

function showKeyForm() {
  showLook(false);
  $('keyform').hidden = false;
  panel.classList.add('keys');
  $('key').focus();
  void updateKeyStatus();
  void showCustomFields();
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
      el.setAttribute('rx', String(w*65));
      el.setAttribute('ry', String(h*70));
    } else el.setAttribute('points', `0,${-35*h} ${65*w},${35*h} ${-65*w},${35*h}`);
    if (layer === back) {
      el.setAttribute('stroke', '#2d3142');
      el.setAttribute('stroke-width', '2.5');
    }
    layer.append(el);
  }
  animalDetails(kind,
    (c,x,y,w,h,a,z) => shape(z > .9 ? front : back, 'ellipse', c,x,y,w,h,a),
    (...args: [string, number, number, number, number, number?]) => shape(front, 'ellipse', ...args),
    (c,x,y,w,h,a,z) => shape(z > .9 ? front : back, 'polygon', c,x,y,w,h,a),
    (c, points) => {
      const el = document.createElementNS(svg.namespaceURI, 'polygon');
      el.setAttribute('points', points.map(([x, y]) => `${100 + x * 65},${161 - y * 70}`).join(' '));
      for (const [name, value] of [['fill', c], ['stroke', '#2d3142'], ['stroke-width', '2.5'], ['stroke-linejoin', 'round']]) el.setAttribute(name, value);
      back.append(el);
    }
  );
  svg.querySelectorAll('.animal-detail').forEach(el => el.remove());
  for (const layer of [back, front]) layer.classList.add('animal-detail');
  (svg.querySelector('.sprout') as SVGElement).style.display = back.childElementCount ? 'none' : '';
  svg.querySelector('.skin').before(back);
  svg.querySelector('.face').after(front);
}



// The gallery of ready-made styles, each with a dab of its colours.
for (const group of [null, ...new Set(STYLES.map((s) => s.group))]) {
  if (group) $('gallery').appendChild(Object.assign(document.createElement('h4'), { textContent: group }));
  for (const style of (group ? STYLES.filter((s) => s.group === group) : [{ id: '', name: 'My own look' }]) as Partial<PetStyle>[]) {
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
  $('browse').textContent = open ? 'Back' : '70 styles';
});

// Marks the current choices in the Customize panel.
let look: any = {};
function showChoices(state) {
  look = state;
  for (const button of document.querySelectorAll<any>('[data-look]')) {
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
  // A ready-made style shows its own pattern and skin here; changing one makes it the user's own.
  const style = findStyle(state.style);
  for (const select of document.querySelectorAll<any>('[data-own]')) select.value = (select.dataset.own !== 'effect' && style?.[select.dataset.own]) || state[select.dataset.own];
  $('second').value = style?.second || state.second;
}
for (const select of document.querySelectorAll<any>('[data-own]')) {
  select.addEventListener('change', () => window.pet.customize(select.dataset.own, select.value));
}
$('second').addEventListener('change', () => window.pet.customize('second', $('second').value));

for (const button of document.querySelectorAll<any>('[data-look]')) {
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
  const other = (key) => pick([...document.querySelectorAll<any>(`[data-look="${key}"]`)].map((b) => b.dataset.value).filter((v) => v !== look[key]));
  window.pet.customize('theme', other('theme'));
  window.pet.customize('accessory', pick([...$('wear').options].filter((o) => !o.disabled && o.value !== look.chosen).map((o) => o.value)));
  sfx.play('excited');
  react('excited', 2000);
});
$('style').addEventListener('click', () => showLook(true));
$('lookdone').addEventListener('click', () => showLook(false));

const FOLLOWUP_WAIT_MS=7000;
const stopFollowup=(message:string)=>/^(?:ទេ|អត់ទេ|អត់មានទេ|មិនមានទេ|គ្មានទេ|គ្មានអ្វីទេ|ប៉ុណ្ណឹងហើយ|សូមឈប់|ឈប់|អូខេ|អរគុណ(?:ច្រើន)?|no(?: thanks)?|nothing else|stop|thank you)[។!?.]*$/iu.test(message.trim());
const send = (message,voiceTurn=false) => message && ask(() => window.pet.chat(message),voiceTurn);

async function ask(request,voiceTurn=false) {
  if (answering) return;
  const id = ++turnId;
  hush();
  answering = true;
  thinking = true;
  say('អ៊ឹម…', 0);
  render();
  let reply;
  try {
    reply = await request();
  } catch (error) {
    console.warn(error);
    reply = { text: 'សុំទោស ខ្ញុំមិនអាចឆ្លើយបាននៅពេលនេះទេ។ សូមសួរម្តងទៀត។', emotion: 'curious' };
  } finally {
    if (id === turnId) {
      answering = false;
      thinking = false;
      render();
    }
  }
  if (id !== turnId) return;
  if (!reply) return say('សូមសួរម្តងទៀត។');
  if(reply.deferSpeech){bubble.hidden=true;youSaid='';music.resume();updateWake();return;}
  say([reply.text || 'រួចរាល់!', reply.note].filter(Boolean).join('\n\n'));
  if(reply.shutdownPrompt||(voiceTurn&&!reply.action)){clearTimeout(wakeChatHideTimer);}
  if (reply.text && !reply.shutdownPrompt && !panel.hidden && !panel.classList.contains('wake-chat')) {
    bubble.appendChild(document.createElement('br'));
    alertButton('📋 ចម្លង', () => window.pet.copy(chatText(reply.text)));
  }
  if(!reply.action)react(reply.emotion || 'happy', 5000);
  await speak(chatText(reply.text || 'រួចរាល់!'), false, Boolean(reply.quick));
  if (id === turnId) {
    youSaid = ''; music.resume();
    if(reply.shutdownConfirmed){
      try{await (window.pet as any).finishShutdown?.();}catch{const words='ប៉ូមិនអាចបិទម៉ាស៊ីនបានទេ។ សូមពិនិត្យការអនុញ្ញាតរបស់ macOS។';say(words);await speak(words,true,true);}
    }else if(reply.shutdownPrompt){
      // This question is security-sensitive: hear one confirmation only.
      await listen(true,true);
      void (window.pet as any).cancelShutdown?.();
    }else if(voiceTurn&&!reply.action&&id===turnId){
      const prompt=replyLanguage==='en'?'Is there anything else?':'តើបងមានអ្វីបន្ថែមទេ?';
      await voiceIO.prepareFollowupRecording();
      if(id!==turnId){voiceIO.discardPrepared();return;}
      say(prompt);
      await speak(prompt,true,true);
      if(id!==turnId){voiceIO.discardPrepared();return;}
      // No recursion is awaited: the next recording owns its own turn ID.
      setChat(true,'wake');
      void listen(true);
      return;
    }
    updateWake();
  }
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (answering) {say('សូមរង់ចាំចម្លើយមុនបន្តិច។');return;}
  const message = input.value.trim();
  input.value = '';
  send(message);
  if(message)scheduleWakeChatHide();
});
input.addEventListener('input',()=>clearTimeout(wakeChatHideTimer));

// Press once to talk; press again, or just stop talking, to send.
async function listen(followup=false,shutdownConfirm=false) {
  stopSinging(); // talking to the pet ends the song
  music.pause(); // and holds the music while you speak
  if (listening) return voiceIO.stopRecording();
  clearTimeout(wakeChatHideTimer);
  if (answering || writing) dismissTurn();
  const id = ++turnId;
  hush();
  listening = true;
  voiceIO.prepareWakeRecording();
  voiceIO.stopWake();
  window.pet.warmVoice();
  $('mic').classList.add('on');
  say(`${chatName()} កំពុងស្តាប់…`, 0);
  render();
  try {
    youSaid = '';
    const wav = await voiceIO.record((level) => { if (id === turnId) {$('status').style.setProperty('--level',level);$('mic').style.setProperty('--level',level);} },followup?FOLLOWUP_WAIT_MS:undefined);
    if (id !== turnId) return;
    listening = false;
    scheduleWakeChatHide();
    sfx.play('close');
    writing = Boolean(wav);
    render();
    if(!wav&&followup){bubble.hidden=true;closeOutside();return;}
    if (!wav) {const text='ខ្ញុំមិនបានឮសំឡេងទេ។ សូមនិយាយម្តងទៀត។';say(text);await speak(text);return;}
    say('កំពុងបម្លែងសំឡេងជាអក្សរ…', 0);
    const result = await window.pet.transcribe(wav);
    if (id !== turnId) return;
    writing = false;
    render();
    if (result.missing) {const text='សំឡេងមិនទាន់បានកំណត់នៅលើម៉ាស៊ីននេះទេ។';say(text);await speak(text);return;}
    if (result.error) {const text='ខ្ញុំមិនអាចស្តាប់សំឡេងបាន។ សូមសាកម្តងទៀត។';say(text);await speak(text);return;}
    if(followup&&(!result.text||(!shutdownConfirm&&stopFollowup(result.text)))){bubble.hidden=true;closeOutside();return;}
    if (!result.text) {const text='ខ្ញុំមិនទាន់ស្តាប់បានច្បាស់ទេ។';say(text);await speak(text);return;}
    youSaid = result.text;
    $('mic').classList.remove('on');
    await send(result.text,!shutdownConfirm);
  } catch (error) {
    console.error(error);
    if (id === turnId) {const text='មីក្រូហ្វូនមិនអាចដំណើរការ។ សូមពិនិត្យសិទ្ធិ និងចុច Mic ម្តងទៀត។';say(text);await speak(text);}
  } finally {
    if (id !== turnId) return;
    youSaid = '';
    writing = false;
    listening = false;
    $('mic').classList.remove('on');
    music.resume();
    render();
    updateWake();
  }
}

$('mic').addEventListener('click', () => void listen());

const settingsGroups: Record<string,string[]> = {
  'Voice / សំឡេង':['replyIn','language','engine','voiceRate','voiceStyle','englishVoice','speakReplies','speakActions','wakeWord','testvoice','cacheVoice','voice-cache-open','voice-cache-clear'],
  'Music / ចម្រៀង':['ambient-controls','musicMoodMode','musicEvery','singEvery','singVoice'],
  'Po / ចលនា':['activity','walking','follow','stayPut','settings-floor','skillEvery','useModels','effect'],
  'Daily / រំលឹក':['reminderLanguage','speakReminders','breakMinutes','waterMinutes','eyes','eyeInterval','statusMinutes','batteryReminders','battery-test','systemReminders','temperatureReminders','brightnessReminders','dayNap','nightSleep','bedtimeReminders','wakeReminders','sleepStart','sleepEnd','mealReminders','exerciseReminders','exerciseHour','testreminder','hourlyChime','reminders','openday','calendar-sync','calendar-disconnect'],
  'Menu / រូបរាង':['uiTheme','fullChat','size','weather','weatherAmount','settings-customize'],
  'Tools / ជំនួយ':['settings-api','advanced-tools','quiet','autoScan'],
};
$('voice-cache-open').addEventListener('click',async()=>say(await window.pet.voiceCacheOpen()));
$('voice-cache-clear').addEventListener('click',async()=>say(await window.pet.voiceCacheClear()));
$('calendar-sync').addEventListener('click',async()=>say(await window.pet.calendarSync()));
$('calendar-disconnect').addEventListener('click',async()=>say(await window.pet.calendarDisconnect()));
const settingsForm=$('settingsform');
let selectedSettingsGroup='Voice / សំឡេង';
const settingsCards=[];
const allTab=document.createElement('button');allTab.type='button';allTab.textContent='ទាំងអស់';allTab.addEventListener('click',()=>{selectedSettingsGroup='';filterSettings();});$('settings-tabs').append(allTab);
for(const [title,keys] of Object.entries(settingsGroups)){
  const card=document.createElement('section');card.className='settings-card';card.dataset.group=title;
  const header=document.createElement('h3');header.textContent=title.split(' / ')[1]||title;card.append(header);
  for(const key of keys){
    const field=settingsForm.querySelector(`[data-setting="${key}"]`);
    const element=field?.closest('label') || (key==='reminders'?settingsForm.querySelector('[data-reminders]'):document.getElementById(key));
    if(element)card.append(element);
  }
  settingsForm.append(card);settingsCards.push(card);
  const button=document.createElement('button');button.type='button';button.textContent=title.split(' / ')[1]||title;button.addEventListener('click',()=>{selectedSettingsGroup=title;filterSettings();});$('settings-tabs').append(button);
}
function filterSettings(){
  const q=$('settings-search').value.trim().toLowerCase();
  for(const tab of $('settings-tabs').children)tab.classList.toggle('selected',tab.textContent===(selectedSettingsGroup.split(' / ')[1]||'ទាំងអស់'));
  for(const card of settingsCards){let shown=0;for(const field of [...card.children].slice(1)){const match=!q||field.textContent.toLowerCase().includes(q);field.hidden=!match;shown+=Number(match);}card.hidden=!shown||Boolean(!q&&selectedSettingsGroup&&card.dataset.group!==selectedSettingsGroup);}
}
$('settings-search').addEventListener('input',filterSettings);
function showSettings(open) {
  $('settingsform').hidden = !open;
  panel.classList.toggle('settings', open);
  if (open) { bubble.hidden = true; filterSettings(); }
}
window.pet.on('open-settings',(section)=>{selectedSettingsGroup=Object.keys(settingsGroups).find(k=>k.startsWith(section+' / ')) || '';showSettings(true);});
$('options').addEventListener('click', () => { selectedSettingsGroup=''; showSettings(true); });
$('settingsdone').addEventListener('click', () => { dismissTurn(); showSettings(false); });
$('settings-api').addEventListener('click',()=>{showSettings(false);showKeyForm();});
$('settings-customize').addEventListener('click',()=>{showSettings(false);showLook(true);});
$('settings-floor').addEventListener('click',()=>{(window.pet as any).returnToFloor?.();});
$('settingsform').addEventListener('submit', (event) => event.preventDefault());
for (const field of document.querySelectorAll<any>('[data-setting]')) {
  field.addEventListener('change', () => {
    const value = field.type === 'checkbox' ? field.checked
      : ['voiceRate', 'skillEvery', 'singEvery', 'musicEvery','breakMinutes','waterMinutes','eyeInterval','statusMinutes','size','weatherAmount','sleepStart','sleepEnd','exerciseHour'].includes(field.dataset.setting) ? Number(field.value) : field.value;
    window.pet.setSetting(field.dataset.setting, value);
  });
}
// ---- reminders ----

let editing = ''; // the id of the reminder being changed, or '' for a new one
const two = (n) => String(n).padStart(2, '0');
function setWhen(date) {
  $('rdate').value = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  $('rtime').value = `${two(date.getHours())}:${two(date.getMinutes())}`;
}

function fillReminder(reminder?: any) {
  editing = reminder?.id || '';
  $('rtitle').value = reminder?.title || '';
  $('rrepeat').value = reminder?.repeat || 'once';
  $('rearly').value = !reminder||reminder.earlyPercent===20?'percent':String(reminder.early||0);
  if (reminder) {
    $('rdate').value = reminder.date;
    $('rtime').value = reminder.time;
  } else setWhen(new Date(Date.now() + 10 * 60000));
  $('rsave').textContent = editing ? 'រក្សាទុកការកែប្រែ' : 'បន្ថែមការរំលឹក';
}

let reminderOverview:any={routines:[],reminders:[]};
let reminderOverviewBusy=false;
let reminderListSignature='';
function updateReminderClock(){
 if($('reminderform').hidden)return;
 const now=new Date();
 $('rclock').textContent=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(now);
 const lunar=(globalThis as any).poKhmerCalendar?.(now);
 $('rdate-label').textContent=lunar?`${lunar.solar}\n${lunar.short}`:now.toLocaleDateString('km-KH',{weekday:'short',day:'numeric',month:'short'});
 $('rdate-label').title=lunar?.text||'';
 const upcoming=[...reminderOverview.routines.filter(r=>r.enabled).map(r=>({title:r.title,time:r.time,at:r.at})),...reminderOverview.reminders]
   .filter(r=>Number.isFinite(r.at)).sort((a,b)=>a.at-b.at)[0];
 $('rnext').textContent=upcoming?`${upcoming.time} · ${upcoming.title}`:'មិនទាន់មាន';
 const sec=upcoming?Math.max(0,Math.ceil((upcoming.at-now.getTime())/1000)):0;
 const pct=upcoming&&typeof upcoming.startAt==='number'&&upcoming.startAt<upcoming.at?Math.max(0,Math.min(100,Math.ceil((upcoming.at-now.getTime())/(upcoming.at-upcoming.startAt)*100))):null;
 $('rremaining').textContent=!upcoming?'':sec===0?'ដល់ម៉ោងហើយ':`នៅសល់ ${Math.floor(sec/3600)?Math.floor(sec/3600)+' ម៉ោង ':''}${Math.floor(sec%3600/60)} នាទី ${sec%60} វិនាទី${pct===null?'':' · '+pct+'%'}`;
}
async function refreshReminderOverview(){
 if($('reminderform').hidden||reminderOverviewBusy)return;
 reminderOverviewBusy=true;
 try{
 const overview=await (window.pet as any).reminderOverview?.();
 if(!overview||$('reminderform').hidden)return;
 reminderOverview=overview;
 if(overview.health){
  const h=overview.health,km=(n:number)=>String(n).replace(/\d/g,d=>'០១២៣៤៥៦៧៨៩'[Number(d)]);
  $('health-water').textContent=`💧 ផឹកទឹក ${km(h.water)}/${km(h.goal)} ដង`;
  $('health-meals').textContent='អាហារ៖ '+[['meal-breakfast','ព្រឹក'],['meal-lunch','ថ្ងៃ'],['meal-dinner','ល្ងាច']].map(([id,name])=>`${h.mealDone?.[id]?'✓':'○'} ${name}`).join(' · ');
 }
 const signature=JSON.stringify(overview.reminders.map(r=>[r.id,r.at,r.title]));
 if(signature!==reminderListSignature){reminderListSignature=signature;drawReminders(overview.reminders);}
 $('routine-rows').replaceChildren(...overview.routines.map(r=>{
   const row=document.createElement('div');row.className='routine-row';
   const icon=Object.assign(document.createElement('span'),{className:'routine-icon',textContent:r.icon});
   const title=Object.assign(document.createElement('b'),{textContent:r.title});
   const time=Object.assign(document.createElement('time'),{textContent:r.time});
   const status=Object.assign(document.createElement('small'),{textContent:!r.enabled?'បិទ':r.done?'បានរំលឹក':'រង់ចាំ'});
   status.className=r.done?'routine-done':'';
   row.append(icon,title,time,status);return row;
 }));
 updateReminderClock();
 }finally{reminderOverviewBusy=false;}
}
setInterval(updateReminderClock,1000);
setInterval(()=>void refreshReminderOverview(),5000);
$('routine-settings').addEventListener('click',()=>{showReminders(false);selectedSettingsGroup='Daily / រំលឹក';showSettings(true);});
$('routine-preview').addEventListener('click',()=> (window.pet as any).testReminder?.());

function drawReminders(list) {
  $('reminder-empty').hidden=Boolean(list.length);
  $('rlist').replaceChildren(...list.map((reminder) => {
    const row = document.createElement('li');
    const about = document.createElement('div');
    about.append(
      Object.assign(document.createElement('b'), { textContent: reminder.title }),
      Object.assign(document.createElement('small'), { textContent: reminder.when }),
    );
    const button = (label, title, run) => {
      const made = Object.assign(document.createElement('button'), { type: 'button', textContent: label, title });
      made.addEventListener('click', run);
      return made;
    };
    row.append(
      about,
      button('✏️', 'កែសម្រួល', () => { fillReminder(reminder); $('rtitle').focus(); }),
      button('🗑️', 'លុប', async () => {
        drawReminders(await window.pet.deleteReminder(reminder.id));
        if (editing === reminder.id) fillReminder();
      }),
    );
    return row;
  }));
}

async function showReminders(open, id = '') {
  $('reminderform').hidden = !open;
  panel.classList.toggle('reminding', open);
  if (!open) return;
  showDay(false);
  showSettings(false);
  showLook(false);
  bubble.hidden = true;
  $('rnote').textContent = '';
  $('reminderform').scrollTop=0;
  fillReminder();
  const list = await window.pet.reminders();
  if($('reminderform').hidden)return;
  drawReminders(list);
  void refreshReminderOverview();
  fillReminder(list.find((reminder) => reminder.id === id));
  $('rtitle').focus({preventScroll:true});
}
for (const button of document.querySelectorAll<any>('[data-reminders]')) button.addEventListener('click', () => showReminders(true));
$('toolbar-timer').addEventListener('click',()=>showReminders(true));
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-quick-timer]')){
 button.addEventListener('click',()=>{const minutes=Number(button.dataset.quickTimer);window.pet.timer(minutes, `ការរំលឹក ${minutes} នាទី`);});
}
$('reminderdone').addEventListener('click', closeOutside);
for (const button of document.querySelectorAll<any>('[data-in]')) {
  button.addEventListener('click', () => {
    const when = new Date(Date.now() + Number(button.dataset.in) * 60000);
    if (button.dataset.in === 'tomorrow') {
      when.setTime(Date.now());
      when.setDate(when.getDate() + 1);
      when.setHours(9, 0);
    }
    setWhen(when);
  });
}
$('reminderform').addEventListener('submit', async (event) => {
  event.preventDefault();
  const result = await window.pet.saveReminder({
    id: editing, title: $('rtitle').value, date: $('rdate').value, time: $('rtime').value, repeat: $('rrepeat').value, early: $('rearly').value==='percent'?0:Number($('rearly').value),earlyPercent:$('rearly').value==='percent'?20:0,
  });
  $('rnote').textContent = result.error || `✅ បានរក្សាទុក៖ ${result.saved}`;
  if (result.error) return;
  sfx.play('wink');
  drawReminders(result.list);
  void refreshReminderOverview();
  fillReminder();
});
window.pet.on('open-reminders', (id) => {
  setChat(true);
  showReminders(true, id);
});

// ---- to-dos and countdowns ----

function listRow(title, note, buttons) {
  const row = document.createElement('li');
  const about = document.createElement('div');
  about.append(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('small'), { textContent: note }));
  row.append(about, ...buttons.map(([label, name, run]) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label, title: name });
    button.addEventListener('click', run);
    return button;
  }));
  return row;
}

function drawDay({ todos, countdowns }) {
  $('todolist').replaceChildren(...todos.map((text) => listRow(text, '', [
    ['✅', 'Done', async () => { sfx.play('win'); drawDay(await window.pet.removeTodo(text, true)); }],
    ['🗑️', 'Delete', async () => drawDay(await window.pet.removeTodo(text, false))],
  ])));
  $('clist').replaceChildren(...countdowns.map((c) => listRow(c.title, c.when, c.id
    ? [['🗑️', 'Delete', async () => drawDay(await window.pet.removeCountdown(c.id))]]
    : [])));
}

async function showDay(open) {
  $('dayform').hidden = !open;
  panel.classList.toggle('planning', open);
  if (!open) return;
  showReminders(false);
  showSettings(false);
  showLook(false);
  bubble.hidden = true;
  drawDay(await window.pet.day());
  $('todotext').focus();
}
$('openday').addEventListener('click', () => showDay(true));
$('daydone').addEventListener('click', () => showDay(false));
$('dayform').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!$('todotext').value.trim()) return;
  drawDay(await window.pet.addTodo($('todotext').value));
  $('todotext').value = '';
});
async function addCountdown() {
  const result = await window.pet.addCountdown($('ctitle').value, $('cdate').value);
  drawDay(result);
  if (result.added) $('ctitle').value = $('cdate').value = '';
  else $('ctitle').placeholder = 'Name it and pick a coming date';
}
$('cadd').addEventListener('click', addCountdown);
// Enter here adds the countdown, not a task.
for (const id of ['ctitle', 'cdate']) {
  $(id).addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    addCountdown();
  });
}
window.pet.on('open-day', () => {
  setChat(true);
  showDay(true);
});

// The small chat is only icons until you choose to type.
$('type').addEventListener('click', () => {
  if (panel.classList.toggle('typing')) {window.pet.chatOpen(true);requestAnimationFrame(()=>input.focus());}
});

// "Hey Mochi": off unless switched on in the menu, and never while the pet is hidden.
let wakeWord = false;
let checkingWake = false;
let pendingWake: Uint8Array | null = null;
let noticedTimer;
const busyTalking = () => startupNoticeActive || listening || speaking || voicing || answering || writing;

async function onClip(wav) {
  if (busyTalking() || Date.now() < wakeAfter) return;
  if (checkingWake) { pendingWake = wav; return; }
  checkingWake = true;
  const id = turnId;
  clearTimeout(noticedTimer);
  noticed = '';
  showStatus();
  try {
    const heard = await window.pet.wakeCheck(wav);
    if (id !== turnId || !heard || !wakeWord || busyTalking() || Date.now() < wakeAfter) return;
    hush(); // a pending background voice must not block the wake greeting
    music.pause();
    setChat(true,'wake');
    pendingWake = null;
    {
      if (heard.rest && replyLanguage === 'en') { scheduleWakeChatHide(); await send(heard.rest,true); updateWake(); return; }
      const greeting = replyLanguage === 'en' ? "Yes, I'm listening!" : 'បាទ ខ្ញុំស្តាប់។';
      say(greeting, 0);
      // Reuse the live microphone after the greeting, without recording Po.
      voiceIO.prepareWakeRecording();
      window.pet.warmVoice();
      voiceIO.stopWake();
      try {
        await speak(greeting, true, true);
        if (id === turnId && !busyTalking() && wakeWord && !panel.hidden) await listen();
      } finally { voiceIO.discardPrepared(); updateWake(); }
    }
  } finally {
    checkingWake = false;
    const next = pendingWake; pendingWake = null;
    if (id === turnId && next && wakeWord && !busyTalking() && Date.now() >= wakeAfter) void onClip(next);
  }
}

let wakeRetryAfter=0;
function updateWake() {
  if(Date.now()<wakeRetryAfter)return;
  if (wakeWord && !musicOn && !document.hidden && !busyTalking() && Date.now() >= wakeAfter) voiceIO.startWake(onClip).catch((error) => {wakeRetryAfter=Date.now()+15000;say('មីក្រូហ្វូនមិនអាចដំណើរការ។ សូមពិនិត្យសិទ្ធិមីក្រូហ្វូន។');});
  else voiceIO.stopWake();
}
document.addEventListener('visibilitychange', updateWake);
// Recover wake detection after a notice or temporary microphone interruption.
setInterval(()=>{if(!checkingWake)updateWake();},1500);
$('gear').addEventListener('click', () => {
  if ($('keyform').hidden) showKeyForm();
  else {
    $('keyform').hidden = true;
    panel.classList.remove('keys');
  }
});
$('getkey').addEventListener('click', () => window.pet.openKeyPage($('service').value));
for (const button of document.querySelectorAll<any>('[data-minutes]')) {
  button.addEventListener('click', () => {
    window.pet.timer(Number(button.dataset.minutes), $('rtitle').value.trim()||input.value);
    $('rtitle').value='';input.value = '';
    void refreshReminderOverview();
  });
}
async function updateKeyStatus() {
  const service=$('service').value;
  const status=$('key-status');
  if(!status || !(window.pet as any).keyStatus)return;
  status.textContent='កំពុងពិនិត្យ…';
  const exists=await (window.pet as any).keyStatus(service);
  if($('service').value===service)status.textContent=exists?'✓ API key រក្សាទុករួច':'មិនទាន់រក្សាទុក API key';
}
async function showCustomFields(){
  const mode=$('service').value,custom=mode.startsWith('custom-');
  $('custom-fields').hidden=!custom;
  $('getkey').hidden=custom;
  if(!custom)return;
  const config=await (window.pet as any).customConfig?.(mode);
  if($('service').value!==mode)return;
  $('custom-base').value=config?.base||'';
  $('custom-model').value=config?.model||'';
  $('custom-enable').checked=!!config?.enabled;
  $('custom-enable').parentElement.hidden=mode!=='custom-local';
  $('custom-base').placeholder=mode==='custom-local'?'http://127.0.0.1:11434/v1':'https://api.example.com/v1';
  $('custom-note').textContent=mode==='custom-local'?'OpenAI-compatible · 127.0.0.1 only. API key optional.':'Online config only · No queries are sent yet.';
  $('key').placeholder='API key (blank keeps saved key)';
}
$('service').addEventListener('change',()=>{void updateKeyStatus();void showCustomFields();});
$('keyform').addEventListener('submit', async (event) => {
  event.preventDefault();
  const key = $('key').value;
  $('key').value = '';
  say('កំពុងពិនិត្យ…', 0);
  const mode=$('service').value;
  const message = mode.startsWith('custom-')&& (window.pet as any).saveCustom ? await (window.pet as any).saveCustom(mode,$('custom-base').value,$('custom-model').value,key,$('custom-enable').checked) : await window.pet.saveKey(mode, key);
  say(message);
  void updateKeyStatus();
  if (message.startsWith('Key ')) {
    $('keyform').hidden = true;
    panel.classList.remove('keys');
  }
});

for (const button of document.querySelectorAll<any>('[data-clip]')) {
  button.addEventListener('click', () => ask(() => window.pet.clip(button.dataset.clip)));
}
$('see').addEventListener('click', () => {
  if (answering) return;
  const question = input.value.trim();
  input.value = '';
  ask(() => window.pet.look(question));
});
$('file').addEventListener('click', () => ask(() => window.pet.file()));
$('task').addEventListener('click', () => {showSettings(false);showDay(true);});

const HANDS = ['✊', '✋', '✌️'];
$('game').addEventListener('click', () => {
  showSettings(false);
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
  const waterButton=document.querySelector<HTMLButtonElement>('#actions [data-care=water]');
  if(waterButton&&state.petWater){waterButton.title=`ផឹកទឹក ${state.petWater.count}/${state.petWater.limit}`;waterButton.setAttribute('aria-label',waterButton.title);}
  const sleepShortcut=$('sleep-shortcut');
  sleepShortcut.textContent=sleeping?'☀️':'🌙';
  sleepShortcut.title=sleeping?'ភ្ញាក់':'ដេក';
  sleepShortcut.setAttribute('aria-label',sleepShortcut.title);
  sleepShortcut.setAttribute('aria-pressed',String(sleeping));
  creature.dataset.sleepPose=state.sleepPose==='seated'?'seated':'normal';
  if (creature.dataset.kind !== state.kind) drawAnimal2D(state.kind);
  if(!state.threeD || !state.settings.useModels) creature.dataset.load='ready';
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
  Object.assign(creature.dataset, { models: state.settings.useModels, second: state.second, pattern: state.pattern, surface: state.surface });
  creature.dataset.build = state.build;
  showChoices(state);
  for (const part of ['skin', 'belly', 'limb', 'leaf']) {
    document.documentElement.style.setProperty(`--${part}`, (THEMES[state.theme] || THEMES.mint)[part]);
  }
  sfx.enable(state.sounds);
  chosenEffect = state.effect;
  replyLanguage = state.settings.replyIn;
  musicMoodMode=state.settings.musicMoodMode||'auto';
  speakActionsEnabled = Boolean(state.settings.speakActions);
  if (sleeping || !effectTimer) petEffects.set(sleeping ? 'none' : state.effect);
  englishVoice = state.settings.englishVoice;
  singVoice = state.settings.singVoice;
  for (const field of document.querySelectorAll<any>('[data-setting]')) {
    const value = state.settings[field.dataset.setting];
    if (field.type === 'checkbox') field.checked = value;
    else field.value = value;
  }
  panel.classList.toggle('compact', !state.fullChat);
  document.documentElement.dataset.uiTheme=state.settings.uiTheme||'auto';
  if (wakeWord !== state.wakeWord) {
    wakeWord = state.wakeWord;
    updateWake();
  }
  input.placeholder = `សួរ${chatName()} អ្វីក៏បាន…`;
  for (const key of ['fullness', 'energy', 'happiness']) $(key).value = state.stats[key];
  render();
});

window.pet.on('prepare-walk', ({direction, settle}) => {
  clearTimeout(reactionTimer);
  reaction = null;
  preparingWalk = true;
  dustOff = Boolean(settle);
  roamingRest = false;
  walking = running = sprinting = false;
  creature.dataset.direction = String(Math.sign(direction));
  render();
});
window.pet.on('roam-rest', () => { roamingRest = true; render(); });
window.pet.on('walk', (direction) => {
  preparingWalk = false;
  dustOff = false;
  if(direction) roamingRest = false;
  if(direction) { clearTimeout(reactionTimer); reaction = null; }
  walking = direction !== 0;
  running = Math.abs(direction) >= 2;
  sprinting = Math.abs(direction) === 3;
  creature.dataset.direction = String(Math.sign(direction));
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
let replyLanguage = 'km';
let speakActionsEnabled=true;
let effectTimer = null;
function express(name) {
  const [, baseMs, english, khmer, effect] = FEELINGS[name];
  const ms=Math.max(baseMs,manualReactionUntil-Date.now());
  // A reply that is still showing stays up.
  if (bubble.hidden) say(replyLanguage === 'en' ? english : khmer, ms);
  showEffect(effect, ms);
  if(speakActionsEnabled && !listening && !speaking && !voicing) void speak(replyLanguage==='en'?english:khmer,true);
}

// An effect for a moment, then back to the chosen one.
function showEffect(effect: string | null, ms?: number) {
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
  if (Date.now()<manualReactionUntil || preparingWalk || reaction || sleeping || walking || running || answering || listening || speaking || voicing || press || musicOn || ambientOn || !panel.hidden) return;
  const choices = mood === 'sleepy' || mood === 'tired' ? ['yawning','exhausted','sitting'] : mood === 'content' ? ['sitting','stretching','love','curious']
    : mood === 'sad' || mood === 'hungry' ? ['sad', 'worried', 'crying', 'confused']
      : mood === 'happy' ? ['happy','laughing','love','celebrating','curious','stretching']
      : ['wink', 'wink', 'curious', 'curious', 'curious', 'stretching', 'stretching', 'yawning', 'jumping', 'excited', 'dancing', 'spinning', 'butterfly', 'ball', 'proud', 'laughing', 'bored'];
  const fresh = choices.filter((c) => c !== lastPick);
  // Now and then it shows off one of its own skills, but never one that travels far.
  const own = (PET_SKILLS[creature.dataset.kind] || []).filter((name) => creature.dataset.kind==='panda'?['sitting','playfeet','scratchbelly','standing','wave','dancing','jumping','spinning','nodding','shakinghead','lookingaround','climbing','waterplay'].includes(name):!['running','fly','swim','hop','sing','sprinting'].includes(name));
  const pool = ['sleepy','tired','hungry','sad','content'].includes(mood) || !own.length || Math.random() < 0.6 ? (fresh.length ? fresh : choices) : own;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  lastPick = pick;
  const duration=(window as any).actionDuration?.(pick)||Math.max(5500,TRICKS[pick]||6000);
  const auto=(window.pet as any).autoGesture;
  if(auto&&!auto(pick,duration))return;
  react(pick,duration);
}
planFidget();

window.pet.on('manual-action',({name,duration})=>{
  clearTimeout(feedSpeechTimer);
  clearTimeout(manualActionTimer);
  clearTimeout(reactionTimer);
  reaction=null;
  stopSinging();
  showEffect(null);
  preparingWalk=walking=running=sprinting=landing=dustOff=roamingRest=false;
  delete creature.dataset.manualAction;
  delete creature.dataset.manualDuration;
  manualReactionUntil=0;
  if(name && duration>0){
    manualReactionUntil=Date.now()+duration;
    creature.dataset.manualAction=name;
    creature.dataset.manualDuration=String(duration);
    creature.dataset.manualRevision=String(Number(creature.dataset.manualRevision||0)+1);
    manualActionTimer=setTimeout(()=>{delete creature.dataset.manualAction;delete creature.dataset.manualDuration;manualReactionUntil=0;render();},duration);
  }
  render();
});
window.pet.on('react', (what) => {
  // Petting and eating have their own names; tricks and the rest match theirs.
  if (what.startsWith('sing')) return singRequest(what);
  if (what === 'speaking') {
    if(startupNoticeActive||speaking||voicing||listening||answering)return;
    clearTimeout(reactionTimer);reaction=null;preparingWalk=walking=running=sprinting=false;
    const words = replyLanguage==='en' ? ['Hello! I am Po. How is your day going?','I am happy to spend time with you.','Let us take a little break together.'] : ['សួស្តី! ខ្ញុំឈ្មោះ Po។ ថ្ងៃនេះអ្នកសុខសប្បាយទេ?', 'ខ្ញុំរីករាយណាស់ដែលបាននៅជាមួយអ្នក។','យើងសម្រាកបន្តិចជាមួយគ្នាទៅ។'];
    const text=words[Math.floor(Math.random()*words.length)];
    say(text,10000);talk(4500);void speak(text,true);return;
  }
  if (what !== 'pet' && !listening) sfx.play(what === 'feed' ? 'eat' : what === 'tired' ? 'yawning' : what);
  if (Object.hasOwn(FEELINGS, what)) express(what);
  if (what === 'feed') {
    creature.dataset.eatPose=['sit','eat'].includes(creature.dataset.currentPose)?'sit':'stand';
    const eatDuration=(window as any).actionDuration?.('feed')||12800;
    react('eating', eatDuration);
    clearTimeout(feedSpeechTimer);
    // Wait for both full pick-up and chewing cycles. A later action cancels this timer.
    feedSpeechTimer=setTimeout(()=>{
      if(sleeping)return;
      const words=replyLanguage==='en'?'So delicious!':'ឆ្ងាញ់ណាស់!';
      react('happy',2500);
      say(words);
      if(speakActionsEnabled&&!speaking&&!voicing&&!listening&&!startupNoticeActive)void speak(words,true,true);
    },eatDuration+100);
  } else if (what === 'tired') {
    react('yawning', 2500);
    say('So tired… let me rest a bit. 💤', 3500);
  } else if (what === 'play') {
    react('happy', 3000);
    say(replyLanguage==='en'?'Wheee!':'សប្បាយណាស់!', 2500);
    if(speakActionsEnabled&&!speaking&&!voicing&&!listening&&!startupNoticeActive)void speak(replyLanguage==='en'?'This is fun!':'សប្បាយណាស់!',true);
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

function alertButton(label: string, action?: () => void) {
  const button = document.createElement('button');
  button.textContent = label;
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    bubble.hidden = true;
    action?.();
  });
  bubble.appendChild(button);
}

let reminderQueue=Promise.resolve();
// The initial greeting and local review are separate sequential utterances.
window.pet.on('startup-notice',({phase,text,quiet})=>{
 startupNoticeActive=true;voiceIO.stopWake();
 reminderQueue=reminderQueue.catch(()=>{}).then(async()=>{
   try{
     while(listening||answering||voicing||speaking)await new Promise(resolve=>setTimeout(resolve,150));
     say(text);
     if(!quiet)await speak(text,true,true);
     await new Promise(resolve=>setTimeout(resolve,BUBBLE_GRACE_MS));
   }finally{if(phase==='review'){startupNoticeActive=false;updateWake();}(window.pet as any).startupPhaseDone?.(phase);}
 });
});

type CareNotice={text:string;quiet?:boolean;sound?:boolean;reminderVoice?:boolean;noticeId?:number;careQuestion:{id:number;kind:string}};
const careCard=$('care-question');
let activeCare:CareNotice|null=null,careCardShown=0,careVoiceId=0,careClosing=false;
let careHideTimer:ReturnType<typeof setTimeout>|undefined;
const CARE_CARD_VISIBLE_AFTER_SPEECH=3000;
const careQueue:CareNotice[]=[];
function reminderFinished(id:number|undefined,displayed=true){if(id!==undefined)(window.pet as any).reminderFinished?.(id,displayed);}

function showCareQuestion(notice:CareNotice){
 const id=notice.careQuestion.id;
 if(!(window.pet as any).careQuestionActive?.(id)){reminderFinished(notice.noticeId,false);return;}
 if(activeCare&&activeCare.careQuestion.id!==id){
   if(!careQueue.some(q=>q.careQuestion.id===id))careQueue.push(notice);
   return;
 }
 if(!activeCare){activeCare=notice;careClosing=false;}
 if(careClosing){reminderFinished(notice.noticeId,false);return;}
 clearTimeout(careHideTimer);careCardShown=Date.now();
 $('care-question-text').textContent=chatText(notice.text);
 $('care-done').disabled=false;$('care-later').disabled=false;
 careCard.hidden=false;
 reminderQueue=reminderQueue.catch(()=>{}).then(async()=>{
   while((listening||answering||voicing||speaking)&& (window.pet as any).careQuestionActive?.(id))await new Promise(resolve=>setTimeout(resolve,150));
   if(!(window.pet as any).careQuestionActive?.(id)||activeCare?.careQuestion.id!==id||careClosing){reminderFinished(notice.noticeId);return;}
   if(notice.sound)sfx.play('wink');
   try{
     if(!notice.quiet&&notice.reminderVoice===true){
       const playing=speak(notice.text,true,true);careVoiceId=speechId;await playing;
     }
   } finally{
     careVoiceId=0;
     // The card is an unanswered question, not a permanent overlay.
     if(activeCare?.careQuestion.id===id&&!careClosing){
       clearTimeout(careHideTimer);
       careHideTimer=setTimeout(()=>{
         if(activeCare?.careQuestion.id===id&&!careClosing){
           careCard.hidden=true;activeCare=null;careClosing=false;
           const next=careQueue.shift();if(next)showCareQuestion(next);
         }
       },CARE_CARD_VISIBLE_AFTER_SPEECH);
     }
     (window.pet as any).careQuestionSpoken?.(id);reminderFinished(notice.noticeId);
   }
 });
}
$('care-later').addEventListener('click',()=>{
 if(!activeCare||careClosing)return;
 (window.pet as any).answerCareQuestion?.(activeCare.careQuestion.id,false);
 $('care-later').disabled=true;
});
$('care-done').addEventListener('click',()=>{
 if(!activeCare||careClosing)return;
 careClosing=true;$('care-done').disabled=true;$('care-later').disabled=true;
 (window.pet as any).answerCareQuestion?.(activeCare.careQuestion.id,true);
});
window.pet.on('care-question-done',({id,text,quiet})=>{
 if(activeCare?.careQuestion.id!==id){const at=careQueue.findIndex(q=>q.careQuestion.id===id);if(at>=0){const [removed]=careQueue.splice(at,1);reminderFinished(removed.noticeId,false);}return;}
 careClosing=true;clearTimeout(careHideTimer);
 if(careVoiceId&&careVoiceId===speechId){hush();updateWake();}
 if(!text){careCard.hidden=true;activeCare=null;careClosing=false;const next=careQueue.shift();if(next)showCareQuestion(next);return;}
 // A confirmation is acknowledged once, ahead of the next queued question.
 const acknowledgement=reminderQueue=reminderQueue.catch(()=>{}).then(async()=>{
   while(listening||answering||voicing||speaking)await new Promise(resolve=>setTimeout(resolve,150));
   say(text);react('happy',2200);
   if(!quiet)await speak(text,true,true);
 });
 setTimeout(async()=>{
   if(activeCare?.careQuestion.id!==id)return;
   careCard.hidden=true;
   await acknowledgement.catch(()=>{});
   if(activeCare?.careQuestion.id!==id)return;
   activeCare=null;careClosing=false;
   const next=careQueue.shift();if(next)showCareQuestion(next);
 },Math.max(0,3000-(Date.now()-careCardShown)));
});

let currentBatterySpeech:{token:number;speech:number;bubble:number}|null=null;
window.pet.on('cancel-battery-warning',token=>{
 if(currentBatterySpeech?.token!==token)return;
 const current=currentBatterySpeech;currentBatterySpeech=null;
 if(current.speech===speechId){hush();if(current.bubble===bubbleId)bubble.hidden=true;updateWake();}
});
window.pet.on('alert', ({ text, snooze, sound, quiet, action, reminderVoice, batteryToken, careQuestion, noticeId }) => {
  if(careQuestion){showCareQuestion({text,sound,quiet,reminderVoice,careQuestion,noticeId});return;}
  if(batteryToken){
    reminderQueue=reminderQueue.catch(()=>{}).then(async()=>{
      // Do not interrupt the user's recording or active chat reply. Pending
      // requests are checked again after a charger is connected.
      while((listening||answering||voicing||speaking)&& (window.pet as any).batteryWarningActive?.(batteryToken))await new Promise(resolve=>setTimeout(resolve,150));
      if(!(window.pet as any).batteryWarningActive?.(batteryToken)){reminderFinished(noticeId,false);return;}
      say(text);react('surprised',1200);if(sound)voiceIO.chime();
      const playing=speak(text,true,true);
      currentBatterySpeech={token:batteryToken,speech:speechId,bubble:bubbleId};
      try{await playing;}finally{
        if(currentBatterySpeech?.token===batteryToken)currentBatterySpeech=null;
        (window.pet as any).batteryWarningDone?.(batteryToken);reminderFinished(noticeId);
      }
    });
    return;
  }
  const display=()=>{
    say(text, snooze ? 120000 : 30000);
    if (snooze) {
      bubble.appendChild(document.createElement('br'));
      for (const minutes of [3, 5, 10]) alertButton(`+${minutes}m`, () => window.pet.timer(minutes, snooze));
      alertButton('OK');
    }
    if (action === 'water') {
      bubble.appendChild(document.createElement('br'));
      alertButton('ផឹករួច', () => window.pet.care('water'));
    }
    if(sound)voiceIO.chime();react('surprised',1200);
  };
  if(noticeId!==undefined){
    // Display and voice belong to the same queued message; don't interrupt a chat or recording.
    reminderQueue=reminderQueue.catch(()=>{}).then(async()=>{
      try{
        while(listening||answering||voicing||speaking)await new Promise(resolve=>setTimeout(resolve,150));
        display();
        if(!quiet&&reminderVoice===true)await speak(text,true,true);
        else await new Promise(resolve=>setTimeout(resolve,BUBBLE_GRACE_MS));
      }finally{reminderFinished(noticeId);}
    });
  }else{
    display();
    if(!quiet&&reminderVoice===true)reminderQueue=reminderQueue.catch(()=>{}).then(()=>speak(text,true,true));
    else if(!quiet&&reminderVoice===undefined)void speak(text,false,true);
  }
});


window.pet.on('usage', (text) => {
  $('usage').textContent = text.replace(/\s*·\s*/g,'  ');$('usage').title=text;
});

window.pet.on('badge', (text) => {
  const normalized=String(text).replace(/\u00a0/g,' ');
  const time=normalized.match(/⏰\s*(\d+:\d{2})(?:\s*·\s*(\d+%))?/u);
  const timer=$('toolbar-timer');timer.hidden=!time;$('toolbar-presets').hidden=Boolean(time);
  timer.textContent=time?[time[1]+' នាទី',time[2]].filter(Boolean).join(' · '):'';
  const rest=time?normalized.replace(time[0],'').replace(/^\s*·\s*|\s*·\s*$/g,'').trim():normalized;
  $('info').textContent=rest;$('info').title=rest;$('metricline').classList.remove('has-countdown');
});

// Only the window can read the battery.
navigator.getBattery?.().then((battery) => {
  const report = () => window.pet.battery({ level: battery.level, charging: battery.charging });
  battery.addEventListener('levelchange', report);
  battery.addEventListener('chargingchange', report);
  report();
});

window.pet.on('open-chat', (mode) => {setChat(true);if(mode==='typing'){panel.classList.add('typing');requestAnimationFrame(()=>input.focus());}});
window.pet.on('action-ack',text=>{if(startupNoticeActive||speaking||voicing){const until=Date.now()+120000;const later=()=>{if(Date.now()>until)return;if(startupNoticeActive||speaking||voicing||listening||answering)setTimeout(later,250);else{say(text);void speak(text,true,true);}};later();return;}say(text);if(!listening&&!answering)void speak(text,true,true);});

let ambientOn = false;
let ambientMood='calm',playlistMood='calm',musicMoodMode='auto';
const ambientInputs = new Map<string,{stream:MediaStream,ctx:AudioContext,analyser:AnalyserNode,values:Float32Array<ArrayBuffer>,probe:()=>{mood:string;rms:number}}>();
let soundFrames = 0, silentFrames = 0;
function ambientState(active:boolean) {
  if (active===ambientOn) return;
  ambientOn=active; window.pet.ambientMusic(active);
  if(active) { clearTimeout(reactionTimer); reaction=null; walking=running=sprinting=preparingWalk=false; }
  render();
}
function releaseAmbient(which:string) {
  const input=ambientInputs.get(which);
  if(input){ambientInputs.delete(which);input.stream.getTracks().forEach(t=>t.stop());void input.ctx.close();}
  $('ambient-'+which).textContent=which==='mic'?'🎙 មីក្រូហ្វូន៖ បិទ':'♫ សំឡេងម៉ាស៊ីន៖ បិទ';
  if(!ambientInputs.size){soundFrames=silentFrames=0;ambientState(false);}
}
async function toggleAmbient(which:string) {
  if(ambientInputs.has(which)) return releaseAmbient(which);
  try {
    const stream=which==='mic' ? await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false},video:false}) :
       await navigator.mediaDevices.getDisplayMedia({video:true,audio:{restrictOwnAudio:true,suppressLocalAudioPlayback:false} as any});
    stream.getVideoTracks().forEach(t=>t.stop());
    if(!stream.getAudioTracks().some(t=>t.readyState==='live')) {stream.getTracks().forEach(t=>t.stop());throw new Error('No system audio track. Enable Mac System Audio Recording permission.');}
    const ctx=new AudioContext();await ctx.resume();
    const analyser=ctx.createAnalyser();analyser.fftSize=2048;
    ctx.createMediaStreamSource(stream).connect(analyser);
    ambientInputs.set(which,{stream,ctx,analyser,values:new Float32Array(analyser.fftSize),probe:window.musicMoodProbe(analyser)});
    stream.getAudioTracks().forEach(t=>t.addEventListener('ended',()=>releaseAmbient(which)));
    $('ambient-'+which).textContent=which==='mic'?'🎙 មីក្រូហ្វូន៖ បើក':'♫ សំឡេងម៉ាស៊ីន៖ បើក';
    $('ambient-status').textContent='កំពុងស្តាប់សំឡេងក្នុងម៉ាស៊ីន។';
  } catch(error){$('ambient-status').textContent=error.message; releaseAmbient(which);}
}
$('ambient-mic').addEventListener('click',()=>toggleAmbient('mic'));
$('ambient-mac').addEventListener('click',()=>toggleAmbient('mac'));
$('ambient-both').addEventListener('click',async()=>{
 if(ambientInputs.has('mac')&&ambientInputs.has('mic')){releaseAmbient('mac');releaseAmbient('mic');return;}
 if(!ambientInputs.has('mac'))await toggleAmbient('mac');if(!ambientInputs.has('mic'))await toggleAmbient('mic');
});
setInterval(()=>{
  if(!ambientInputs.size)return;
  let level=0;let nextMood='calm';
  for(const {probe} of ambientInputs.values()){const sample=probe();if(sample.rms>level){level=sample.rms;nextMood=sample.mood;}}
  if(nextMood!==ambientMood){ambientMood=nextMood;render();}
  $('ambient-status').textContent='អារម្មណ៍តាមសំឡេង៖ '+({'calm':'ស្ងប់','energetic':'សកម្ម','sad':'ក្រៀមក្រំ'}[ambientMood]||'ធម្មតា');
  $('ambient-both').textContent=ambientInputs.size===2?'បិទប្រភពទាំងពីរ':'បើកប្រភពទាំងពីរ';
  if(level>.008&&!speaking&&!listening&&!musicOn){soundFrames++;silentFrames=0;} else {silentFrames++;soundFrames=Math.max(0,soundFrames-1);}
  if(soundFrames>=6)ambientState(true);
  if(silentFrames>=20)ambientState(false);
},120);
window.addEventListener('beforeunload',()=>{for(const k of ambientInputs.keys())releaseAmbient(k);});
let musicOn = false;
music.watch((title, index, count) => {
  const playing = title !== null;
  if (playing) {playlistMood=window.musicMoodTitle(title)||'calm';say(`🎵 ${index + 1}/${count}  ${title}`, 8000);render();}
  if (playing === musicOn) return;
  musicOn = playing;
  if(playing){clearTimeout(reactionTimer);reaction=null;walking=running=sprinting=preparingWalk=false;}
  showEffect(playing ? 'notes' : null, 24 * 3600000);
  window.pet.musicState(playing);
  updateWake(); // the microphone would only hear the song
  render();
}, () => {}, (mood)=>{if(mood!==playlistMood){playlistMood=mood;render();}});
window.pet.on('music', ({ action, index }) => {
  if (action === 'stop') return music.stop();
  if (action === 'next') return music.next();
  // By itself it plays a single song, and never over you.
  if (action === 'one') return listening || speaking || answering ? undefined : music.play(index, true);
  stopSinging();
  hush();
  music.play(index);
});
window.pet.on('ask', (prompt) => send(prompt));

// The system's English voices arrive a moment after the page does.
let englishVoice = '';
function listVoices() {
  const names = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.startsWith('en')).map((v) => v.name);
  $('voices').replaceChildren(new Option('លំនាំដើម', ''), ...names.map((name) => new Option(name, name)));
  $('voices').value = englishVoice;
}
speechSynthesis.addEventListener('voiceschanged', listVoices);
listVoices();
$('battery-test').addEventListener('click',()=> (window.pet as any).testBatteryWarning?.());
$('testreminder').addEventListener('click',()=> (window.pet as any).testReminder?.());
$('testvoice').addEventListener('click', () => speak(
  document.querySelector<any>('[data-setting="replyIn"]').value === 'en' ? 'Hello! This is how I sound.' : 'សួស្តី! នេះជាសំឡេងរបស់ខ្ញុំ។',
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

let petClickWasDrag=false,petClickBlocked=false;
function faceUser(){
  attentionUntil=Date.now()+3200;
  clearTimeout(attentionTimer);attentionTimer=setTimeout(render,3220);
  render();
}
window.pet.on('attention',faceUser);
creature.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || (event.target as Element).closest('#feed-shortcut')) return;
  petClickWasDrag=false;
  faceUser();(window.pet as any).attend?.();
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
  petClickWasDrag=dragging||event.type!=='pointerup';
  press = null;
  if (shakes >= 5) {
    react('dizzy', TRICKS.dizzy);
    sfx.play('dizzy');
  }
  if (dragging) window.pet.drag(false);
  else if (event.type === 'pointerup') window.pet.care('wake-pet');
  render();
  updateClickThrough(event.clientX, event.clientY);
}

creature.addEventListener('pointerup', release);
creature.addEventListener('pointercancel', release);
creature.addEventListener('lostpointercapture', release);

// Rubbing the mouse back and forth over the pet, without clicking, is petting too.
let stroke = { x: 0, way: 0, turns: [], last: 0 };
window.addEventListener('pointermove', (event) => {
  if (press || !onSolid(event.clientX, event.clientY) || !(event.target as Element).closest?.('#creature')) return;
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

creature.addEventListener('click',(event)=>{
 if(petClickWasDrag||(event.target as Element).closest('#feed-shortcut')||event.button!==0)return;
 const choice=(window as any).petPanelClick(!panel.hidden,event.detail,petClickBlocked);
 petClickBlocked=choice.blocked;
 if(choice.action==='close')closeOutside();
 if(choice.action==='open'){setChat(true);panel.classList.add('typing');requestAnimationFrame(()=>input.focus());}
});
window.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  const bounds=creature.getBoundingClientRect();
  window.pet.menu({x:event.clientX,y:event.clientY,floor:bounds.bottom,right:bounds.right});
});

for (const button of document.querySelectorAll<any>('[data-care]')) {
  button.addEventListener('click', () => window.pet.care(button.dataset.care));
}
$('close').addEventListener('click', () => setChat(false));
bubble.addEventListener('click', () => { if (!answering) bubble.hidden = true; });
// Closing by an outside click hides the controls without cutting off Po's spoken
// answer; explicit Escape/close still stops an active turn.
function closeOutside(){
  clearTimeout(wakeChatHideTimer);
  if(panel.hidden)return;
  panel.hidden=true;
  panel.classList.remove('typing','keys','wake-chat');
  $('keyform').hidden=true;
  showLook(false);showSettings(false);showReminders(false);showDay(false);
  showStatus();
  window.pet.chatOpen(false);
}
window.pet.on('close-outside',closeOutside);
window.addEventListener('pointerdown',event=>{
  if(!panel.hidden && event.button===0 && !(event.target as Element)?.closest?.('#panel,#bubble,#status,#care-question,#creature'))closeOutside();
});
// Mere focus loss is not a click, especially while the floating panel is opening.
window.addEventListener('keydown', (event) => { if (event.key === 'Escape') setChat(false); });

window.addEventListener('load', render);
window.pet.ready();
// The main process supplies the time-aware greeting, not a duplicate startup message.
render();
