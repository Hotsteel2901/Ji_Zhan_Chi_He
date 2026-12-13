// ============================================================
//  碰撞系统：AABB 空间哈希 + 斜坡面 + 胶囊解算 + 射线检测
//  - 静态世界只增不减（分块流式加载时按区块增删）
//  - 玩家/敌人解算：逐轴圆-盒推挤，台阶自动跨越由地面探测处理
// ============================================================
import * as THREE from 'three';

export const GRID = 8;

let _colId = 1;

export class Collider {
  constructor(minX, minY, minZ, maxX, maxY, maxZ, tag = 'tile') {
    this.minX = minX; this.minY = minY; this.minZ = minZ;
    this.maxX = maxX; this.maxY = maxY; this.maxZ = maxZ;
    this.tag = tag;
    this.id = _colId++;
    this.removed = false;
  }
  get cx() { return (this.minX + this.maxX) / 2; }
  get cz() { return (this.minZ + this.maxZ) / 2; }
  containsXZ(x, z, pad = 0) {
    return x >= this.minX - pad && x <= this.maxX + pad && z >= this.minZ - pad && z <= this.maxZ + pad;
  }
}

/** OBB: broadphase AABB, narrowphase in the mesh's local XZ coordinates. */
export class OrientedCollider extends Collider {
  constructor(x, y, z, hx, hy, hz, angle, tag) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const wx = Math.abs(c) * hx + Math.abs(s) * hz, wz = Math.abs(s) * hx + Math.abs(c) * hz;
    super(x - wx, y - hy, z - wz, x + wx, y + hy, z + wz, tag);
    this.obb = { x, z, c, s, minX: -hx, maxX: hx, minZ: -hz, maxZ: hz, minY: y-hy, maxY: y+hy };
  }
  containsXZ(x, z, pad = 0) {
    const b=this.obb, a=x-b.x, h=z-b.z;
    return b.c*a-b.s*h >= b.minX-pad && b.c*a-b.s*h <= b.maxX+pad &&
      b.s*a+b.c*h >= b.minZ-pad && b.s*a+b.c*h <= b.maxZ+pad;
  }
}

const SKIN = 0.00035, EPS = 1e-8;
function closest(p, a, b) { return Math.min(b,Math.max(a,p)); }
function contact(x,z,r,b) {
  const qx=x-closest(x,b.minX,b.maxX),qz=z-closest(z,b.minZ,b.maxZ),d=Math.hypot(qx,qz);
  if(d>=r-EPS)return null;
  if(d>EPS)return {nx:qx/d,nz:qz/d,depth:r-d};
  const arr=[x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z],i=arr.indexOf(Math.min(...arr));
  return {nx:i===0?-1:i===1?1:0,nz:i===2?-1:i===3?1:0,depth:r+arr[i]};
}
function sweepDisk(x,z,dx,dz,r,b) {
  let best=null;
  function hit(t,nx,nz){
    if(t>=-EPS && t<=1 && nx*dx+nz*dz < -EPS && (!best || t<best.t)) best={t:Math.max(0,t),nx,nz};
  }
  if(Math.abs(dx)>EPS){
    const nx=dx>0?-1:1,t=((nx<0?b.minX:b.maxX)+nx*r-x)/dx,side=z+dz*t;
    if(side>=b.minZ && side<=b.maxZ)hit(t,nx,0);
  }
  if(Math.abs(dz)>EPS){
    const nz=dz>0?-1:1,t=((nz<0?b.minZ:b.maxZ)+nz*r-z)/dz,side=x+dx*t;
    if(side>=b.minX && side<=b.maxX)hit(t,0,nz);
  }
  const a=dx*dx+dz*dz;
  if(a>EPS) for(const ix of [-1,1])for(const iz of [-1,1]){
    const qx=x-(ix<0?b.minX:b.maxX),qz=z-(iz<0?b.minZ:b.maxZ);
    const dot=qx*dx+qz*dz,disc=dot*dot-a*(qx*qx+qz*qz-r*r);
    if(disc<0 || dot>=0)continue;
    const t=(-dot-Math.sqrt(disc))/a, nx=(qx+dx*t)/r,nz=(qz+dz*t)/r;
    if(nx*ix>=-EPS && nz*iz>=-EPS)hit(t,nx,nz);
  }
  return best;
}
function diskAgainst(c,x,z,dx,dz,r,recover=false){
  const b=c.obb;
  if(!b)return recover?contact(x,z,r,c):sweepDisk(x,z,dx,dz,r,c);
  const a=x-b.x,h=z-b.z;
  const lx=b.c*a-b.s*h,lz=b.s*a+b.c*h;
  const hit=recover?contact(lx,lz,r,b):sweepDisk(lx,lz,b.c*dx-b.s*dz,b.s*dx+b.c*dz,r,b);
  if(hit){const {nx,nz}=hit; hit.nx=b.c*nx+b.s*nz;hit.nz=-b.s*nx+b.c*nz;}
  return hit;
}
/** Euclidean projection onto the intersection of outward contact half-planes. */
export function clipMotion(x,z,normals){
  const viable=(a,b)=>normals.every(n=>a*n.nx+b*n.nz>=-EPS);
  if(viable(x,z))return [x,z];
  let bx=0,bz=0,dist=x*x+z*z;
  for(const n of normals){
    const dot=x*n.nx+z*n.nz,a=x-dot*n.nx,b=z-dot*n.nz,err=dot*dot;
    if(err<dist && viable(a,b)){bx=a;bz=b;dist=err;}
  }
  return [bx,bz];
}
export function clipVelocity(v,out){
  if(out.normals?.length) [v.x,v.z]=clipMotion(v.x,v.z,out.normals);
  if(out.headHit && v.y>0)v.y=0;
}

