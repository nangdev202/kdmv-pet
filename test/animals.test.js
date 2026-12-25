const test = require('node:test');
const assert = require('node:assert/strict');
const pets = require('../src/renderer/pets');
const { customize } = require('../src/extras');

test('each pet has a unique picker entry and applies its own colour', () => {
  const state = {};
  assert.ok(pets.length >= 30);
  assert.equal(new Set(pets.map(([id]) => id)).size, pets.length);
  for (const [id, icon, name, color] of pets) {
    assert.ok(icon && name);
    assert.equal(customize(state, 'pet', id), true);
    assert.equal(state.kind, id);
    assert.equal(state.color, color);
    assert.equal(state.theme, 'custom');
  }
});
