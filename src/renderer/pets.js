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
  ['puppy', '🐶', 'Puppy', '#ffdfac'],
  ['tiger', '🐯', 'Tiger', '#ffad4d'],
  ['lion', '🦁', 'Lion', '#ffd077'],
  ['seal', '🦭', 'Seal', '#dceaf1'],
  ['whale', '🐳', 'Whale', '#80c9fa'],
  ['shark', '🦈', 'Shark', '#85a7c7'],
  ['crab', '🦀', 'Crab', '#ff7964'],
  ['butterfly', '🦋', 'Butterfly', '#efcbff'],
  ['elephant', '🐘', 'Elephant', '#abbde1'],
  ['giraffe', '🦒', 'Giraffe', '#ffda74'],
];

// Shared silhouette and face details in body coordinates, used by both renderers.
function animalDetails(kind, oval, mark, fin) {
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
        for (const [y, tilt, colour] of [[.53, -.6, '#9271e3'], [1.21, .55, '#6053ad']]) {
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
  if (kind === 'tiger') mark(ink, 0, 1.34, .06, .18);
  if (['puppy','seal','lion','tiger'].includes(kind)) mark(ink, 0, .7, .096, .065);
  if (kind === 'shark') fin('#567da5', 0, 1.71, .27, .58, -.26);
  if (kind === 'elephant') {
    oval('#97acd5', 0, .49, .12, .29, 0, 1.08);
    oval('#849bc4', .075, .28, .16, .097, .32, 1.13);
  }
}

if (typeof module !== 'undefined') module.exports = PETS;
