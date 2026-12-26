// What each pet can do. Used by the window and the main process.

(() => {
  // name: [menu label, how long in ms]
  const SKILLS = {
    nodding: ['🙂 ងក់ក្បាល', 3200], shakinghead: ['🙃 ងាកក្បាលបដិសេធ', 3200], lookingaround: ['👀 មើលជុំវិញ', 3200],
    playfeet: ['🐾 អង្គុយលេងជើងខ្លួនឯង', 9000], scratchbelly: ['🐼 អេះពោះលេង', 8500],
    sitting: ['🧘 Sit', 10000], standing: ['🧍 Stand', 10000], wave: ['👋 Wave', 3000], running: ['🏃 Run', 0], sprinting: ['💨 Sprint', 0], climbing: ['🪵 Climb stump', 9600], waterplay: ['💦 Play in water', 10700], fly: ['🕊️ Fly', 5000], swim: ['🏊 Swim', 5000], hop: ['🐾 Hop along', 4000],
    roll: ['🔄 Roll over', 2400], flip: ['🤸 Backflip', 1600], sing: ['🎤 Sing', 8000], roar: ['📢 Roar', 2500],
    dig: ['⛏️ Dig', 4000], hide: ['🫣 Hide', 3500], magic: ['✨ Magic', 4500], fire: ['🔥 Breathe fire', 3500],
    splash: ['💦 Splash', 3500], dancing: ['💃 Dance', 6000], jumping: ['🦘 Jump', 3300], spinning: ['🌀 Spin', 3000],
    butterfly: ['🦋 Call a butterfly', 7000], ball: ['⚽ Juggle a ball', 6000],
    kiss: ['😘 Blow a kiss', 3000], sneeze: ['🤧 Sneeze', 2200], balloon: ['🎈 Float with a balloon', 5000],
    skate: ['🛹 Skateboard', 5000], read: ['📖 Read a book', 6000], guitar: ['🎸 Play guitar', 6000],
    rainbow: ['🌈 Make a rainbow', 4500], snack: ['🍪 Have a snack', 4000], exercise: ['🏋️ Exercise', 5000],
    bubbles: ['🫧 Blow bubbles', 5000], photo: ['📸 Take a selfie', 3000], yoga: ['🧘 Yoga', 6000],
  };
  const EXTRA = ['kiss', 'sneeze', 'balloon', 'skate', 'read', 'guitar', 'rainbow', 'snack', 'exercise', 'bubbles', 'photo', 'yoga'];

  const PET_SKILLS = Object.fromEntries(Object.entries({
    sprout: 'magic dancing hop butterfly sing spinning hide jumping',
    cat: 'running roll flip hide ball sing jumping dancing',
    bunny: 'hop running dig jumping flip hide dancing butterfly',
    bear: 'roar roll dancing splash dig running ball sing',
    fox: 'running hide dig flip jumping roll butterfly dancing',
    dragon: 'fly fire roar magic spinning flip running dancing',
    panda: 'sitting playfeet scratchbelly standing running sprinting climbing waterplay wave dancing sing jumping spinning nodding shakinghead lookingaround',
    frog: 'hop swim splash jumping sing flip hide dancing',
    penguin: 'swim splash roll dancing sing spinning jumping hop',
    chick: 'fly hop sing dig dancing running jumping butterfly',
    pig: 'roll splash dig running dancing sing ball jumping',
    koala: 'hide dancing sing roll jumping butterfly ball spinning',
    mouse: 'running hide dig hop flip roll sing dancing',
    unicorn: 'fly magic running dancing jumping spinning butterfly sing',
    owl: 'fly sing magic spinning hide dancing hop butterfly',
    axolotl: 'swim splash spinning roll hide dancing magic flip',
    deer: 'running jumping hop dancing hide butterfly sing spinning',
    sheep: 'hop jumping roll sing dancing running butterfly hide',
    bee: 'fly sing spinning dancing flip magic butterfly hide',
    octopus: 'swim splash spinning dancing hide ball roll magic',
    puppy: 'running roll dig ball flip sing splash jumping',
    tiger: 'roar running flip jumping swim roll hide dancing',
    lion: 'roar running jumping roll dig dancing sing hide',
    seal: 'swim splash ball spinning roll sing dancing flip',
    whale: 'swim splash sing spinning roll dancing magic fly',
    shark: 'swim splash roar spinning flip hide running dancing',
    crab: 'dig hide swim splash dancing running spinning roll',
    butterfly: 'fly magic dancing spinning sing hide flip hop',
    elephant: 'splash roar dancing ball swim sing roll magic',
    giraffe: 'running dancing jumping spinning hide sing butterfly ball',
    dolphin: 'swim splash jumping flip spinning dancing sing roll',
    hamster: 'running hide dig roll hop flip sing dancing',
    monkey: 'jumping flip ball dancing hide running sing roll',
    cow: 'sing roll dancing running splash hop butterfly ball',
    horse: 'running jumping hop dancing spinning sing roll butterfly',
    zebra: 'running jumping hide hop dancing spinning roll sing',
    duck: 'swim splash sing hop fly dancing dig spinning',
    turtle: 'swim splash hide roll dig sing magic spinning',
    raccoon: 'dig hide running flip roll ball jumping dancing',
    squirrel: 'running jumping hop flip hide dig dancing butterfly',
    hedgehog: 'roll hide dig running hop spinning sing butterfly',
    wolf: 'running roar jumping dig hide sing roll flip',
    husky: 'running roll dig ball jumping sing splash dancing',
    alpaca: 'hop dancing sing roll running spinning butterfly jumping',
    donkey: 'running roar roll sing jumping dig dancing ball',
    bull: 'running roar dig jumping spinning roll dancing splash',
    stag: 'running jumping hop roar hide butterfly spinning sing',
    whitehorse: 'running jumping hop dancing magic spinning sing butterfly',
  }).map(([kind, names], i) => [
    kind,
    // Four of the everyday skills on top of its own eight, a different mix for each pet.
    [...names.split(' '), ...[0, 3, 6, 9].map((step) => EXTRA[(i + step) % EXTRA.length])],
  ]));

  // Feelings any pet can show: [menu label, how long in ms, English words, Khmer words, effect while it lasts]
  const FEELINGS = {
    happy: ['😊 Happy', 3500, 'I feel great!', 'ខ្ញុំសប្បាយចិត្តណាស់!', 'sparkles'],
    sad: ['😔 Sad', 4300, 'I feel a little sad…', 'ខ្ញុំពិបាកចិត្តបន្តិច…'],
    worried: ['😟 Worried', 3600, 'Oh no…', 'អូ… ខ្ញុំបារម្ភណាស់។'],
    exhausted: ['😮‍💨 Tired', 3600, 'I need a little rest.', 'ខ្ញុំហត់បន្តិច ចង់សម្រាក។'],
    curious: ['🤔 Curious', 3000, 'What is that?', 'នោះជាអ្វីទៅ?'],
    surprised: ['😮 Surprised', 2500, 'Wow!', 'អូហូ!'],
    love: ['❤️ Affection', 3500, 'I love you!', 'ខ្ញុំស្រឡាញ់អ្នក!', 'hearts'],
    laughing: ['😂 Laugh', 3500, 'Hahaha! 😂', 'ហាហាហា! 😂'],
    giggle: ['🤭 Giggle', 3000, 'Hehe 🤭', 'ហិហិ 🤭'],
    crying: ['😭 Cry', 4500, 'Waaah… 😭', 'អ៊ឺៗ… 😭'],
    sing: ['🎤 Sing a song', 8000, 'La la la', 'ឡា ឡា ឡា', 'notes'],
    whistle: ['😗 Whistle', 3000, 'Fwee-fwoo 🎵', 'ហ្វ៊ីត 🎵'],
    angry: ['😠 Get angry', 3500, 'Grrr! 😠', 'ហ្ស៊ឺ! ខឹងហើយ 😠', 'fire'],
    hug: ['🤗 Hug', 4000, 'Big hug! 🤗', 'ឱបមួយ! 🤗', 'hearts'],
    kiss: ['😘 Blow a kiss', 3000, 'Mwah! 😘', 'ជុប! 😘', 'hearts'],
    shy: ['😳 Be shy', 3000, 'Oh… 😳', 'អៀនណាស់ 😳'],
    scared: ['😱 Get scared', 2500, 'Eek! 😱', 'ខ្លាចណាស់! 😱'],
    celebrating: ['🎉 Cheer', 4000, 'Hooray! 🎉', 'ជយោ! 🎉', 'sparkles'],
    proud: ['🏅 Be proud', 3000, 'Ta-da! 🏅', 'អស្ចារ្យទេ! 🏅', 'stars'],
    confused: ['😕 Be confused', 3000, 'Huh? 😕', 'ហេ? 😕'],
    bored: ['😑 Be bored', 4000, 'So bored… 😑', 'អផ្សុកណាស់… 😑'],
    yawning: ['🥱 Yawn', 2500, 'Yaaawn 🥱', 'ងងុយគេងណាស់ 🥱'],
    hiccup: ['😯 Hiccup', 3500, 'Hic! Hic!', 'អឹក! អឹក!'],
    sneeze: ['🤧 Sneeze', 2200, 'Ah-choo! 🤧', 'ហាត់ឈីវ! 🤧'],
  };

  // Manual gestures last long enough to be understood. Preserve full authored
  // climbing/water sequences and the user's existing continuous roaming gait.
  const FEED_CYCLES=2;
  const FEED_CYCLE_MS=6300;
  const actionDuration=(name:string):number=>{
    // Two full pick-up/chewing cycles, with a short settling margin.
    if(name==='feed')return FEED_CYCLES*FEED_CYCLE_MS+200;
    if(name==='play'||name==='water')return 6000;
    const original=SKILLS[name]?.[1]||FEELINGS[name]?.[1]||6000;
    return Math.max(5500,original);
  };
  // The first two clicks open Po. Any next click closes, and the remainder
  // of that same multi-click sequence must not reopen the panel.
  const petPanelClick=(open:boolean,detail:number,blocked:boolean)=>{
    if(open)return {action:'close',blocked:true};
    if(detail===1)return {action:'none',blocked:false};
    if(detail===2&&!blocked)return {action:'open',blocked:false};
    return {action:'none',blocked};
  };
  if (typeof module !== 'undefined') module.exports = { SKILLS, PET_SKILLS, FEELINGS, actionDuration, FEED_CYCLES, FEED_CYCLE_MS, petPanelClick };
  else Object.assign(window, { SKILLS, PET_SKILLS, FEELINGS, actionDuration, FEED_CYCLES, FEED_CYCLE_MS, petPanelClick });
})();