export class Ramp {
  constructor(x0, z0, x1, z1, axis, y0, y1, tag = 'ramp') {
    this.x0 = Math.min(x0, x1); this.x1 = Math.max(x0, x1);
    this.z0 = Math.min(z0, z1); this.z1 = Math.max(z0, z1);
    this.axis = axis;
    this.a0 = axis === 'z' ? this.z0 : this.x0;
    this.a1 = axis === 'z' ? this.z1 : this.x1;
    this.y0 = y0; this.y1 = y1;
    this.tag = tag;
    this.ramp = true;
  }
  heightAt(x, z) {
    const c = this.axis === 'z' ? z : x;
    const t = Math.max(0, Math.min(1, (c - this.a0) / ((this.a1 - this.a0) || 1)));
    return this.y0 + (this.y1 - this.y0) * t;
  }
  containsXZ(x, z, pad = 0.001) {
    return x >= this.x0 - pad && x <= this.x1 + pad && z >= this.z0 - pad && z <= this.z1 + pad;
  }
  normal() {
    const run = (this.a1 - this.a0) || 1;
    const g = (this.y1 - this.y0) / run;
    if (this.axis === 'z') return new THREE.Vector3(0, 1, -g).normalize();
    return new THREE.Vector3(-g, 1, 0).normalize();
  }
}

export class CollisionWorld {
  constructor() {
    this.grid = new Map();
    this.colliders = [];
    this.ramps = [];
    this.stamp = new Map();
    this._stampId = 1;
    this.version = 0;
  }

  _key(ix, iz) { return ix + ',' + iz; }

