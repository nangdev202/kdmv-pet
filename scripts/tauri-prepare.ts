// Build a separate Tauri front-end from Po's existing approved renderer.
const fs = require('node:fs'), path = require('node:path'), cp=require('node:child_process');
process.chdir(path.resolve(__dirname,'..'));
cp.execFileSync(process.execPath,['scripts/compile.ts'],{stdio:'inherit'});
const dist=path.resolve('tauri-dist');
fs.rmSync(dist,{recursive:true,force:true});
fs.mkdirSync(path.join(dist,'out'),{recursive:true});
fs.cpSync('out/renderer',path.join(dist,'out/renderer'),{recursive:true});
fs.copyFileSync('out/po-wake-km.wav',path.join(dist,'out/po-wake-km.wav'));
for (const item of ['node_modules/three/build','node_modules/@fontsource/kantumruy-pro']) {
 const dest=path.join(dist,item.replace('node_modules/','vendor/'));
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 fs.cpSync(item,dest,{recursive:true});
}
const rewrite=(folder:string)=>{
 for(const name of fs.readdirSync(folder)){const file=path.join(folder,name);if(fs.statSync(file).isDirectory())rewrite(file);else if(/\.(js|html|css)$/.test(name)&&name!=='panda.js'){const original=fs.readFileSync(file,'utf8');const converted=original.replaceAll('node_modules/','vendor/');if(original!==converted)fs.writeFileSync(file,converted);}}
};
rewrite(path.join(dist,'out/renderer'));
cp.execFileSync(process.execPath,[require.resolve('typescript/package.json').replace(/package.json$/,'bin/tsc'),'-p','tauri/tsconfig.json'],{stdio:'inherit'});
const file=path.join(dist,'out/renderer/index.html');
fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('<script src="view.js"></script>','<script type="module" src="../../tauri/bridge.js"></script>'));
console.log('Prepared Tauri-only renderer assets:',dist);
