import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { World } from '../src/world/world.mjs';
import { CAMPAIGN, INTERACT, ARENA, chooseSites, canBoot, canTake, newCampaign } from '../src/world/campaign.mjs';
import { BASINS, OUTLINE, BASE_OUTLINE, heightAt, insideBoundary } from '../src/world/layout.mjs';
import { newWarden, stepWarden, resolveWardenDamage, tuneWarden, WARDEN_PHASES } from '../src/warden.mjs';
globalThis.document={createElement(){return {getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{})});}};}};
const w=new World(new Scene(),73519);w.prewarmSpawn();w.setQuality('low');
const start={x:0,y:0,z:2};
const at=([x,z])=>w.at(x,z);
const area=p=>Math.abs(p.reduce((a,[x,z],i)=>a+x*p[(i+1)%p.length][1]-z*p[(i+1)%p.length][0],0))/2;
test('authored expansion changes topology and ground footprint, not an inflated old outline',()=>{
  assert.ok(area(OUTLINE)>area(BASE_OUTLINE)*3);
  assert.equal(w.stats.cells,10);
  assert.ok(BASINS.length>=8);
  assert.ok(heightAt(70,-40)-heightAt(52,-14)>3.5);
  for(const p of [...INTERACT,ARENA.center,ARENA.exit])assert.ok(insideBoundary(p.x,p.z),JSON.stringify(p));
});
test('both variants of every trace and all physical instruments are accessible',()=>{
  for(const t of w.terminals)w.setTerminal(t,true);
  const pts=[...CAMPAIGN.flatMap(s=>s.forms.map(at)),...w.terminals.map(t=>w.at(t.x+1.36,t.z)),
    ...w.pylons.map(p=>w.at(p.x+1.22,p.z)),w.exitPlan().spot,w.bossSpot];
  for(const p of pts){
    const route=w.nav.path(start,p,.44);
    assert.ok(route.length,`Missing route for ${JSON.stringify(p)}`);
    let prev=start;for(const q of route){assert.ok(w.nav.trace(prev,q,.42),`Unwalkable edge ${JSON.stringify(prev)} -> ${JSON.stringify(q)}`);prev=q;}
  }
});
test('32 seeds preserve 12 unique traces, change placements, and cannot skip channel requirements',()=>{
  const signatures=new Set();
  for(let i=1;i<=32;i++){
    const points=chooseSites(131313*i);
    assert.equal(new Set(points.map(p=>p.id)).size,12);
    signatures.add(points.map(p=>p.x+':'+p.z).join(';'));
  }
  assert.ok(signatures.size>=16,signatures.size);
  const c=newCampaign(),window=CAMPAIGN.find(s=>s.id==='window');
  CAMPAIGN.forEach(s=>c.found.add(s.id));
  assert.equal(canTake(c,window),false);assert.equal(canBoot(c),false);
  c.flags.add('siphon');assert.equal(canTake(c,window),true);
  c.flags.add('echo-link');c.flags.add('press-west');assert.equal(canBoot(c),false);
  c.flags.add('press-east');assert.equal(canBoot(c),true);
});
test('siphon lowering changes water geometry and still supports reset; opening the gate changes ray collision',()=>{
  const v=w.waterVolumes.find(b=>b.kind==='siphon'),t=w.terminals.find(x=>x.id==='siphon'),g=w.gates.find(x=>x.link===t.id);
  w.setTerminal(t,false);const sea=v.surface;assert.ok(v.high.visible&&!v.low.visible);
  const o=new Vector3(g.x+Math.sin(g.a)*1.2,g.y+.8,g.z+Math.cos(g.a)*1.2);
  const ray=new Vector3(-Math.sin(g.a),0,-Math.cos(g.a));
  assert.equal(w.raycast(o,ray,2.4).tag,'shortcut');
  w.setTerminal(t,true);assert.ok(v.surface<sea-2);
  assert.ok(!v.high.visible&&v.low.visible);
  assert.notEqual(w.raycast(o,ray,2.4).tag,'shortcut');
});
function fight({raw,helpers,mobile}){
  const w=newWarden(1500),times=[],events={};
  for(let i=0;i<2400&&!w.done;i++){
    const t=i/30;
    const rs=stepWarden(w,1/30,{x:0,z:-97,bossX:0,bossZ:-101,evaded:w.phase===2&&(helpers||w.cycles%2===1)});
    for(const e of rs)events[e.phase]=1+(events[e.phase]??0);
    if(w.phase===1&&w.age>4&&!w.pylons.has(0))tuneWarden(w,0,{automatic:!helpers});
    if(w.phase===1&&w.age>(helpers?7:10)&&!w.pylons.has(1))tuneWarden(w,1,{automatic:!helpers});
    if(i%(mobile?5:4)!==0)continue;
    const res=resolveWardenDamage(w,raw);
    if(res.transition!==undefined||res.dead)times.push(t);
  }
  assert.equal(w.done,true,JSON.stringify({phase:w.phase,hp:w.hp,times,events}));
  return {times,events,total:w.totalTime};
}
test('a single absurd burst cannot cross a phase, even after piling up blocked damage',()=>{
  const w=newWarden(1500);
  for(let i=0;i<30;i++)resolveWardenDamage(w,500000);
  assert.equal(w.phase,0);assert.ok(w.hp>1000);
});
test('normal loadout and high-burst strategy both see the three active styles',()=>{
  const a=fight({raw:26,helpers:false,mobile:false}),b=fight({raw:16000,helpers:true,mobile:true});
  for(const x of [a,b]){
    assert.equal(x.times.length,3);assert.ok(x.total>=38-1/30);
    assert.ok(x.times[0]>=WARDEN_PHASES[0].minTime-1/30);assert.ok(x.events[0]>=4&&x.events[1]>=4&&x.events[2]>=4);
  }
});