  addCollider(c) {
    this.colliders.push(c);
    const ix0 = Math.floor(c.minX / GRID), ix1 = Math.floor(c.maxX / GRID);
    const iz0 = Math.floor(c.minZ / GRID), iz1 = Math.floor(c.maxZ / GRID);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const k = this._key(ix, iz);
      let arr = this.grid.get(k);
      if (!arr) { arr = []; this.grid.set(k, arr); }
      arr.push(c);
    }
    this.version++;
    return c;
  }

  addBox(cx, cy, cz, hx, hy, hz, tag) {
    return this.addCollider(new Collider(cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz, tag));
  }
  addBoxMinMax(minX, minY, minZ, maxX, maxY, maxZ, tag) {
    return this.addCollider(new Collider(minX, minY, minZ, maxX, maxY, maxZ, tag));
  }
  addRamp(r) {
    this.ramps.push(r);
    const ix0 = Math.floor(r.x0 / GRID), ix1 = Math.floor(r.x1 / GRID);
    const iz0 = Math.floor(r.z0 / GRID), iz1 = Math.floor(r.z1 / GRID);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const k = this._key(ix, iz);
      let arr = this.grid.get(k);
      if (!arr) { arr = []; this.grid.set(k, arr); }
      arr.push(r);
    }
    this.version++;
    return r;
  }

  /** 删除命中 predicate 的碰撞体（区块卸载用） */
  removeWhere(pred) {
    let n = 0;
    this.colliders = this.colliders.filter(c => { if (pred(c)) { c.removed = true; n++; return false; } return true; });
    this.ramps = this.ramps.filter(r => !pred(r));
    if (n) { this._rebuildGrid(); }
    return n;
  }

  _rebuildGrid() {
    this.grid.clear();
    this.stamp.clear();
    for (const c of this.colliders) this._insertOnly(c);
    for (const r of this.ramps) this._insertOnly(r);
    this.version++;
  }

  _insertOnly(c) {
    const isRamp = !!c.ramp;
    const minX = isRamp ? c.x0 : c.minX, maxX = isRamp ? c.x1 : c.maxX;
    const minZ = isRamp ? c.z0 : c.minZ, maxZ = isRamp ? c.z1 : c.maxZ;
    const ix0 = Math.floor(minX / GRID), ix1 = Math.floor(maxX / GRID);
    const iz0 = Math.floor(minZ / GRID), iz1 = Math.floor(maxZ / GRID);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const k = this._key(ix, iz);
      let arr = this.grid.get(k);
      if (!arr) { arr = []; this.grid.set(k, arr); }
      arr.push(c);
    }
  }

  /** 查询 XZ 包围盒内的碰撞体（去重） */
  query(minX, minZ, maxX, maxZ, out = []) {
    out.length = 0;
    const ix0 = Math.floor(minX / GRID), ix1 = Math.floor(maxX / GRID);
    const iz0 = Math.floor(minZ / GRID), iz1 = Math.floor(maxZ / GRID);
    const sid = this._stampId++;
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const arr = this.grid.get(this._key(ix, iz));
      if (!arr) continue;
      for (const c of arr) {
        const key = c.ramp ? undefined : c.id;
        if (key !== undefined) {
          if (this.stamp.get(key) === sid) continue;
          this.stamp.set(key, sid);
        } else {
          if (c._qs === sid) continue;
          c._qs = sid;
        }
        out.push(c);
      }
    }
    return out;
  }

  /** 斜坡侧面/底部阻挡：坡面高于可跨越高度时视为实体墙 */
  _rampSideBlock(c, pos, r, h, startY, stepUp) {
    if (!c.containsXZ(pos.x, pos.z, r * 0.6)) return false;
    const ry = c.heightAt(pos.x, pos.z);
    if (ry <= startY + stepUp + 0.04) return false;       // 可以走上去
    if (ry - 0.3 >= startY + h + 0.2) return false;       // 整个坡体都在头顶上方（可从下方穿过）
    return true;
  }

  _overlapCircleAABB(x, z, r, c) {
    const nx = Math.max(c.minX, Math.min(x, c.maxX));
    const nz = Math.max(c.minZ, Math.min(z, c.maxZ));
    const dx = x - nx, dz = z - nz;
    return dx * dx + dz * dz < r * r;
  }

  /** 地面探测：返回 foot 附近下方最高可站立面 */
  groundProbe(x, z, footY, stepUp = 0.01) {
    const list = this.query(x - 0.9, z - 0.9, x + 0.9, z + 0.9);
    const limit = footY + stepUp;
    let bestY = -Infinity, bestTag = null;
    const terrain = this.terrain?.(x,z);
    if(terrain && terrain.y <= limit + 0.001){bestY=terrain.y;bestTag=terrain.tag;}
    for (const c of list) {
      if (c.ramp) {
        if (!c.containsXZ(x, z)) continue;
        const y = c.heightAt(x, z);
        if (y <= limit + 0.001 && y > bestY) { bestY = y; bestTag = c.tag; }
      } else {
        if (!c.containsXZ(x, z, -0.02)) continue;
        if (c.maxY <= limit + 0.001 && c.maxY > bestY) { bestY = c.maxY; bestTag = c.tag; }
      }
    }
    return { y: bestY, tag: bestTag, found: bestY > -Infinity };
  }

  /** 顶棚探测：返回 refY+eye 上方最近的底面 */
  ceilingProbe(x, z, refY, headH) {
    const list = this.query(x - 0.6, z - 0.6, x + 0.6, z + 0.6);
    let best = Infinity;
    for (const c of list) {
      if (c.ramp) continue;
      if (!c.containsXZ(x, z, -0.05)) continue;
      if (c.minY >= refY + headH - 0.05 && c.minY < best) best = c.minY;
    }
    return best;
  }

  /** 玩家/敌人移动解算。pos 会被修改；返回碰撞信息 */
  moveAndCollide(pos, delta, r, h, stepUp, out = { hitX: false, hitZ: false, nx: 0, nz: 0, grounded: false, groundY: pos.y, headHit: false }) {
    out.hitX = out.hitZ = false; out.nx = out.nz = 0; out.headHit = false;
    out.groundTag = null;
    const normals = out.normals || (out.normals=[]);
    normals.length=0;
    const startY = pos.y;
    const rampView = (c,x,z)=>c.ramp ? (this._rampSideBlock(c,{x,z},r,h,startY,stepUp) ? {
      minX:c.x0,minZ:c.z0,maxX:c.x1,maxZ:c.z1,minY:-Infinity,maxY:Infinity
    }:null) : (c.maxY>startY+stepUp+.001 && startY+h>c.minY+.001 && startY<c.maxY-.001?c:null);
    const add = (hit)=>{
      if(!normals.some(n=>n.nx*hit.nx+n.nz*hit.nz>.9999))normals.push({nx:hit.nx,nz:hit.nz});
      out.nx+=hit.nx;out.nz+=hit.nz;
      if(Math.abs(hit.nx)>.001)out.hitX=true;
      if(Math.abs(hit.nz)>.001)out.hitZ=true;
    };
    // Only repair pre-existing overlap; normal wall contact never corrects by adding travel.
    for(let i=0;i<4;i++){
      let repair=null;
      for(const c of this.query(pos.x-r,pos.z-r,pos.x+r,pos.z+r)){
        const b=rampView(c,pos.x,pos.z);
        if(!b)continue;
        const hit=diskAgainst(b,pos.x,pos.z,0,0,r,true);
        if(hit && (!repair || hit.depth<repair.depth))repair=hit;
      }
      if(!repair)break;
      const d=Math.min(repair.depth+SKIN,r*.85);
      pos.x+=repair.nx*d;pos.z+=repair.nz*d;add(repair);
    }
    let dx=delta.x,dz=delta.z;
    for(let i=0;i<6 && dx*dx+dz*dz>EPS*EPS;i++){
      const x=pos.x,z=pos.z,tx=x+dx,tz=z+dz;
      let t=1, hits=[];
      for(const c of this.query(Math.min(x,tx)-r,Math.min(z,tz)-r,Math.max(x,tx)+r,Math.max(z,tz)+r)){
        const b=rampView(c,tx,tz);
        if(!b)continue;
        const hit=diskAgainst(b,x,z,dx,dz,r);
        if(!hit || hit.t>t+1e-7)continue;
        if(hit.t<t-1e-7){hits=[]; t=hit.t;}
        hits.push(hit);
      }
      if(!hits.length){pos.x=tx;pos.z=tz;break;}
      const advance=Math.max(0,t-SKIN/Math.hypot(dx,dz));
      pos.x+=dx*advance;pos.z+=dz*advance;
      for(const hit of hits)add(hit);
      [dx,dz]=clipMotion(dx*(1-t),dz*(1-t),normals);
    }

    // ---- Y ----
    if (delta.y <= 0) {
      const probe = this.groundProbe(pos.x, pos.z, startY, stepUp);
      const targetY = pos.y + delta.y;
      if (probe.found && probe.y <= startY + stepUp + 0.001 && targetY <= probe.y + 0.001) {
        pos.y = probe.y;
        out.grounded = true;
        out.groundY = probe.y;
        out.groundTag = probe.tag;
      } else {
        pos.y += delta.y;
        out.grounded = false;
      }
    } else {
      pos.y += delta.y;
      const list = this.query(pos.x - r, pos.z - r, pos.x + r, pos.z + r);
      for (const c of list) {
        if (c.ramp) continue;
        if (!diskAgainst(c,pos.x,pos.z,0,0,r,true)) continue;
        if (pos.y + h > c.minY && startY + h <= c.minY + 0.001) {
          pos.y = c.minY - h;
          out.headHit = true;
        }
      }
      out.grounded = false;
    }
    return out;
  }

  /** 圆形区域内是否有实体阻挡（出生点校验） */
  blocked(x, y, z, r, h) {
    const list = this.query(x - r, z - r, x + r, z + r);
    for (const c of list) {
      if (c.ramp) continue;
      if (c.maxY <= y + 0.06 || c.minY >= y + h) continue;
      if (diskAgainst(c,x,z,0,0,r,true)) return true;
    }
    return false;
  }

  /** 射线检测（DDA 沿网格推进），返回最近命中 */
  raycast(origin, dir, maxDist, opts = {}) {
    const hit = { hit: false, t: maxDist, point: null, normal: null, tag: null, collider: null };
    const seen = new Set();
    let ix = Math.floor(origin.x / GRID), iz = Math.floor(origin.z / GRID);
    const stepX = dir.x > 0 ? 1 : -1, stepZ = dir.z > 0 ? 1 : -1;
    const invX = dir.x !== 0 ? 1 / Math.abs(dir.x) : Infinity;
    const invZ = dir.z !== 0 ? 1 / Math.abs(dir.z) : Infinity;
    let tMaxX = dir.x !== 0 ? (((dir.x > 0 ? (ix + 1) * GRID : ix * GRID) - origin.x) / dir.x) : Infinity;
    let tMaxZ = dir.z !== 0 ? (((dir.z > 0 ? (iz + 1) * GRID : iz * GRID) - origin.z) / dir.z) : Infinity;
    const tDeltaX = GRID * invX, tDeltaZ = GRID * invZ;

    let t = 0;
    let guard = 0;
    while (t <= maxDist && guard++ < 400) {
      const arr = this.grid.get(this._key(ix, iz));
      if (arr) {
        for (const c of arr) {
          let key;
          if (c.ramp) { key = 'r' + c.x0 + c.z0 + c.y0 + c.y1; }
          else { key = c.id; }
          if (seen.has(key)) continue;
          seen.add(key);
          if (opts.ignore && opts.ignore(c)) continue;
          if (c.ramp) {
            const h = rayRamp(origin, dir, c, maxDist);
            if (h && h.t < hit.t) { hit.hit = true; hit.t = h.t; hit.point = h.point; hit.normal = h.normal; hit.tag = c.tag; hit.collider = c; }
          } else {
            const h = c.obb ? rayOBB(origin,dir,c,maxDist) : rayAABB(origin, dir, c, maxDist);
            if (h && h.t < hit.t) { hit.hit = true; hit.t = h.t; hit.point = h.point; hit.normal = h.normal; hit.tag = c.tag; hit.collider = c; }
          }
        }
      }
      if (tMaxX < tMaxZ) { t = tMaxX; ix += stepX; tMaxX += tDeltaX; }
      else { t = tMaxZ; iz += stepZ; tMaxZ += tDeltaZ; }
      if (t > maxDist) break;
      if (hit.hit && t > hit.t) break;
    }
    if(this.terrainRay && !opts.ignoreTerrain){
      const ground=this.terrainRay(origin,dir,hit.t);
      if(ground && ground.t<hit.t)Object.assign(hit,ground,{hit:true});
    }
    return hit;
  }
}

