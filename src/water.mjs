// ============================================================
//  水体交互：涟漪 / 浪花 / 水面射线 / 入水判定
//  （水面网格本身由世界分块合并渲染，这里只管动态效果与查询）
// ============================================================
import * as THREE from 'three';
import { materials } from './world/build.mjs';

export class WaterSystem {
  constructor(scene, world, fx) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.audio = null;                 // 由 game 注入
    this.ripples=Array.from({length:8},()=>({age:4,x:0,z:0,power:0}));
    this.nextRipple=0;
  }

  dispose() {
    this.ripples.length=0;
    for(const v of materials().water.uniforms.uSurges.value)v.set(0,0,-1,0);
  }

  /** 水面高度（若点在某个水体内；不检查 y） */
  surfaceAt(x, z) {
    const v = this.world.waterAt(x, z);
    return v ? v.surface : null;
  }

  volumeAt(x, z) { return this.world.waterAt(x, z); }

  /** 判断某点是否在水下 */
  isUnder(x, y, z) {
    const v = this.world.waterAt(x, z);
    return v ? y < v.surface : false;
  }

  /** 射线与最近水面求交（用于射击） */
  raycast(origin, dir, maxDist) {
    let best = null;
    for (const v of this.world.waterVolumes) {
      if (dir.y === 0) continue;
      const t = (v.surface - origin.y) / dir.y;
      if (t < 0 || t > maxDist) continue;
      const px = origin.x + dir.x * t, pz = origin.z + dir.z * t;
      if (this.world.waterAt(px,pz)!==v) continue;
      if (!best || t < best.t) best = { t, point: new THREE.Vector3(px, v.surface, pz), volume: v };
    }
    return best;
  }

  /** 子弹入水：浪花 + 涟漪 */
  bulletImpact(point, power = 1) {
    this.splash(point.x, point.z, point.y, power, { bullet: true });
    if (this.audio) this.audio.waterHit(power);
  }

  splash(x, z, y, power = 1, o = {}) {
    const surf = this.surfaceAt(x, z); if(surf===null)return;
    const n = this.world.preset==='low'?(o.bullet?4:8):(o.bullet?7:14);
    this.fx.burst({ x, y: surf + 0.05, z }, o.bullet ? 0xcfeff8 : 0xbfe8f4, n * power, o.bullet ? 2.4 : 3.2, 0.55, o.bullet ? 0.05 : 0.075, { grav: 12, up: 1.1 });
    this.ripple(x, z, surf, Math.min(2.4, 0.8 + power));
    if (!o.bullet && this.audio) this.audio.splash(power);
  }

  ripple(x,z,y,power=1) {
    if(this.surfaceAt(x,z)===null)return;
    const n=this.world.preset==='low'?4:8;
    const r=this.ripples[this.nextRipple++%n];
    Object.assign(r,{age:0,x,z,power:Math.min(2,power)});
  }

  update(dt) {
    const slots=materials().water.uniforms.uSurges.value;
    for(let i=0;i<this.ripples.length;i++){
      const r=this.ripples[i];r.age+=dt;
      slots[i].set(r.x,r.z,r.age<1.45?r.age:-1,r.power);
    }
  }
}
