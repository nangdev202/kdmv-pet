const test = require('node:test');
const assert = require('node:assert');
const { STYLES, findStyle } = require('../out/renderer/styles');
const { customize, LOOKS } = require('../out/extras');

test('there are seventy different styles made of things that exist', () => {
  assert.strictEqual(STYLES.length, 70);
  assert.strictEqual(new Set(STYLES.map((s) => s.id)).size, 70);
  assert.strictEqual(new Set(STYLES.map((s) => s.name)).size, 70);
  for (const s of STYLES) {
    assert.match(s.color + s.second, /^(#[0-9a-f]{6}){2}$/, s.id);
    assert.ok(['fade', 'halves', 'spots', 'speckle', 'bands', 'stripes', 'swirl', 'rainbow'].includes(s.pattern), s.id);
    assert.ok(['fur', 'smooth', 'glossy', 'metal', 'jelly', 'glow'].includes(s.surface), s.id);
    assert.ok(LOOKS.build.includes(s.build) && LOOKS.accessory.includes(s.accessory), s.id);
    assert.ok(['none', 'sparkles', 'hearts', 'notes', 'bubbles', 'fire', 'stars', 'electric', 'rainbow'].includes(s.effect), s.id);
  }
  const ninjas = STYLES.filter((s) => s.group === 'Ninja');
  assert.strictEqual(ninjas.length, 20);
  for (const s of ninjas) {
    assert.match(s.cloth, /^#[0-9a-f]{6}$/, s.id);
    assert.ok(['katana', 'twin', 'kunai', 'shuriken', 'staff', 'fan'].includes(s.gear), s.id);
  }
  assert.strictEqual(findStyle('nothing'), undefined);
});

test('a style can be tried on and taken off again', () => {
  const own = { theme: 'mint', color: '#8fd6b1', build: 'slim', accessory: 'none', effect: 'sparkles', style: '', xp: 0, kind: 'sprout' };
  const data = { ...own };
  assert.ok(customize(data, 'style', 'gold'));
  assert.ok(customize(data, 'style', 'ocean'));
  assert.deepStrictEqual([data.style, data.effect, data.accessory], ['ocean', 'bubbles', 'none']);
  assert.ok(customize(data, 'pet', 'cat'));
  assert.strictEqual(data.style, 'ocean', 'another pet keeps the style');
  assert.ok(customize(data, 'style', ''));
  assert.deepStrictEqual([data.theme, data.build, data.effect, data.style], [data.theme, 'slim', 'sparkles', '']);
  assert.ok(!customize(data, 'style', 'nothing'));
  customize(data, 'style', 'gold');
  assert.strictEqual(data.accessory, 'none', 'a crown still has to be earned');
  customize(data, 'theme', 'sky');
  assert.strictEqual(data.style, '', 'choosing a colour ends the style');
});

test('pattern, second colour and skin make your own style', () => {
  const data: Record<string, any> = { theme: 'mint', color: '#8fd6b1', build: 'slim', accessory: 'none', effect: 'none', style: '', second: '#ffffff', pattern: 'none', surface: 'auto', xp: 0 };
  assert.ok(customize(data, 'pattern', 'spots'));
  assert.ok(customize(data, 'second', '#AA33CC'));
  assert.ok(customize(data, 'surface', 'jelly'));
  assert.deepStrictEqual([data.pattern, data.second, data.surface], ['spots', '#aa33cc', 'jelly']);
  assert.ok(!customize(data, 'pattern', 'plaid') && !customize(data, 'second', 'red'));
  assert.ok(customize(data, 'style', 'gold'));
  assert.ok(customize(data, 'style', ''));
  assert.strictEqual(data.pattern, 'spots', 'taking a style off brings your own back');
  customize(data, 'style', 'ocean');
  customize(data, 'surface', 'metal');
  assert.deepStrictEqual([data.style, data.pattern, data.surface], ['', 'bands', 'metal'], 'a changed style becomes your own');
});
