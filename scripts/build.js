const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const pkg = require('../package.json');

if (process.platform !== 'win32') throw new Error('Build on Windows with Windows Electron installed.');
process.chdir(path.resolve(__dirname, '..'));
const runtime = path.dirname(require('electron'));
const dist = path.resolve('dist');
fs.mkdirSync(dist, { recursive: true });
const stage = fs.mkdtempSync(path.join(dist, 'build-'));
const out = path.join(stage, 'KdmvPets');
const app = path.join(out, 'resources', 'app');
fs.cpSync(runtime, out, {
  recursive: true,
  filter: file => path.basename(file) !== 'default_app.asar',
});
fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'KdmvPets.exe'));
const dependencies = Object.keys(pkg.dependencies).map(name => path.join('node_modules', name));
for (const file of ['package.json', 'LICENSE', 'src', 'voice/voxcpm_server.py', ...dependencies]) {
  fs.cpSync(file, path.join(app, file), { recursive: true });
}
const zip = path.join(dist, `KdmvPets-${pkg.version}-win-${process.arch}.zip`);
execFileSync('tar.exe', ['-a', '-cf', zip, '-C', stage, 'KdmvPets']);
console.log(path.join(out, 'KdmvPets.exe'), zip);
