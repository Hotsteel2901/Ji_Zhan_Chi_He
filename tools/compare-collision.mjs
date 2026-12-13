import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Vector3 } from 'three';
import { CollisionWorld } from '../src/collision.mjs';
const base=resolve(process.argv[2]||'.');
const old=(await import(pathToFileURL(base+'/src/collision.mjs'))).CollisionWorld;
const inputs=Array.from({length:1000},(_,i)=>({x:-1.5+(i%31)*.035,z:-8+(i%19)*.72,dx:i%4===0?22:.065+(i%28)*.081,dz:Math.sin(i*.29)*2}));
function run(C){
  const w=new C();
  w.addBoxMinMax(0,0,-14,.045,4,14,'paper');
  w.addBoxMinMax(-9,0,6,0,6,6.09,'corner');
  const evals=s=>{
    let crossed=0,added=0;
    const a=new Vector3(),d=new Vector3(),o={};const t=performance.now();
    for(let k=0;k<s;k++){
      for(const p of inputs){
        a.set(p.x,0,p.z);d.set(p.dx,0,p.dz);w.moveAndCollide(a,d,.39,1.75,.40,o);
        if(a.x>.01&&Math.abs(a.z)<14)crossed++;
        if(Math.hypot(a.x-p.x,a.z-p.z)>Math.hypot(p.dx,p.dz)+.002)added++;
      }
    }
    return {ms:(performance.now()-t)/s,crossed:crossed/s,added:added/s};
  };
  evals(12);
  const rows=Array.from({length:21},()=>evals(4)), times=rows.map(x=>x.ms).sort((a,b)=>a-b);
  return {thousandMovesP50:+times[10].toFixed(4),thousandMovesP95:+times[19].toFixed(4),wallCrossings:rows[0].crossed,traveledFartherThanRequested:rows[0].added};
}
console.log(JSON.stringify({scenario:'same generated 1000 input vectors / wall and corner / 21 samples x4; ms per 1000 moves',before:run(old),after:run(CollisionWorld)},null,2));
