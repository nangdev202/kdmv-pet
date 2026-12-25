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

module.exports = { speakable, hasKhmer };
