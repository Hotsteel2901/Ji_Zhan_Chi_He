import * as THREE from 'three';
import { OrientedCollider } from '../collision.mjs';
import { heightAt } from './layout.mjs';
import { ARENA, CAMPAIGN } from './campaign.mjs';
const TAU=2*Math.PI;

export function addOuterArchitecture(w,graph) {
  // Each district is its own batching scope; one distant district can frustum-cull independently.
  const section=(name,fn)=>{
    const g=new THREE.Group();g.name=name;fn();w.flush(g);graph.add(g);
  };
  const arc=w.arc.bind(w);
  const deck=(x,z,width,dep,a=.0)=>{
    const y=heightAt(x,z);w.block(x,y+.125,z,width,.25,dep,a,'rail','floor');
  };
  const lines=(path,mat)=>{
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],n=Math.ceil(Math.hypot(dx,dz)/1.4);
      for(let j=0;j<n;j++){
        const k=(j+.5)/n,x=a[0]+dx*k,z=a[1]+dz*k,y=heightAt(x,z);
        w.block(x,y+.022,z,.60,.03,.105,Math.atan2(-dz,dx),mat,null);
      }
    }
  };
  const pillar=(x,z,h=3,c='neon')=>{
    const y=heightAt(x,z);w.cyl(x,y+h*.5,z,.37,.62,h,'rail',8);
    w.cyl(x,y+h*.84,z,.40,.40,.105,c,10);
    w.block(x,y+h*.5,z,.74,h,.74,.5,'wall','buttress');
  };
  section('05听潮回廊',()=>{
    for(let j=0;j<9;j++)w.arch(-47-j*4.3,4+Math.sin(j*.58)*4,4.9+j*.12,6.4,.5+Math.PI/2,'rail','amber');
    w.canopy(-68,4,Math.PI/2,7.4,6,23,'roof');
    arc(-62,-2,10.7,.20,2.40,10,3.1,'accent');
    arc(-62,-2,10.7,3.35,4.40,7,2.8,'accent');
    for(const [x,z,high] of [[-67,2,3.1],[-59,4,6.1],[-51,3,5.1]]){
      const y=heightAt(x,z);
      w.cyl(x,y+high,z,.67,1.12,1.23,'accent',16);w.cyl(x,y+high-.67,z,1.12,1.20,.18,'amber',16);
      pillar(x,z+1.45,high+1.8,'amber');
    }
    lines([[-37,3],[-44,7],[-61,9],[-70,8],[-80,7],[-89,-2],[-87,-15]],'amber');
  });
  section('06沉镜花园',()=>{
    arc(-76,-24,15.4,.47,2.52,12,2.25);
    arc(-76,-24,13.2,4.0,5.42,8,2.35);
    for(let i=0;i<6;i++)w.arch(-80+i*4.5,-31+i*.95,3.5+i%3*.55,5.1,.96*Math.PI,'rail','neon');
    for(const [x,z] of [[-82,-21],[-77,-20],[-92,-10],[-82,-3],[-63,-17],[-57,-26]]){
      const y=heightAt(x,z);pillar(x,z,3.4,'neon');
      for(let k=0;k<4;k++){
        const a=k*1.45;w.add('rail',new THREE.SphereGeometry(1.0,9,6).scale(.20,1.2,.45).rotateZ(k%2===0?.62:-.62).rotateY(a).translate(x+Math.sin(a)*.45,y+1.45+k*.26,z+Math.cos(a)*.45));
      }
    }
    lines([[-90,-17],[-78,-31],[-71,-35],[-59,-35],[-52,-26],[-37,-20]],'neon');
  });
  section('07虹吸井场',()=>{
    arc(64,-19,14.45,-.9,.95,10,2.9);
    arc(64,-19,14.45,2.38,3.65,8,2.45);
    for(let i=0;i<5;i++)w.arch(51+i*6,-10-i*.6,4.3+i*.18,6.2,.4+Math.PI/2,'rail','neon');
    for(const [x,z] of [[70,-13],[62,-23],[73,-27],[80,-15],[85,-3]])pillar(x,z,4.45);
    for(const [x,z] of [[62,-16],[65,-18],[67,-21]]){
      const y=heightAt(x,z);
      w.cyl(x,y+2.5,z,.4,.58,5.0,'rail',12);
      for(let k=0;k<3;k++)w.cyl(x,y+.7+k*1.1,z,.62,.62,.12,k===1?'amber':'neon',12);
    }
    lines([[35,-15],[46,-8],[57,-8],[66,-7],[76,-6],[84,-4],[86,5],[79,10]],'neon');
  });
  section('08高差栈庭',()=>{
    arc(70,-37,9.3,.94,3.47,10,2.7);
    for(let i=0;i<5;i++)w.arch(70-i*5.25,-41+i*.75,5.0-i*.22,7.1,1.18+Math.PI/2,'rail','violet');
    w.canopy(69,-39,Math.PI/2,6.5,4.5,13,'roof');
    for(const [x,z] of [[70,-44],[74,-36],[67,-32],[55,-39],[57,-27]])pillar(x,z,4.7,'violet');
    lines([[84,-10],[82,-22],[78,-32],[73,-42],[64,-45],[54,-39],[43,-31],[35,-30]],'violet');
  });
  section('09逆流压力廊',()=>{
    // Two independent approaches join a transversal around the north shaft.
    for(const s of [-1,1]){
      for(let i=0;i<6;i++)w.arch(s*(13+i*2.4),-59-i*4.25,4.3+i%2*.72,6.4,s*.25,'rail',s<0?'amber':'neon');
      arc(s*22,-88,12.6,s<0?1.10:.32,s<0?3.78:2.09,13,3.45);
      arc(s*13,-72,7.3,s<0?2.15:3.55,s<0?3.9:5.3,9,3.15);
      lines([[s*7,-51],[s*12,-62],[s*19,-68],[s*27,-76],[s*31,-83],[s*23,-90],[s*19,-99]],s<0?'amber':'neon');
      for(const z of [-65,-74,-83])pillar(s*32,z,4.15,s<0?'amber':'neon');
    }
    w.canopy(1,-77,.14,12,7.4,12,'roof');
  });
  section('10池核总腔',()=>{
    for(const s of [-1,1]){
      arc(s*7,-101,14.2,s<0?2.1:4.75,s<0?3.9:6.18,10,2.95);
      for(const z of [-94,-104,-111])pillar(s*(z===-111?9:15),z,4.65,'violet');
      for(const [x,z] of [[s*12,-103],[s*7,-110]])deck(x,z,3,4,s*.35);
    }
    for(let i=0;i<5;i++)w.arch(0,-94-i*4.9,7.8+i*.25,15.3-i*.9,.08,'rail','violet');
    w.canopy(0,-105,.08,14,8.4,16,'roof');
    lines([[0,-80],[0,-89],[0,-96],[0,-113]],'violet');
  });
  // A physical environmental marker near every possible relic, not a UI breadcrumb line.
  section('调谐铭标',()=>{
    for(const s of CAMPAIGN){
      const [x,z]=s.forms[0],y=heightAt(x,z),mat=s.channel==='tide'?'neon':s.channel==='pressure'?'violet':'amber';
      for(const side of [-1,1])w.cyl(x+side*.51,y+.35,z-.9,.12,.20,.70,'rail',8);
      w.block(x,y+.72,z-.9,1.10,.14,.14,-.12,mat,null);
    }
  });
}

