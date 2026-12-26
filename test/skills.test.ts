const test = require('node:test');
const assert = require('node:assert');
const PETS = require('../out/renderer/pets');
const { SKILLS, PET_SKILLS, FEELINGS } = require('../out/renderer/skills');

test('every pet has the expected number of unique, defined skills', () => {
  for (const [kind] of PETS) {
    const skills = PET_SKILLS[kind];
    assert.strictEqual(new Set(skills).size, kind === 'panda' ? 18 : 12, kind);
    for (const skill of skills) assert.ok(SKILLS[skill], `${kind}: ${skill}`);
  }
});

test('panda keeps its new movement and water skills', () => {
  for (const skill of ['running','sprinting','climbing','waterplay']) assert.ok(PET_SKILLS.panda.includes(skill), skill);
});

test('every feeling has a label, a length and words in both languages', () => {
  for (const [name, [label, ms, english, khmer]] of Object.entries(FEELINGS) as [string, any][]) {
    assert.ok(label && ms > 0 && english && /\p{Script=Khmer}/u.test(khmer), name);
  }
});

test('approved Panda model contains at least 37 distinct animations and the new gestures', () => {
  const fs = require('node:fs');
  const models = JSON.parse(fs.readFileSync('models/models.json','utf8'));
  const glb = fs.readFileSync('models/'+models.panda);
  const model = JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
  const names = new Set(model.animations.map(a=>a.name));
  assert.ok(names.size >= 37);
  for(const name of ['Nod','ShakeHead','LookAround']) assert.ok(names.has(name),name);
  for(const skill of ['nodding','shakinghead','lookingaround']) assert.ok(PET_SKILLS.panda.includes(skill),skill);
});
