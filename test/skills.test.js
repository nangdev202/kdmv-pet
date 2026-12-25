const test = require('node:test');
const assert = require('node:assert');
const PETS = require('../src/renderer/pets');
const { SKILLS, PET_SKILLS, FEELINGS } = require('../src/renderer/skills');

test('every pet has twelve different skills that exist', () => {
  for (const [kind] of PETS) {
    const skills = PET_SKILLS[kind];
    assert.strictEqual(new Set(skills).size, 12, kind);
    for (const skill of skills) assert.ok(SKILLS[skill], `${kind}: ${skill}`);
  }
});

test('every feeling has a label, a length and words in both languages', () => {
  for (const [name, [label, ms, english, khmer]] of Object.entries(FEELINGS)) {
    assert.ok(label && ms > 0 && english && /\p{Script=Khmer}/u.test(khmer), name);
  }
});