function rayOBB(o,d,c,maxDist){
  const b=c.obb,a=o.x-b.x,z=o.z-b.z;
  const h=rayAABB({x:b.c*a-b.s*z,y:o.y,z:b.s*a+b.c*z},{x:b.c*d.x-b.s*d.z,y:d.y,z:b.s*d.x+b.c*d.z},b,maxDist);
  if(!h)return null;
  h.point.set(o.x+d.x*h.t,o.y+d.y*h.t,o.z+d.z*h.t);
  const {x,y,z:nz}=h.normal;h.normal.set(b.c*x+b.s*nz,y,-b.s*x+b.c*nz);
  return h;
}
const _min = new THREE.Vector3(), _max = new THREE.Vector3();
export function rayAABB(o, d, c, maxDist = Infinity) {
  let tmin = 0, tmax = maxDist;
  let nx = 0, ny = 0, nz = 0;
  // X
  if (Math.abs(d.x) < 1e-9) { if (o.x < c.minX || o.x > c.maxX) return null; }
  else {
    let t1 = (c.minX - o.x) / d.x, t2 = (c.maxX - o.x) / d.x;
    let sign = -1;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; sign = 1; }
    if (t1 > tmin) { tmin = t1; nx = sign; ny = 0; nz = 0; }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  // Y
  if (Math.abs(d.y) < 1e-9) { if (o.y < c.minY || o.y > c.maxY) return null; }
  else {
    let t1 = (c.minY - o.y) / d.y, t2 = (c.maxY - o.y) / d.y;
    let sign = -1;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; sign = 1; }
    if (t1 > tmin) { tmin = t1; nx = 0; ny = sign; nz = 0; }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  // Z
  if (Math.abs(d.z) < 1e-9) { if (o.z < c.minZ || o.z > c.maxZ) return null; }
  else {
    let t1 = (c.minZ - o.z) / d.z, t2 = (c.maxZ - o.z) / d.z;
    let sign = -1;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; sign = 1; }
    if (t1 > tmin) { tmin = t1; nx = 0; ny = 0; nz = sign; }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (tmin < 0) return null;
  return { t: tmin, point: new THREE.Vector3(o.x + d.x * tmin, o.y + d.y * tmin, o.z + d.z * tmin), normal: new THREE.Vector3(nx, ny, nz) };
}

