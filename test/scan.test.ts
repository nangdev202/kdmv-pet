const test = require('node:test');
const assert = require('node:assert');
const scan = require('../out/scan');

const text = ' 1048576  60.0 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome\n 1048576  50.0 /Applications/Google Chrome.app/Contents/Frameworks/x/Google Chrome Helper\n 2048  1.0 /usr/sbin/cfprefsd\n';

test('helpers are counted with their app', () => {
  const apps = scan.byApp(text);
  assert.deepStrictEqual(apps[0], { name: 'Google Chrome', mb: 2048, cpu: 110 });
  assert.match(scan.describe(apps), /Most memory: Google Chrome 2\.0 GB/);
});

test('only an app busy twice in a row is reported', () => {
  const apps = scan.byApp(text);
  assert.deepStrictEqual(scan.stillBusy([], apps), []);
  assert.strictEqual(scan.stillBusy(apps, apps)[0].name, 'Google Chrome');
});
