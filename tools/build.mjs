import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
const base='node_modules/three';
const target=(process.argv[2] || 'release');
if (!['release','dist'].includes(target)) throw Error('Choose release or dist');
await rm(target,{recursive:true,force:true});
await mkdir(target);
// Keep the pinned, minified ESM build in the static Pages tree.
const files=['build/three.module.min.js','LICENSE'];
const seen=new Set();
async function addon(path) {
  if(seen.has(path))return;
  seen.add(path); files.push(path);
  const content=await readFile(base+'/'+path,'utf8');
  for(const m of content.matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g)){
    const abs=resolve(dirname(base+'/'+path),m[1]); await addon(abs.slice(resolve(base).length+1));
  }
}
await addon('examples/jsm/utils/BufferGeometryUtils.js');
const main=await readFile('game.mjs','utf8');
for(const x of main.matchAll(/['"]three\/addons\/([^'"]+)['"]/g))await addon('examples/jsm/'+x[1]);
for(const entry of files){
  const dest=entry.replace(/^build\//,'').replace('examples/jsm/','addons/').replace('three.module.min.js','three.module.js');
  for(const out of [target+'/vendor/three','vendor/three']){await mkdir(dirname(out+'/'+dest),{recursive:true});await cp(base+'/'+entry,out+'/'+dest);}
}
for(const path of ['index.html','styles.css','game.mjs','bgm.mjs','src','assets'])await cp(path,target+'/'+path,{recursive:true});
