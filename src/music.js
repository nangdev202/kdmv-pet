// The songs in the folder the user picked. Only files listed here can be read.
// Reading never blocks: macOS can hold it until the user allows the folder.
const fs = require('node:fs/promises');
const path = require('node:path');

const AUDIO = /\.(mp3|m4a|aac|wav|ogg|flac)$/i;

async function list(folder) {
  if (!folder) return [];
  try {
    return (await fs.readdir(folder, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && AUDIO.test(entry.name) && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

async function read(folder, name) {
  return (await list(folder)).includes(name) ? fs.readFile(path.join(folder, name)) : null;
}

const title = (name) => name.replace(AUDIO, '');

module.exports = { list, read, title };