export function addCore(w,scene){
  const x=0,z=-108,y=heightAt(x,z);
  const core=new THREE.Group();core.name='池核：虹吸玻璃心室';core.position.set(x,y,z);scene.add(core);
  const play=(geometry,color,emi=0,opacity=1)=>{
    const m=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:emi,roughness:.31,metalness:.57,transparent:opacity<1,opacity,depthWrite:opacity===1,side:THREE.DoubleSide});
    const obj=new THREE.Mesh(geometry,m);obj.userData.private=true;core.add(obj);return obj;
  };
  const base=play(new THREE.CylinderGeometry(2.61,3.3,.86,18),0x4c5e70,.12);base.position.y=.43;
  const pedestal=play(new THREE.CylinderGeometry(1.80,2.15,1.27,20),0x647686,.18);pedestal.position.y=1.03;
  const inner=play(new THREE.IcosahedronGeometry(2.11,3),0x8bbbff,.57,.83);inner.position.y=6.15;
  const glass=play(new THREE.SphereGeometry(2.69,20,14).scale(1,1.32,1),0xb7c4ff,.10,.19);glass.position.y=6.15;
  const hoops=[];
  for(let i=0;i<3;i++){
    const h=play(new THREE.TorusGeometry(3.00+i*.16,.101-i*.019,8,50),[0x92e5df,0xc5aef5,0xffbd92][i],.58);
    h.position.y=6.15;h.rotation.set(1.02+i*.76,i*.93,.33);hoops.push(h);
  }
  for(let k=0;k<6;k++){
    const a=k*TAU/6,pts=[new THREE.Vector3(Math.cos(a)*4.55,.15,Math.sin(a)*4.55),
     new THREE.Vector3(Math.cos(a)*4.45,2.2,Math.sin(a)*4.45),new THREE.Vector3(Math.cos(a)*3.3,3.1,Math.sin(a)*3.3),
     new THREE.Vector3(Math.cos(a)*2.8,4.5,Math.sin(a)*2.8)];
    play(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),18,.19,8),k%2?0x7eaabd:0xc3a27b,.15);
  }
  const high=play(new THREE.CylinderGeometry(.025,.29,18,7,1,true),0xa7ceff,.77,.23);high.position.y=13.0;
  const crown=play(new THREE.TorusGeometry(1.93,.078,7,40),0x8ee3ef,1.2);crown.position.y=11.44;crown.rotation.x=Math.PI/2;
  w.core={group:core,inner,hoops,high,crown,t:0,level:0};
  w.lamp(x,y+5,z,0xabbeff,18);
  w.collision.addBox(x,y+.52,z,1.73,.52,1.73,'core-plinth');
}
export function addTerminals(w,graph){
  const pillar=(t,col)=>{
    const g=new THREE.Group();g.position.set(t.x,t.y,t.z);graph.add(g);
    const mk=(geo,c,y,i=.3)=>{
      const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:c,metalness:.43,roughness:.49,emissive:c,emissiveIntensity:i}));
      m.position.y=y;m.userData.private=true;g.add(m);return m;
    };
    mk(new THREE.CylinderGeometry(.59,.86,.58,12),0x304454,.30,.10);
    mk(new THREE.CylinderGeometry(.33,.53,.65,10),0x455263,.87,.16);
    mk(new THREE.TorusGeometry(.355,.068,7,22).rotateX(Math.PI/2),col,1.11,.52);
    t.pilot=mk(new THREE.OctahedronGeometry(.25,1),col,1.40,.22);
    w.collision.addBox(t.x,t.y+.475,t.z,.43,.475,.43,'terminal');
  };
  for(const t of w.terminals)pillar(t,t.color);
  w.pylons=ARENA.pylons.map((p,i)=>{
    const t={...p,y:heightAt(p.x,p.z),active:false,i};
    pillar(t,0x8acafa);return t;
  });
}
export function addShortcuts(w,graph){
  w.gates=[];
  const defs=[
    {link:'echo-link',x:-50,z:-24,a:.19,color:0xd4a865,name:'西翼反冲闸'},
    {link:'siphon',x:53,z:-29,a:-.31,color:0x7ecee1,name:'虹吸回桥闸'},
    {link:'press-west',x:-14,z:-83,a:.11,color:0xc4a6fe,name:'西分压回程'},
    {link:'press-east',x:13,z:-83,a:-.11,color:0xc4a6fe,name:'东分压回程'},
  ];
  for(const t of defs){
    const y=heightAt(t.x,t.z),c=Math.cos(t.a),d=Math.sin(t.a),g=new THREE.Group();
    g.name=t.name;g.position.set(t.x,y,t.z);g.rotation.y=t.a;graph.add(g);
    const mark=new THREE.MeshStandardMaterial({color:t.color,emissive:t.color,emissiveIntensity:.36,roughness:.61,metalness:.55});
    const door=new THREE.Mesh(new THREE.BoxGeometry(4.8,2.3,.42),mark);
    door.position.y=1.15;door.userData.private=true;g.add(door);
    for(const side of [-1,1]){
      const x=t.x+side*c*4.85,z=t.z-side*d*4.85;
      const base=heightAt(x,z);
      w.block(x,Math.min(base,y)+1.28,z,5.12,2.9,.67,t.a,'wall','shortcut-wing');
      w.block(x,Math.min(base,y)+2.77,z,5.15,.10,.68,t.a,t.link==='siphon'?'neon':'violet',null);
    }
    const col=w.collision.addCollider(new OrientedCollider(t.x,y+1.1,t.z,2.43,1.24,.23,t.a,'shortcut'));
    w.gates.push({...t,y,mesh:door,col,open:false});
  }
  w.flush(graph);
}
export function updateCore(w,dt){
  const c=w.core;if(!c)return;
  c.t+=dt;c.level+=(w.coreLevel-c.level)*Math.min(1,dt*2.2);
  c.inner.rotation.y+=dt*(.19+c.level*.64);
  c.inner.rotation.x=.16*Math.sin(c.t*.52);
  c.inner.material.emissiveIntensity=.42+c.level*1.08+Math.sin(c.t*3)*.12;
  c.high.material.opacity=.07+c.level*.27;
  c.crown.rotation.z+=dt*(.22+c.level*.67);
  c.hoops.forEach((h,i)=>{h.rotation.y+=dt*(.15+(c.level*.25))*(i===1?-1:1);h.material.emissiveIntensity=.34+c.level*.95;});
  for(const p of w.pylons??[])p.pilot.material.emissiveIntensity=p.active?2.5:.22;
}
