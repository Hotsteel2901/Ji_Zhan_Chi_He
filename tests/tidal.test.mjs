import test from 'node:test';
import assert from 'node:assert/strict';
import { BASINS,SEA,SHARDS,RELAYS,EXIT,BOSS,CRATES,heightAt,insideBoundary,shoreTriangles } from '../src/world/layout.mjs';
import { airStep,relayProgress,tideBonus } from '../src/world/tide.mjs';
test('every campaign objective is inside landscape and not in an oxygen trap',()=>{
  const list=[...SHARDS.map(([x,z])=>({x,z})),...RELAYS,EXIT,BOSS,...CRATES];
  for(const v of list){assert.ok(insideBoundary(v.x,v.z));assert.ok(heightAt(v.x,v.z)>-5.0,JSON.stringify(v));}
  assert.ok(heightAt(EXIT.x,EXIT.z)>1.9);
});
test('shore is geometrically clipped to terrain: triangle centers strictly wet',()=>{
  let n=0;
  for(const tri of shoreTriangles()){
    const [x,,z]=tri.reduce((a,v)=>a.map((q,i)=>q+v[i]/3),[0,0,0]);
    if(heightAt(x,z)<SEA+1e-6)n++;
    else assert.fail(`Dry water point: ${x},${z}`);
  }
  assert.ok(n>500);
  for(const b of BASINS)assert.ok(heightAt(b.x,b.z)<(b.kind==='arena'?-1.08:-1.9));
});
test('submersion, oxygen recovery, calibrate/cancel, and optional boss scaling',()=>{
  assert.ok(airStep(1,true,16)<.01);
  assert.ok(airStep(0,false,2)>.90);
  assert.equal(relayProgress(.92,true,.25),1);
  assert.equal(relayProgress(.6,false,.3),0);
  assert.deepEqual([0,1,2].map(tideBonus),[1,.87,.72]);
});
