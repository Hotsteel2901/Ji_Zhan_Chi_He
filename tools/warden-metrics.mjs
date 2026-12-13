// Simulation-time constraint probe; not measured human fight duration.
import {newWarden,stepWarden,resolveWardenDamage,tuneWarden} from '../src/warden.mjs';
const tiers=[
 {name:'standard/no support; bait sweep',raw:26,hold:4,assist:false},
 {name:'high burst/support; manual faster calibration',raw:25000,hold:5,assist:true},
];
for(const s of tiers){
 const w=newWarden(1500),segments=[],events=[0,0,0];
 for(let i=0;i<3600&&!w.done;i++){
  const q=stepWarden(w,1/30,{x:0,z:-96,bossX:0,bossZ:-101,evaded:w.phase===2&&(s.assist||w.cycles%2===1)});
  for(const e of q)if(e.event==='release')events[e.phase]++;
  if(w.phase===1&&w.age>4&&!w.pylons.has(0))tuneWarden(w,0,{automatic:!s.assist});
  if(w.phase===1&&w.age>(s.assist?7:10)&&!w.pylons.has(1))tuneWarden(w,1,{automatic:!s.assist});
  if(i%s.hold)continue;
  const r=resolveWardenDamage(w,s.raw);
  if(r.transition!==undefined||r.dead)segments.push(+w.totalTime.toFixed(3));
 }
 console.log(JSON.stringify({scenario:s.name,complete:w.done,phaseEndSeconds:segments,releaseCounts:events,simFightSeconds:+w.totalTime.toFixed(3)}));
}
