const test = require('node:test');
const assert = require('node:assert');
const PETS = require('../src/renderer/pets');
const { SKILLS, PET_SKILLS } = require('../src/renderer/skills');

test('every pet has twelve different skills that exist', () => {
  for (const [kind] of PETS) {
    const skills = PET_SKILLS[kind];
    assert.strictEqual(new Set(skills).size, 12, kind);
    for (const skill of skills) assert.ok(SKILLS[skill], `${kind}: ${skill}`);
  }
});
