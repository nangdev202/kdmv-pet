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

// The Khmer voice skips Latin letters, such as the names of apps, so a mixed sentence is cut
// into the parts for each voice. Figures that follow a name stay with it.
function byScript(text) {
  return String(text)
    .split(/([A-Za-z][A-Za-z0-9 .,'&+()%-]*[A-Za-z0-9%)]|[A-Za-z])/)
    .map((part, i) => ({ khmer: i % 2 === 0, text: part.trim() }))
    .filter((part) => (part.khmer ? /[\u1780-\u17B3\u17E0-\u17E90-9]/.test(part.text) : part.text));
}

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
  const name = plain(petName);
  const greetings = ['hey', 'hay', 'hi', 'hei', 'heyy'];
  if (name === 'po') {
    const direct = ['po', 'poe', 'poh', 'pô', 'poo', 'pou', 'ប៉ូ', 'ពូ'];
    const afterGreeting = [...direct, 'ho', 'bo', 'paul', 'pole', 'polo', 'pao'];
    for (let i = 0; i < words.length; i++) {
      if (greetings.includes(plain(words[i])) && afterGreeting.includes(plain(words[i + 1]))) {
        return words.slice(i + 2).join(' ').replace(/^[\s,.!?-]+/, '');
      }
      if (direct.includes(plain(words[i]))) return words.slice(i + 1).join(' ').replace(/^[\s,.!?-]+/, '');
    }
    return null;
  }
  if (!greetings.includes(plain(words[0]))) return null;
  const slack = name.length >= 5 ? 2 : name.length >= 4 ? 1 : 0;
  for (const used of [1, 2]) {
    const said = words.slice(1, 1 + used).map(plain).join('');
    if (said[0] === name[0] && distance(said, name) <= (used === 1 ? slack : 1)) {
      return words.slice(1 + used).join(' ').replace(/^[\s,.!?-]+/, '');
    }
  }
  return null;
}

export { speakable, hasKhmer, byScript, heardWake };