export function rayRamp(o, d, r, maxDist = Infinity) {
  const run = (r.a1 - r.a0) || 1;
  const g = (r.y1 - r.y0) / run;
  let t;
  if (r.axis === 'z') {
    const denom = d.y - g * d.z;
    if (Math.abs(denom) < 1e-9) return null;
    t = (r.y0 + g * (o.z - r.z0) - o.y) / denom;
  } else {
    const denom = d.y - g * d.x;
    if (Math.abs(denom) < 1e-9) return null;
    t = (r.y0 + g * (o.x - r.x0) - o.y) / denom;
  }
  if (t < 0 || t > maxDist) return null;
  const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
  if (!r.containsXZ(px, pz)) return null;
  return { t, point: new THREE.Vector3(px, py, pz), normal: r.normal() };
}

/** 球体射线（敌人命中） */
export function raySphere(o, d, center, radius, maxDist = Infinity) {
  const ox = o.x - center.x, oy = o.y - center.y, oz = o.z - center.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  if (c > 0 && b > 0) return -1;
  const disc = b * b - c;
  if (disc < 0) return -1;
  let t = -b - Math.sqrt(disc);
  if (t < 0) t = -b + Math.sqrt(disc);
  return (t > 0 && t <= maxDist) ? t : -1;
}

void _min; void _max;