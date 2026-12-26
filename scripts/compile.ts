// Turns src/ into out/: TypeScript to JavaScript, Tailwind to CSS, everything else copied.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

process.chdir(path.resolve(__dirname, '..'));
const run = (name, args) => {
  const main = path.join(path.dirname(require.resolve(`${name}/package.json`)), require(`${name}/package.json`).bin[name === 'typescript' ? 'tsc' : 'tailwindcss']);
  execFileSync(process.execPath, [main, ...args], { stdio: 'inherit' });
};

execFileSync(process.execPath,['scripts/generate-khmer-calendar.cjs'],{stdio:'inherit'});
fs.rmSync('out', { recursive: true, force: true });
fs.cpSync('src', 'out', { recursive: true, filter: (file) => !/\.(ts|css|swift)$/.test(file) && !file.endsWith('calendar-helper-Info.plist') });
fs.copyFileSync('voice/local_speech_server.py','out/speech_server.py');
run('typescript', ['-p', 'tsconfig.json']);
run('typescript', ['-p', 'tsconfig.pet3d.json']); // the 3D pet is an ES module
if(process.platform==='darwin'){
  try{execFileSync('/usr/bin/swiftc',['-swift-version','5','-O','-framework','EventKit','-Xlinker','-sectcreate','-Xlinker','__TEXT','-Xlinker','__info_plist','-Xlinker','src/calendar-helper-Info.plist','src/calendar-helper.swift','-o','out/calendar-helper'],{stdio:'inherit'});}
  catch(e){console.warn('Optional macOS Calendar helper could not be compiled; native sync will be unavailable.');}
}

// three's glTF loader, pointed at the same copy of three as the pet (a page has no import map).
for (const file of ['loaders/GLTFLoader.js', 'utils/BufferGeometryUtils.js', 'utils/SkeletonUtils.js']) {
  const code = fs.readFileSync(`node_modules/three/examples/jsm/${file}`, 'utf8');
  fs.mkdirSync(path.dirname(`out/renderer/vendor/${file}`), { recursive: true });
  fs.writeFileSync(`out/renderer/vendor/${file}`, code.replaceAll("from 'three';", "from '../../../../node_modules/three/build/three.module.js';"));
}
// Downloaded models become scripts, so the page needs no permission to fetch files.
fs.mkdirSync('out/renderer/models', { recursive: true });
const pets: string[] = require(path.resolve('out/renderer/pets.js')).map(([id]) => id);
// models/models.json says which file a pet uses; without an entry it is <pet>.glb.
const chosen = fs.existsSync('models/models.json') ? JSON.parse(fs.readFileSync('models/models.json', 'utf8')) : {};
const list = (dir: string): string[] => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);
// Files in models/ itself, which can be named after a pet, and those in its folders, which models.json lists.
const files = list('models').filter((name) => /\.(glb|gltf)$/.test(name));
for (const file of files) if (pets.includes(path.parse(file).name)) chosen[path.parse(file).name] ||= file;
const models: string[] = [];
for (const [pet, entry] of Object.entries(chosen) as [string, any][]) {
  const { file, turn = 0 } = typeof entry === 'string' ? { file: entry } : entry;
  if (!pets.includes(pet)) throw new Error(`models/models.json: there is no pet "${pet}". The pets are: ${pets.join(', ')}`);
  if (!/\.(glb|gltf)$/.test(file) || !fs.existsSync(`models/${file}`)) throw new Error(`models/models.json: models/${file} is missing (only .glb and .gltf files work)`);
  const bytes = fs.readFileSync(`models/${file}`);
  // A .gltf must carry its own data: files beside it are not packed into the app.
  if (file.endsWith('.gltf')) {
    const { buffers = [], images = [] } = JSON.parse(bytes.toString());
    if ([...buffers, ...images].some((part) => part.uri && !part.uri.startsWith('data:'))) throw new Error(`models/${file} needs other files; export it as .glb instead`);
  }
  const data = bytes.toString('base64');
  fs.writeFileSync(`out/renderer/models/${pet}.js`, `export const turn = ${Number(turn)};\nexport default '${data}';\n`);
  models.push(pet);
}
const used = Object.values(chosen).map((entry: any) => entry.file || entry);
for (const file of files) if (!used.includes(file)) console.warn(`models/${file} is not used: list it in models/models.json or name it after a pet`);
fs.writeFileSync('out/renderer/models/index.js', `export default ${JSON.stringify(models)};\n`);
run('@tailwindcss/cli', ['-i', 'src/renderer/style.css', '-o', 'out/renderer/style.css']);
