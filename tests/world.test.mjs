import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene,Vector3 } from 'three';
import { World } from '../src/world/world.mjs';
globalThis.document={createElement(){return {getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{})});}};}};
const scene=new Scene(),world=new World(scene,144);
world.setQuality('low');world.prewarmSpawn();
const home={x:0,z:2,y:0};
test('shared world geometry keeps all objective targets and relays reachable',()=>{
  const points=[...world.shardPlan(12).map(s=>s.spot),...world.cratePlan().map(c=>c.spot),
    ...world.relays.map(r=>({x:r.x+1.4,y:r.y,z:r.z})),world.exitPlan().spot,world.bossSpot];
  for(const p of points){
    const route=world.nav.path(home,p,.44);
    assert.ok(route.length,`Missing route for ${JSON.stringify(p)}`);
    let prev=home;for(const q of route){assert.equal(world.nav.trace(prev,q,.42),true,`Invalid link ${JSON.stringify(prev)} -> ${JSON.stringify(q)}`);prev=q;}
  }
});
test('actual inner arc blocks line of sight and supports detour without relocating',()=>{
  const a=world.at(-7,-11), b=world.at(-7,-.3),o=new Vector3(a.x,a.y+1.3,a.z),p=new Vector3(b.x,b.y+1.1,b.z).sub(o);
  assert.equal(world.raycast(o,p.clone().normalize(),p.length()).hit,true);
  const way=world.nav.path(a,b,.42);
  assert.ok(way.length>1,JSON.stringify(way));
});
test('water masks, real terrain heights and calibrated current state agree',()=>{
  const v=world.waterAt(27,-8);
  assert.ok(v&&v.kind==='undertow');
  assert.equal(world.waterAt(38,-8),null);
  const h=world.raycast(new Vector3(27,1,-8),new Vector3(0,-1,0),10);
  assert.ok(h.hit&&h.tag==='pool');
  assert.ok(Math.abs(h.point.y+3.55)<.01);
  world.setRelay(world.relays[1],true);assert.equal(v.calm,true);
  world.setRelay(world.relays[1],false);assert.equal(v.calm,false);
});
test('Warden and every authored relay are not accidentally inside solids',()=>{
  const b=world.bossSpot;
  assert.equal(world.blocked(b.x,b.y+.05,b.z,.95,2.8),false);
  const route=world.nav.path(b,world.at(0,-23),.95);
  assert.ok(route.length);
  for(const r of world.relays) assert.ok(!world.blocked(r.x+1.4,r.y,r.z,.34,1.8));
});
