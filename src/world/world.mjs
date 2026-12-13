import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CollisionWorld, OrientedCollider } from '../collision.mjs';
import { OUTLINE, BASINS, BOARDS, RELAYS, EXIT, CRATES, BOSS, SEA, MINX,MINZ,MAXX,MAXZ,bedBounds,
  insideBoundary,heightAt,terrainTriangles,shoreTriangles,basinDist } from './layout.mjs';
import { INTERACT, ARENA, chooseSites } from './campaign.mjs';
import { NavGrid } from './nav.mjs';
import { materials } from './build.mjs';
import { addOuterArchitecture, addCore, addTerminals, addShortcuts, updateCore } from './archive-build.mjs';

const TAU=2*Math.PI;
export class World {
  constructor(scene,seed){
    this.scene=scene;this.seed=seed;this.collision=new CollisionWorld();
    this.collision.terrain=(x,z)=>({y:heightAt(x,z),tag:this.waterAt(x,z)?'pool':'tile'});
    this.collision.terrainRay=(o,d,len)=>this.terrainRay(o,d,len);
    this.cells=new Map();this.chunks=new Map();this.visits=new Set();this.stairRamps=[];
    this.emitters=[];this.lamps=[];this.stats={cells:10,builds:1};
    this.waterVolumes=BASINS.map(b=>({...b,minX:b.x-14,maxX:b.x+14,minZ:b.z-12,maxZ:b.z+12,surface:SEA,floor:-b.depth}));
    this.sites=chooseSites(seed);this.terminals=INTERACT.map(t=>({...t,y:heightAt(t.x,t.z),on:false}));
    this.relays=RELAYS.map(r=>({...r,y:heightAt(r.x,r.z),on:false}));
    this.buckets=new Map();this.mats={};this.terrainSections=[];this.waterSections=[];this.coreLevel=0;
    this.bossSpot={...BOSS,y:heightAt(BOSS.x,BOSS.z)};
    this.lastDry={x:0,y:0,z:2};
  }
  setQuality(preset){
    this.preset=preset;
    if(this.graph)this.graph.traverse(m=>{if(m.userData.detail)m.visible=preset!=='low';});
    materials().water.uniforms.uLite.value=preset==='low'?1:0;
  }
  add(mat,g){(this.buckets.get(mat)||this.buckets.set(mat,[]).get(mat)).push(g);}
  block(x,y,z,w,h,d,a=0,mat='wall',tag='wall'){
    this.add(mat,new THREE.BoxGeometry(w,h,d).rotateY(a).translate(x,y,z));
    if(tag)this.collision.addCollider(new OrientedCollider(x,y,z,w/2,h/2,d/2,a,tag));
  }
  bar(a,b,y,w,h,mat='rail',tag=null){
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    this.block((a[0]+b[0])/2,y,(a[1]+b[1])/2,l+.10,h,w,Math.atan2(-dz,dx),mat,tag);
  }
  cyl(x,y,z,r1,r2,h,mat,seg=16){
    this.add(mat,new THREE.CylinderGeometry(r1,r2,h,seg).translate(x,y,z));
  }
  lamp(x,y,z,color=0xadeeff,range=14,kind='default'){
    this.lamps.push({x,y,z,color,distance:range,intensity:4.9,kind,id:this.lamps.length});
  }
  arc(cx,cz,r,start,end,n,height,mat='wall'){
    for(let i=0;i<n;i++){
      const point=j=>[cx+r*Math.cos(start+(end-start)*j/n),cz+r*Math.sin(start+(end-start)*j/n)];
      const a=point(i),b=point(i+1),floor=heightAt((a[0]+b[0])/2,(a[1]+b[1])/2);
      // Tall glass and a solid ceramic plinth use the same swept OBB for both actors and shot traces.
      this.bar(a,b,floor+.53,.45,1.15,mat,'arc');
      this.bar(a,b,floor+(height+1.10)/2,.17,height-1.10,'glass','arc');
      this.bar(a,b,floor+height+.03,.32,.10,'neon');
      this.bar(a,b,floor+.13,.62,.12,'rail');
    }
  }
  arch(x,z,h,r,a,mat='rail',light='neon'){
    const cross=(u,y)=>[x+Math.cos(a)*u,y,z+Math.sin(a)*u];
    // Vertical elliptical ribs, metal frame plus emissive inner seam.
    const mk=(R,H,tube)=>{
      const pts=[];
      for(let i=0;i<=24;i++){const p=Math.PI*i/24;pts.push(new THREE.Vector3(...cross(Math.cos(p)*R,heightAt(x,z)+.15+Math.sin(p)*H)));}
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),24,tube,6,false);
    };
    this.add(mat,mk(r,h,.18));this.add(light,mk(r-.24,h-.20,.045));
    for(const u of [-r,r]){
      const [xx,,zz]=cross(u,0),yy=heightAt(xx,zz);
      this.cyl(xx,yy+.22,zz,.24,.34,.44,'rail');
    }
  }
  canopy(x,z,a,r,h,len,key='wall'){
    const positions=[];
    const across=(u,v)=>{
      const c=Math.cos(a),s=Math.sin(a);
      return [x+c*u-s*v,heightAt(x,z)+.7+h*Math.sqrt(Math.max(.12,1-(u/r)**2)),z+s*u+c*v];
    };
    for(const side of [-1,1]){
      for(let i=0;i<6;i++){
        const u=side*r*(.33+i*.105),v=side*r*(.33+(i+1)*.105);
        const p=across(u,-len/2),q=across(v,-len/2),m=across(u,len/2),n=across(v,len/2);
        positions.push(...p,...q,...n,...p,...n,...m);
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(Array(positions.length/3*2).fill(0),2));g.computeVertexNormals();
    this.add(key,g);
  }
  terrainMeshes(){
    const geo=(tris,water,sea=SEA)=>{
      const p=[],color=[],uv=[],depth=[];
      for(const tri of tris){
        for(const [x,y,z] of tri){
          p.push(x,water?sea:y,z);uv.push(x*.25,z*.25);depth.push(sea-y);
          const warm=(Math.sin(x*.115)+1)*.5;
          const c=new THREE.Color(y<SEA?0x3a8691:0x9aaaa5);
          c.lerp(new THREE.Color(y<SEA?0x1e4b6c:0x6d879d),warm*.42);
          c.multiplyScalar(.94+.06*Math.sin(x*.83+z*.64));
          color.push(c.r,c.g,c.b);
        }
      }
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
      g.setAttribute('aDepth',new THREE.Float32BufferAttribute(depth,1));
      if(!water)g.computeVertexNormals();
      return g;
    };
    const tile=materials().tile.clone();
    tile.color.setHex(0xffffff);tile.vertexColors=true;tile.roughness=.64;
    this.mats.floor=tile;
    const size=22;
    for(let z=MINZ;z<MAXZ;z+=size)for(let x=MINX;x<MAXX;x+=size){
      const near=(xx,zz)=>insideBoundary(xx,zz)||insideBoundary(xx-1.65,zz)||insideBoundary(xx+1.65,zz)||insideBoundary(xx,zz-1.65)||insideBoundary(xx,zz+1.65);
      const cells=[...terrainTriangles([x,z,Math.min(x+size,MAXX),Math.min(z+size,MAXZ)])].filter(t=>near((t[0][0]+t[1][0]+t[2][0])/3,(t[0][2]+t[1][2]+t[2][2])/3));
      if(cells.length) this.terrainSections.push(new THREE.Mesh(geo(cells,false),this.mats.floor));
    }
    for(const v of this.waterVolumes){
      const limit=bedBounds(v),pick=t=>basinDist(v,(t[0][0]+t[1][0]+t[2][0])/3,(t[0][2]+t[1][2]+t[2][2])/3)<1.15;
      const mk=sea=>{
        const m=new THREE.Mesh(geo(shoreTriangles(limit,sea,pick),true,sea),this.mats.water);
        m.layers.set(2);m.renderOrder=3;this.waterSections.push(m);return m;
      };
      v.high=mk(v.surface);
      if(v.kind==='siphon'){v.low=mk(-2.70);v.low.visible=false;}
      else if(v.kind==='arena'){v.low=mk(-1.08);v.high.visible=false;v.surface=-1.08;v.calm=true;}
    }
  }
  prewarmSpawn(){
    if(this.graph)return;
    const std=(color,roughness=.58,metalness=.18)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
    const lit=(color,k)=>new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:k,roughness:.44});
    Object.assign(this.mats,{
      wall:std(0x667e81,.67),rail:std(0x28404f,.34,.68),accent:std(0x7c4f30,.54,.32),
      neon:lit(0x59d7d3,1.2), amber:lit(0xffab66,.85), violet:lit(0xc9a7ff,.74),
      glass:new THREE.MeshStandardMaterial({color:0x826eae,roughness:.23,metalness:.55,opacity:.27,transparent:true,depthWrite:false}),
      roof:new THREE.MeshStandardMaterial({color:0x365862,roughness:.82,metalness:.19,side:THREE.DoubleSide}),
      water:materials().water
    });
    this.terrainMeshes();
    for(let i=0;i<OUTLINE.length;i++){
      const a=OUTLINE[i],b=OUTLINE[(i+1)%OUTLINE.length];
      const y=heightAt((a[0]+b[0])/2,(a[1]+b[1])/2);
      this.bar(a,b,y+1.05,.85,9.6,'wall','boundary');
      this.bar(a,b,y+.24,1.05,.42,'rail');
      this.bar(a,b,y+1.27,1,.105,'neon');
      this.bar(a,b,y+4.95,.96,.2,'rail');
      for(let t=.24;t<.92;t+=.23){
        const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
        this.cyl(x,y+1.7,z,.36,.50,6.7,'rail',7);
        this.cyl(x,y+2.75,z,.38,.38,.1,'neon',9);
      }
    }
    this.arc(-7,-11,7.1,.12,2.36,12,2.75);
    this.arc(-7,-11,7.1,3.3,4.77,8,2.75);
    this.arc(16,-19,8.1,.43,2.25,10,3.4);
    this.arc(16,-19,8.1,3.48,5.03,9,3.4);
    this.arc(-26,-13,11.4,2.34,3.91,11,2.6,'accent');
    this.arc(28,-11,10.8,-1.54,.05,10,2.45);
    for(let i=0;i<5;i++)this.arch(-1.5+i*.75,1-i*2.6,4.1+i*.29,7-i*.18,-.20);
    for(let i=0;i<4;i++)this.arch(2-i*.57,-36-i*4.7,6.6+i*.39,12.3+i*.26,.14,'rail','violet');
    for(let i=0;i<5;i++)this.arch(-25+i*1.1,-13-i*2.05,4.3,6.4,.76,'accent','amber');
    for(let i=0;i<4;i++)this.arch(28-i*.6,-7-i*2.5,4.7,7.4,-.5);
    this.canopy(-.3,-2.9,-.20,6.4,4.45,8.1,'roof');
    this.canopy(1,-44,.14,11.8,7.3,12.7,'roof');
    this.canopy(-23,-17,.76,6.8,4.35,6.4,'roof');
    this.canopy(27,-10,-.5,7.3,4.60,6.8,'roof');
    // 锐角导流板、走廊光条及相邻路径的读取标记。
    const lines=[
      [[-6,8],[-9,-3],[-17,-8],[-24,-16],[-29,-16],[-24,-24],[-15,-33],[-11,-42]],
      [[6,8],[9,-7],[19,-3],[27,-3],[35,-8],[31,-18],[29,-24],[19,-31],[12,-37]],
      [[-7,-30],[-2,-34],[1,-39],[1,-53]],
    ];
    lines.forEach((pts,k)=>{for(let j=1;j<pts.length;j++){const [a,b]=[pts[j-1],pts[j]],dx=b[0]-a[0],dz=b[1]-a[1];
      const n=Math.ceil(Math.hypot(dx,dz)/.85);
      for(let i=0;i<n;i++){const u=(i+.5)/n,x=a[0]+u*dx,z=a[1]+u*dz;
        const y=heightAt(x,z);if(y<SEA)continue;
        this.block(x,y+.025,z,.54,.025,.105,Math.atan2(-dz,dx),['amber','neon','violet'][k],null);
      }
    }});
    for(const [x,z] of [[-14,-19],[-21,-1],[21,-16],[36,-21],[-14,-37],[15,-42],[-7,-47],[8,-49]]){
      const y=heightAt(x,z);
      this.cyl(x,y+1.6,z,.55,.88,3.2,'rail',10);
      this.cyl(x,y+.6,z,.72,.76,.25,'wall',12);
      this.cyl(x,y+2.65,z,.60,.60,.15,'amber',12);
      this.block(x,y+1.6,z,.95,3.2,.95,Math.PI/4,'rail','column');
      this.lamp(x,y+2.9,z,0xffc09a,10);
    }
    for (const b of BASINS) this.lamp(b.x,1.5,b.z,0x9fcfeb,16);
    const graph=new THREE.Group();graph.name='Living Archive';this.graph=graph;
    this.flush(graph);
    for(const m of [...this.terrainSections,...this.waterSections])graph.add(m);
    addOuterArchitecture(this,graph);
    addCore(this,graph);
    for(const [num,cn,en,x,z,color] of BOARDS)this.board(num,cn,en,x,z,color);
    for(const relay of this.relays)this.makeRelay(relay);
    addTerminals(this,graph);
    addShortcuts(this,graph);
    this.scene.add(graph);
    this.nav=new NavGrid(this);
    this.chunks.set('archive',{group:graph});
  }
  flush(graph) {
    for(const [key,list] of this.buckets){
      const normalized=list.map(g=>g.index && key!=='floor' && key!=='water'?g.toNonIndexed():g);
      const merged=normalized.length===1?normalized[0]:mergeGeometries(normalized);
      for(const g of new Set([...list,...normalized]))if(g!==merged)g.dispose();
      if(!merged)throw new Error('Cannot merge '+key);
      const mesh=new THREE.Mesh(merged,this.mats[key]);
      if(key==='water'){mesh.layers.set(2);mesh.renderOrder=3;}
      if(key==='glass')mesh.renderOrder=2;
      graph.add(mesh);
    }
    this.buckets.clear();
  }
  prewarm(){this.prewarmSpawn();}
  unloadChunk(){
    if(!this.graph)return;
    this.scene.remove(this.graph);
    this.graph.traverse(o=>{
      o.geometry?.dispose();
      if(o.userData.private){o.material?.map?.dispose();o.material?.dispose();}
    });
    for(const [k,m] of Object.entries(this.mats))if(k!=='water')m.dispose();
    this.graph=null;
  }
  board(num,cn,en,x,z,color){
    const c=document.createElement('canvas'); c.width=512;c.height=160;
    const ctx=c.getContext('2d'),hex='#'+color.toString(16).padStart(6,'0');
    ctx.fillStyle='#10252e';ctx.fillRect(0,0,512,160);
    ctx.fillStyle=hex;ctx.fillRect(0,0,10,160);ctx.fillRect(23,111,462,2);
    ctx.font='bold 65px sans-serif';ctx.fillText(num,23,92);
    ctx.fillStyle='#e7fbff';ctx.font='bold 46px sans-serif';ctx.fillText(cn,136,75);
    ctx.fillStyle=hex;ctx.font='bold 22px monospace';ctx.fillText(en,140,103);
    ctx.font='15px monospace';ctx.fillText('POOLCORE  /  TIDAL ARCHIVE',27,140);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(4.6,1.44),new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide}));
    mesh.position.set(x,heightAt(x,z)+3.35,z);
    mesh.userData.private=true;this.graph.add(mesh);
  }
  makeRelay(r){
    const grp=new THREE.Group();grp.position.set(r.x,r.y+.36,r.z);
    const mk=(g,c,y)=>{
      const mat=new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.24,metalness:.36,roughness:.38});
      const m=new THREE.Mesh(g,mat);m.position.y=y;m.userData.private=true;grp.add(m);return m;
    };
    mk(new THREE.CylinderGeometry(.50,.68,.68,10),0x233e4d,0);
    mk(new THREE.TorusGeometry(.47,.08,8,28).rotateX(Math.PI/2),r.color,.34);
    r.crystal=mk(new THREE.IcosahedronGeometry(.31,1),r.color,.73);
    r.mesh=grp;this.graph.add(grp);
    this.collision.addBox(r.x,r.y+.34,r.z,.43,.34,.43,'relay');
  }
  setRelay(r,v){r.on=v;const b=this.waterVolumes.find(b=>r.id==='west'?b.kind==='prism':b.kind==='undertow');if(b)b.calm=v;r.crystal.material.emissiveIntensity=v?2.1:.24;}
  update(x,z,dt=1/60){
    updateCore(this,dt);
    this.visits.add(this.cellKey(Math.round(x/9),Math.round(z/9)));
    for(const r of this.relays){r.crystal.rotation.y+=.018;r.crystal.position.y=.74+Math.sin(r.crystal.rotation.y*2)*.095;}
  }
  cellKey(x,z){return x+','+z;}
  waterAt(x,z){
    const floor=heightAt(x,z);let best=null,d=1.22;
    for(const b of this.waterVolumes){if(floor>=b.surface||Math.abs(x-b.x)>b.w+3||Math.abs(z-b.z)>b.w+3)continue;const k=basinDist(b,x,z);if(k<d){d=k;best=b;}}
    return best;
  }
  liquidAt(x,z){return this.waterAt(x,z);}
  groundAt(x,z,y,s=.01){return this.collision.groundProbe(x,z,y,s);}
  ceilingAt(x,z,y,h){return this.collision.ceilingProbe(x,z,y,h);}
  blocked(x,y,z,r,h){return this.collision.blocked(x,y,z,r,h);}
  moveAndCollide(p,d,r,h,s,o){return this.collision.moveAndCollide(p,d,r,h,s,o);}
  raycast(o,d,m){return this.collision.raycast(o,d,m);}
  terrainRay(o,d,len){
    const sample=t=>{const x=o.x+d.x*t,z=o.z+d.z*t;return o.y+d.y*t-heightAt(x,z);};
    if(d.y>=0 && o.y>5)return null;
    let a=0,prev=sample(0);
    if(prev<-.02)return null;
    for(let t=Math.min(.65,len);a<len;t=Math.min(t+.65,len)){
      const q=sample(t);
      if(q<=0 && prev>=0){
        let lo=a,hi=t;
        for(let i=0;i<8;i++){const m=(lo+hi)/2;if(sample(m)>0)lo=m;else hi=m;}
        const at=(lo+hi)/2, x=o.x+d.x*at,z=o.z+d.z*at,y=heightAt(x,z);
        const n=new THREE.Vector3(heightAt(x-.05,z)-heightAt(x+.05,z),.1,heightAt(x,z-.05)-heightAt(x,z+.05)).normalize();
        return {t:at,point:new THREE.Vector3(x,y,z),normal:n,tag:y<SEA?'pool':'tile',collider:null};
      }
      a=t;prev=q;
    }
    return null;
  }
  at(x,z,tag='tile'){return {x,z,y:heightAt(x,z),tag};}
  shardPlan(count,seed){
    return this.sites.slice(0,count).map((s,index)=>({index,spot:this.at(s.x,s.z),site:s,cx:Math.round(s.x/9),cz:Math.round(s.z/9)}));
  }
  setArenaFlood(on){
    for(const v of this.waterVolumes.filter(v=>v.kind==='arena')){
      v.surface=on?SEA:-1.08;v.high.visible=on;v.low.visible=!on;v.calm=!on;
    }
  }
  setSiphon(on){
    const v=this.waterVolumes.find(v=>v.kind==='siphon');
    v.surface=on?-2.70:SEA;v.calm=on;
    if(v.high)v.high.visible=!on;
    if(v.low)v.low.visible=on;
  }
  setGate(g,on){
    if(g.open===on)return;g.open=on;g.mesh.visible=!on;
    if(on)this.collision.removeWhere(c=>c===g.col);
    else {g.col.removed=false;this.collision.addCollider(g.col);}
    this.nav?.layers.clear();
  }
  setTerminal(t,on){
    t.on=on;
    if(t.pilot)t.pilot.material.emissiveIntensity=on?2.2:.21;
    if(t.id==='siphon')this.setSiphon(on);
    for(const g of this.gates??[])if(g.link===t.id)this.setGate(g,on);
    this.coreLevel=(this.terminals.filter(x=>x.on&&x.id!=='survey').length)/5;
  }
  exitPlan(){return {cx:0,cz:-2,spot:this.at(EXIT.x,EXIT.z,'roof')};}
  cratePlan(){return CRATES.map(c=>({spot:this.at(c.x,c.z)}));}
  randomSpot(rng,px,pz,minR,maxR,nearY){
    for(let i=0;i<38;i++){
      const a=rng()*TAU,r=minR+rng()*(maxR-minR),x=px+Math.cos(a)*r,z=pz+Math.sin(a)*r;
      if(!insideBoundary(x,z))continue;
      const p=this.at(x,z);if(Math.abs(p.y-(nearY??0))>3.6 || this.blocked(x,p.y,z,.77,2.4))continue;
      return p;
    }
    return null;
  }
}
