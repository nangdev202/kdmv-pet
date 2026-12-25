const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const pkg = require('../package.json');

// Each system builds its own app: run this on Windows for Windows, on a Mac for macOS.
const mac = process.platform === 'darwin';
const installer = process.argv.includes('--installer');
if (installer && (process.platform !== 'win32' || process.arch !== 'x64')) {
  throw new Error('Build the installer on Windows x64.');
}
if (!mac && process.platform !== 'win32') throw new Error('Build on Windows or macOS.');
process.chdir(path.resolve(__dirname, '..'));
// On a Mac the runtime is the whole Electron.app; on Windows it is the folder holding electron.exe.
const runtime = mac ? path.resolve(require('electron'), '../../..') : path.dirname(require('electron'));
const dist = path.resolve('dist');
fs.mkdirSync(dist, { recursive: true });
const stage = fs.mkdtempSync(path.join(dist, 'build-'));
const out = path.join(stage, mac ? 'KdmvPets.app' : 'KdmvPets');
const app = path.join(out, ...(mac ? ['Contents', 'Resources'] : ['resources']), 'app');
fs.cpSync(runtime, out, {
  recursive: true,
  verbatimSymlinks: true, // Mac frameworks rely on their relative links
  filter: file => path.basename(file) !== 'default_app.asar',
});
if (!mac) fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'KdmvPets.exe'));
const dependencies = Object.keys(pkg.dependencies).map(name => path.join('node_modules', name));
for (const file of ['package.json', 'LICENSE', 'src', 'voice/voxcpm_server.py', ...dependencies]) {
  fs.cpSync(file, path.join(app, file), { recursive: true });
}
const zip = path.join(dist, `KdmvPets-${pkg.version}-${mac ? 'mac' : 'win'}-${process.arch}.zip`);
if (mac) {
  const plist = path.join(out, 'Contents', 'Info.plist');
  const set = (key, value) => execFileSync('plutil', ['-replace', key, '-string', value, plist]);
  set('CFBundleName', 'KdmvPets');
  set('CFBundleDisplayName', 'KdmvPets');
  set('CFBundleIdentifier', 'com.kdmv.pets');
  // Otherwise Finder shows Electron's version.
  set('CFBundleShortVersionString', pkg.version);
  set('CFBundleVersion', pkg.version);
  set('NSMicrophoneUsageDescription', 'KdmvPets listens when you talk to your pet.');
  // Changing the app breaks Electron's signature. This signs it locally (not notarised).
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', out]);
  execFileSync('ditto', ['-c', '-k', '--keepParent', out, zip]);
  console.log(out, zip);
} else if (installer) {
  const local = process.env.LOCALAPPDATA;
  const compiler = [local && path.join(local, 'Programs'), process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
    .filter(Boolean)
    .map(root => path.join(root, 'Inno Setup 6', 'ISCC.exe'))
    .find(file => fs.existsSync(file)) || 'ISCC.exe';
  execFileSync(compiler, ['/Qp', '/DSourceDir=' + out, '/DAppVersion=' + pkg.version,
    '/O' + dist, 'scripts/installer.iss'], { stdio: 'inherit' });
  console.log(path.join(dist, `KdmvPets-Setup-${pkg.version}-x64.exe`));
} else {
  execFileSync('tar.exe', ['-a', '-cf', zip, '-C', stage, 'KdmvPets']);
  console.log(path.join(out, 'KdmvPets.exe'), zip);
}
