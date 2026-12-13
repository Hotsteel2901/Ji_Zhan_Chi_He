import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld,OrientedCollider,clipMotion,clipVelocity } from '../src/collision.mjs';
import { Vector3 } from 'three';
const P=(x,y,z)=>new Vector3(x,y,z);
const close=(actual,expected,eps=.003)=>assert.ok(Math.abs(actual-expected)<eps,`${actual} != ${expected}`);
const world=()=>{const w=new CollisionWorld();w.addBox(0,-.5,0,100,.5,100,'floor');return w;};
test('grazing a wall clips inward velocity but preserves tangent and never adds displacement',()=>{
  const w=world();w.addBoxMinMax(1,0,-8,1.1,4,8);
  const p=P(0,0,0),d=P(3,-.01,2);
  const out=w.moveAndCollide(p,d,.4,1.75,.42);
  close(p.x,.6);close(p.z,2);
  const v=P(30,0,20);clipVelocity(v,out);
  close(v.x,0);close(v.z,20);
  assert.ok(p.length()<=d.length());
});
test('standing on a corner cannot sneak through or eject at repeated low-frame input',()=>{
  const w=world();w.addBoxMinMax(1,0,-5,1.15,6,5);w.addBoxMinMax(-5,0,1,5,6,1.15);
  const p=P(.59,0,.59);
  for(let i=0;i<24;i++){
    const d=P(17,-.03,14),o=w.moveAndCollide(p,d,.4,1.75,.38),v=d.clone();clipVelocity(v,o);
    assert.ok(p.x<.601&&p.z<.601);assert.ok(p.x>.58&&p.z>.58);
    assert.ok(v.length()<.04);assert.equal(w.blocked(p.x,p.y,p.z,.4,1.75),false);
  }
});
test('swept collision at 120 m per step cannot tunnel through a 3cm pane',()=>{
  const w=world();w.addBoxMinMax(1,0,-5,1.03,6,5);
  const p=P(-11,0,0);
  w.moveAndCollide(p,P(120,-.3,0),.36,1.8,.38);close(p.x,.64);
});
test('inclined rotated panels use physical geometry for rays and swept contacts',()=>{
  const w=world();w.addCollider(new OrientedCollider(0,1.5,0,4,1.5,.14,Math.PI/4,'glass'));
  const pos=P(0,0,3),d=P(0,-.03,-7);
  const o=w.moveAndCollide(pos,d,.43,1.8,.4);
  assert.ok(pos.x>1&&pos.z<1);assert.ok(!w.blocked(pos.x,0,pos.z,.43,1.8));
  assert.ok(o.normals.length>=1); const v=d.clone();clipVelocity(v,o);assert.ok(v.length()<d.length());
  const ray=w.raycast(P(0,1,3),P(0,0,-1),7);
  assert.equal(ray.tag,'glass');close(ray.t,3-Math.SQRT2*.14);
});
test('rounded corner is not hit in the square broad-phase alone',()=>{
  const w=world();w.addBoxMinMax(0,0,0,2,2,2);
  const p=P(-.5,0,-.37);w.moveAndCollide(p,P(.25,0,0),.4,1.75,.32);
  close(p.x,-.25);
});
test('head hit projects vertical component; a jump over short cover still traverses',()=>{
  const w=world();w.addBoxMinMax(-2,2,-2,2,2.4,2,'roof');w.addBoxMinMax(3,0,-1,4,.21,1,'step');
  const p=P(0,0,0);const o=w.moveAndCollide(p,P(0,6,0),.4,1.7,.4);close(p.y,.3);
  const v=P(0,4,0);clipVelocity(v,o);assert.equal(v.y,0);
  const q=P(2.2,0,0);w.moveAndCollide(q,P(1,-.015,0),.4,1.7,.38);close(q.x,3.2);close(q.y,.21);
});
test('multi-normal constraints neither bounce nor create energy',()=>{
  for(let i=0;i<800;i++){
    const a=i*.227,b=i*.701,c=i*.039;
    const v=[Math.cos(a)*8,Math.sin(a)*8],ns=[{nx:Math.cos(b),nz:Math.sin(b)},{nx:Math.cos(c),nz:Math.sin(c)}];
    const [x,z]=clipMotion(...v,ns);
    assert.ok(Math.hypot(x,z)<=8.0000001);
    assert.ok(ns.every(n=>n.nx*x+n.nz*z>=-1e-7));
  }
});
