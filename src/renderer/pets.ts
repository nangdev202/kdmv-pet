// Every pet: id, icon, name and its own colour. Used by the window and the main process.

const PETS = [
  ['sprout', '🌱', 'Sprout', '#b4ecce'],
  ['cat', '🐱', 'Cat', '#ffd9a0'],
  ['bunny', '🐰', 'Bunny', '#ffc4d6'],
  ['bear', '🐻', 'Bear', '#d9ab82'],
  ['fox', '🦊', 'Fox', '#ffab73'],
  ['dragon', '🐲', 'Dragon', '#a9df8f'],
  ['panda', '🐼', 'Panda', '#f4f4f8'],
  ['frog', '🐸', 'Frog', '#a4dc6c'],
  ['penguin', '🐧', 'Penguin', '#8fa6d4'],
  ['chick', '🐥', 'Chick', '#ffe27a'],
  ['pig', '🐷', 'Pig', '#ffbcc4'],
  ['koala', '🐨', 'Koala', '#c3c9d8'],
  ['mouse', '🐭', 'Mouse', '#d8d3e0'],
  ['unicorn', '🦄', 'Unicorn', '#e6d8ff'],
  ['owl', '🦉', 'Owl', '#c9a889'],
  ['axolotl', '🦎', 'Axolotl', '#ffc2dc'],
  ['deer', '🦌', 'Deer', '#e8bd8a'],
  ['sheep', '🐑', 'Sheep', '#f3e9dd'],
  ['bee', '🐝', 'Bee', '#ffd44d'],
  ['octopus', '🐙', 'Octopus', '#ff9f9a'],
  ['puppy', '🐶', 'Dog', '#ffdfac'],
  ['tiger', '🐯', 'Tiger', '#ffad4d'],
  ['lion', '🦁', 'Lion', '#ffd077'],
  ['seal', '🦭', 'Seal', '#dceaf1'],
  ['whale', '🐳', 'Whale', '#80c9fa'],
  ['shark', '🦈', 'Shark', '#85a7c7'],
  ['crab', '🦀', 'Crab', '#ff7964'],
  ['butterfly', '🦋', 'Butterfly', '#efcbff'],
  ['elephant', '🐘', 'Elephant', '#abbde1'],
  ['giraffe', '🦒', 'Giraffe', '#ffda74'],
  ['dolphin', '🐬', 'Dolphin', '#86bfe8'],
  ['hamster', '🐹', 'Hamster', '#f6bd7c'],
  ['monkey', '🐵', 'Monkey', '#b98563'],
  ['cow', '🐮', 'Cow', '#f6f3ee'],
  ['horse', '🐴', 'Horse', '#cd9764'],
  ['zebra', '🦓', 'Zebra', '#f1f1f4'],
  ['duck', '🦆', 'Duck', '#fdf0a0'],
  ['turtle', '🐢', 'Turtle', '#9fd58a'],
  ['raccoon', '🦝', 'Raccoon', '#b7b4c2'],
  ['squirrel', '🐿️', 'Squirrel', '#dd9059'],
  ['hedgehog', '🦔', 'Hedgehog', '#e3c4a0'],
  // These look their best with their models (see models/); without, they are simple shapes with ears.
  ['wolf', '🐺', 'Wolf', '#aab0bf'],
  ['husky', '🐕', 'Husky', '#b9c6dc'],
  ['alpaca', '🦙', 'Alpaca', '#f2e3cb'],
  ['donkey', '🫏', 'Donkey', '#b3a9a2'],
  ['bull', '🐂', 'Bull', '#a8755c'],
  ['stag', '🦌', 'Stag', '#cf9f6c'],
  ['whitehorse', '🐎', 'White Horse', '#f3f1f6'],
];

