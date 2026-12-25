// Text clean-up for the voices, which all run on this computer.

// Emoji and markdown symbols are read aloud badly, so drop them.
function speakable(text) {
  return String(text)
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '')
    .replace(/[*_#`>]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, 4096);
}

const hasKhmer = (text) => /[\u1780-\u17FF]/.test(text);

// How many letters must change to turn one word into the other.
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

// Did this start with "Hey <name>"? Returns what was said after it, or null.
// Speech recognition spells names loosely ("Moji", "Mo chi"), so near matches count.
function heardWake(text, petName) {
  const words = String(text).trim().split(/\s+/);
  const plain = (word = '') => word.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  if (!['hey', 'hay', 'hi', 'hei'].includes(plain(words[0]))) return null;
  const name = plain(petName);
  const slack = name.length >= 5 ? 2 : name.length >= 4 ? 1 : 0;
  for (const used of [1, 2]) {
    const said = words.slice(1, 1 + used).map(plain).join('');
    if (said[0] === name[0] && distance(said, name) <= (used === 1 ? slack : 1)) {
      return words.slice(1 + used).join(' ').replace(/^[\s,.!?-]+/, '');
    }
  }
  return null;
}

module.exports = { speakable, hasKhmer, heardWake };
