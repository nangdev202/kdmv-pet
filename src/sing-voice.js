// The sounds of the pet's singing voice: each syllable spoken on one flat note by the Mac's
// "Fred" voice. The window moves them to the notes of the song. Kept on disk once made.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const available = () => process.platform === 'darwin';

let takes = 0; // two requests for one syllable must not write the same file
function record(syllable, file) {
  return new Promise((resolve, reject) => {
    const made = `${file}.${++takes}.new.wav`;
    execFile('/usr/bin/say', ['-v', 'Fred', '-o', made, '--data-format=LEI16@22050', `[[pbas 60]][[pmod 0]][[rate 110]] ${syllable}`],
      { timeout: 10000 }, (error) => (error ? reject(error) : resolve(fs.renameSync(made, file))));
  });
}

// Gives back {syllable: wav bytes} for the plain words asked for.
async function clips(folder, syllables) {
  if (!available() || !Array.isArray(syllables)) return {};
  const wanted = [...new Set(syllables)].filter((s) => /^[a-z']{1,12}$/.test(s)).slice(0, 200);
  fs.mkdirSync(folder, { recursive: true });
  const found = {};
  // A few at a time, so that the first song starts soon without swamping the Mac.
  for (let i = 0; i < wanted.length; i += 4) {
    await Promise.all(wanted.slice(i, i + 4).map(async (syllable) => {
      const file = path.join(folder, `${syllable}.wav`);
      if (!fs.existsSync(file)) await record(syllable, file);
      found[syllable] = fs.readFileSync(file);
    }));
  }
  return found;
}

module.exports = { available, clips };