// Shared silhouette and face details in body coordinates, used by both renderers.
// blade() is a flat shape through the given points, drawn behind the body.
function animalDetails(kind, oval, mark, fin, blade) {
  const cocoa = '#8e5039', ink = '#39344a', cream = '#fff3d4', blush = '#ffacc2';
  for (const s of [-1, 1]) {
    switch (kind) {
      case 'puppy':
        oval(cocoa, s*.96, 1.1, .26, .5, s*.36, .39);
        mark(cocoa, s*.23, 1.21, .08, .04, -s*.18);
        break;
      case 'tiger':
        oval(ink, s*.63, 1.4, .24, .24);
        oval(cream, s*.63, 1.4, .15, .15, 0, .17);
        mark(ink, s*.21, 1.33, .055, .14, -s*.28);
        for (const y of [.62,.8]) mark(ink, s*.76, y, .12, .04, s*.25);
        break;
      case 'lion':
        for (let i = 0; i < 6; i++) {
          const a = (i+.5)*Math.PI/6;
          oval(i%2 ? '#d56832' : '#ed8739', s*1.07*Math.sin(a), .85+.79*Math.cos(a), .32, .32, 0, -.23);
        }
        oval(cream, s*.64, 1.38, .17, .17, 0, .26);
        break;
      case 'seal':
        oval('#95b4d0', s*1.03, .22, .39, .13, -s*.34);
        for (const y of [.58,.69]) mark(ink, s*.58, y, .21, .017, s*(y-.64)*4);
        break;
      case 'whale':
        oval('#53bde8', s*.13, 1.72, .063, .23, -s*.72);
        oval('#83e3ff', s*.37, 1.81, .09, .12, s*.55);
        oval('#528cda', s*1.12, .55, .37, .16, s*.63);
        break;
      case 'shark':
        fin('#567da5', s*1.17, .58, .25, .69, -s*1.94);
        for (const x of [.67,.76,.85]) mark('#385474', s*x, .65, .021, .105, s*.21);
        break;
      case 'crab':
        for (const y of [.25,.45,.65]) oval('#ee5f50', s*1.16, y, .31, .067, s*(y-.45)*2);
        oval('#d84b40', s*1.08, .89, .085, .37, -s*.64);
        for (const t of [-1,1]) oval('#ff715a', s*1.2+t*.11, 1.24, .113, .24, -t*.47);
        break;
      case 'butterfly':
        for (const [y, tilt, colour] of [[.53, -.6, '#9271e3'], [1.21, .55, '#6053ad']] as [number, number, string][]) {
          oval(colour, s*.96, y, .39, .56, -s*tilt, -.3);
          oval(y<1 ? blush : '#75edef', s*1.09, y+.05, .2, .29, -s*tilt, -.12);
        }
        oval(ink, s*.22, 1.66, .028, .24, -s*.52);
        oval('#de77c2', s*.35, 1.87, .085, .085);
        break;
      case 'elephant':
        oval('#889dc9', s*.91, 1.02, .48, .54);
        oval('#e5b1cf', s*.99, 1.02, .31, .37, 0, .17);
        fin(cream, s*.23, .52, .055, .24, s*2.85, .97);
        break;
      case 'hamster':
        oval('#c9824a', s*.64, 1.42, .23, .23);
        oval(blush, s*.64, 1.42, .12, .12, 0, .2);
        break;
      case 'monkey':
        oval('#8a5a3d', s*1.04, 1.0, .3, .33);
        oval('#f2c9a4', s*1.08, 1.0, .17, .2, 0, .17);
        break;
      case 'cow':
        fin(cream, s*.36, 1.72, .09, .36, -s*.5);
        oval('#e8e2da', s*1.0, 1.2, .34, .15, s*.35);
        oval(blush, s*1.03, 1.2, .2, .07, s*.35, .17);
        mark(ink, s*.68, s > 0 ? 1.13 : .42, .17, .13, s*.5);
        break;
      case 'horse':
        fin('#a9744a', s*.55, 1.64, .17, .48, -s*.35);
        oval('#5a3a2a', s*.16, 1.56, .16, .25, s*.6, .3);
        break;
      case 'zebra':
        fin('#e8e8ee', s*.55, 1.64, .17, .46, -s*.35);
        oval(ink, s*.11, 1.66, .09, .22, s*.3);
        for (const [x, y, w] of [[.86, .42, .26], [.92, .72, .22], [.72, 1.14, .24]]) mark(ink, s*x, y, w, .065, s*(y - .55)*.75);
        mark(ink, s*.2, 1.33, .05, .16, -s*.3);
        break;
      case 'duck':
        oval('#f4a63a', s*.09, 1.68, .06, .2, -s*.5);
        oval('#f5df6e', s*1.14, .55, .17, .34, s*.7, .3);
        break;
      case 'turtle':
        for (const [x, y] of [[1.2, .42], [1.17, .82], [.93, 1.2]]) oval('#3f7d4b', s*x, y, .11, .14, s*.5, -.3);
        break;
      case 'raccoon':
        oval('#5c5870', s*.68, 1.38, .25, .28, -s*.35);
        oval(cream, s*.68, 1.38, .13, .15, -s*.35, .19);
        break;
      case 'squirrel':
        oval('#c4713c', s*.6, 1.46, .2, .25, -s*.35);
        fin('#8e5039', s*.73, 1.72, .09, .28, -s*.45);
        break;
      case 'hedgehog':
        for (let i = 0; i < 7; i++) {
          const a = .2 + i*.27;
          fin(i % 2 ? '#7a5a48' : '#9a7760', s*1.12*Math.sin(a), .72 + .86*Math.cos(a), .13, .42, -s*a);
        }
        break;
      case 'wolf': case 'husky':
        fin('#6b7085', s*.62, 1.6, .24, .52, -s*.4);
        break;
      case 'alpaca': case 'donkey': case 'whitehorse':
        fin(kind === 'donkey' ? '#8a807a' : '#e4d6c4', s*.46, 1.72, .14, .55, -s*.22);
        break;
      case 'bull': case 'stag':
        fin(cream, s*.5, 1.72, .1, .46, -s*.6);
        if (kind === 'stag') fin(cream, s*.76, 1.82, .07, .28, -s*1.2);
        break;
      case 'giraffe':
        oval(cocoa, s*.31, 1.61, .063, .26, -s*.16);
        oval(cocoa, s*.35, 1.86, .115, .115);
        oval('#eaa438', s*.71, 1.41, .27, .12, s*.52);
        mark(cocoa, s*.65, .99, .11, .13, s*.45);
        mark(cocoa, s*.48, 1.22, .075, .06);
        mark(cocoa, s*.07, .7, .027, .042);
        break;
    }
  }
  if (kind === 'dolphin') {
    const back = '#4f8fc6';
    // A hooked fin on top, and the tail curling up on one side.
    blade(back, [[-.34,1.4], [-.24,1.76], [-.02,1.98], [.34,2.08], [.2,1.9], [.2,1.68], [.38,1.4]], -.1);
    blade(back, [[.6,.12], [1.02,.34], [1.14,.62], [1.08,.84], [.86,.92], [.76,1.18], [1.04,1.17], [1.24,1.02], [1.3,1.24], [1.54,1.36], [1.55,1.08], [1.43,.86], [1.33,.76], [1.34,.48], [1.22,.24], [.95,.06]], -.45);
    for (const s of [-1, 1]) oval(back, s*1.13, .5, .15, .4, s*.75, .3);
    oval('#a9d4f2', 0, .84, .2, .12, 0, 1.1); // the snout, just above the mouth
  }
  if (kind === 'tiger') mark(ink, 0, 1.34, .06, .18);
  if (kind === 'turtle') blade('#5a9b62', [[-1.28,.14], [-1.38,.62], [-1.2,1.14], [-.82,1.54], [-.3,1.76], [.3,1.76], [.82,1.54], [1.2,1.14], [1.38,.62], [1.28,.14]], -.55, true);
  if (kind === 'raccoon') {
    blade('#8d8a9c', [[.7,.1], [1.2,.2], [1.55,.5], [1.6,.95], [1.4,1.05], [1.22,.72], [.9,.5]], -.5);
    for (const [x, y] of [[1.42,.52], [1.5,.86]]) oval('#4a465a', x, y, .16, .07, .9, -.35);
  }
  if (kind === 'squirrel') blade('#c4713c', [[.6,.1], [1.25,.18], [1.56,.6], [1.56,1.2], [1.3,1.66], [.86,1.76], [.72,1.5], [1.02,1.42], [1.14,1.12], [.96,.8], [.8,.5]], -.55, true);
  if (kind === 'horse') { oval('#5a3a2a', 0, 1.62, .13, .2); mark(cream, 0, 1.3, .06, .15); }
  if (kind === 'monkey') oval('#8a5a3d', 0, 1.66, .08, .2, -.35);
  if (['puppy','seal','lion','tiger'].includes(kind)) mark(ink, 0, .7, .096, .065);
  if (kind === 'shark') fin('#567da5', 0, 1.71, .27, .58, -.26);
  if (kind === 'elephant') {
    oval('#97acd5', 0, .49, .12, .29, 0, 1.08);
    oval('#849bc4', .075, .28, .16, .097, .32, 1.13);
  }
}

if (typeof module !== 'undefined') module.exports = PETS;
