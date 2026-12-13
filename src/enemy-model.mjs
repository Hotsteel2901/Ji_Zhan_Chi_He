import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const GEO_CACHE=new Map();
function shape(w,h,depth,curve){
  const p=new THREE.Shape();p.moveTo(0,h*.5);
  p.quadraticCurveTo(w*.48,h*.53,w*.5,h*.23);
  p.bezierCurveTo(w*.52,-h*.08,w*.29,-h*.42,0,-h*.5);
  p.bezierCurveTo(-w*.29,-h*.42,-w*.52,-h*.08,-w*.5,h*.23);
  p.quadraticCurveTo(-w*.48,h*.53,0,h*.5);
  const g=new THREE.ExtrudeGeometry(p,{depth,bevelEnabled:true,bevelThickness:curve,bevelSize:curve,bevelSegments:2,curveSegments:9,steps:1});
  return g.translate(0,0,-depth*.5).computeVertexNormals()||g;
}
function form(rx,ry,rz){return new THREE.SphereGeometry(1,14,9).scale(rx,ry,rz);}
function cap(r,len){return new THREE.CapsuleGeometry(r,len,4,10);}
function tor(r,t){return new THREE.TorusGeometry(r,t,8,22);}
function pipe(pts,r=.032){
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p))),12,r,6,false);
}
function place(g,x,y,z,rz=0,ry=0){return g.rotateZ(rz).rotateY(ry).translate(x,y,z);}
function bundle(gs,s){
  const list=gs.map(g=>g.index?g.toNonIndexed():g);
  const merged=mergeGeometries(list).scale(s,s,s);
  for(const g of new Set([...gs,...list]))g.dispose();
  return merged;
}
function geometry(type,s){
  if(GEO_CACHE.has(type))return GEO_CACHE.get(type);
  const boss=type==='warden',brute=type==='brute',stalker=type==='stalker',spit=type==='spitter';
  const w=boss?.62:brute?.64:stalker?.48:spit?.46:.46;
  const chest=[
    form(w*.53,.31,.192).translate(0,.24,0),form(w*.35,.19,.15).translate(0,.035,0),
    place(shape(w,.40,.06,.034),0,.31,.151),
  ];
  const ribs=[],glow=[],fins=[];
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const y=.46-i*.105;
      ribs.push(place(shape(.145-i*.011,.115,.047,.019),side*(w*.41-i*.010),y,.164,side*(.42+i*.15),side*.26));
      glow.push(pipe([[side*.077,y-.03,.211],[side*(w*.30),y-.01,.224],[side*(w*.49),y+.027,.169]],.007));
    }
    fins.push(pipe([[side*.055,.08,-.14],[side*.13,.27,-.23],[side*.18,.46,-.23],[side*.23,.52,-.12]],.028));
    if(boss||brute){
      ribs.push(place(shape(.32,.24,.19,.046),side*.40,.49,0,side*.39));
      fins.push(place(new THREE.ConeGeometry(.075,.33,9),side*.46,.68,-.07,-side*.43));
    }
    if(stalker)fins.push(place(shape(.14,.34,.027,.014),side*.31,.48,-.07,side*.65));
    if(spit){
      fins.push(form(.13,.17,.12).translate(side*.29,.43,-.13));
      glow.push(tor(.076,.013).rotateY(side*.72).translate(side*.245,.45,-.012));
    }
  }
  const head=[form(.190,.214,.176),place(shape(.27,.245,.061,.027),0,.014,.155),form(.119,.071,.109).translate(0,-.123,.097)];
  const eyes=[],horns=[];
  for(const side of [-1,1]){
    eyes.push(place(shape(spit?.078:.084,.028,.015,.007),side*.070,.036,.197,side*.38));
    horns.push(pipe([[side*.143,-.107,.05],[side*.187,-.018,.07],[side*.183,.095,-.010],[side*.13,.151,-.05]],.023));
    if(boss||stalker)horns.push(pipe([[side*.125,.097,-.04],[side*.183,.208,-.065],[side*.244,.292,-.132],[side*.248,.388,-.204]],boss?.037:.026));
    if(brute)horns.push(place(shape(.13,.19,.068,.023),side*.15,.004,.097,side*.15));
  }
  if(boss){
    eyes.push(form(.025,.039,.016).translate(0,.109,.201));
    for(let i=0;i<6;i++){
      const side=i<3?-1:1,j=i%3;
      fins.push(pipe([[side*.11,.44-j*.11,-.14],[side*(.33+j*.06),.55-j*.14,-.31],[side*(.59-j*.06),.39-j*.17,-.54],[side*(.72-j*.06),.56-j*.21,-.71]],.033));
      const y=.56-j*.21;glow.push(form(.031,.033,.031).translate(side*(.72-j*.06),y,-.71));
    }
  }
  const arm=[cap(brute?.116:.090,.22).translate(0,-.143,0),form(.088,.086,.076).translate(0,-.329,0)];
  const wrist=[cap(.071,.184).translate(0,-.13,0),place(shape(.112,.22,.034,.016),0,-.118,.061),form(.076,.066,.064).translate(0,-.273,.021)];
  for(const dx of [-.045,0,.045])wrist.push(pipe([[dx,-.27,.041],[dx*1.13,-.36,.06],[dx*1.29,-.38,.114]],.013));
  const leg=[cap(.10,.28).translate(0,-.20,0),place(shape(.141,.234,.037,.027),0,-.205,.072),form(.082,.077,.086).translate(0,-.421,0)];
  const shin=[cap(.071,.266).translate(0,-.19,0),place(shape(.112,.237,.04,.017),0,-.175,.050),form(.084,.057,.15).translate(0,-.408,.069)];
  const crown=[tor(.25,.018).rotateX(Math.PI/2)];
  for(let i=0;i<7;i++){const a=i*2*Math.PI/7;crown.push(place(new THREE.OctahedronGeometry(.037),Math.cos(a)*.253,0,Math.sin(a)*.253));}
  const g={};for(const [k,v] of Object.entries({chest,ribs,glow,fins,head,eyes,horns,arm,wrist,leg,shin,crown}))g[k]=bundle(v,s);
  GEO_CACHE.set(type,g);return g;
}
export function buildEnemyModel(def,isBrute){
  const root=new THREE.Group(),type=def.id,boss=!!def.boss,s=def.scale,g=geometry(type,s);
  const skinMat=new THREE.MeshStandardMaterial({color:0x273940,emissive:0x000000,roughness:.62,metalness:.22,transparent:true});
  const armor=new THREE.MeshStandardMaterial({color:boss?0x786348:isBrute?0x744752:type==='spitter'?0x688160:type==='stalker'?0x92613f:0x4a8888,roughness:.38,metalness:.58,transparent:true});
  const glowMat=new THREE.MeshStandardMaterial({color:0x102326,emissive:def.eye,emissiveIntensity:1.4});
  const eyeMat=new THREE.MeshStandardMaterial({color:0xfff4dc,emissive:def.eye,emissiveIntensity:2.1,transparent:true});
  const joint=(parent,x,y,z)=>{const r=new THREE.Group();r.position.set(x*s,y*s,z*s);parent.add(r);return r;};
  const mesh=(p,k,m)=>{const x=new THREE.Mesh(g[k],m);p.add(x);return x;};
  const hipY=.91*s,neckY=1.60*s,shoulderY=1.37*s;
  const body=joint(root,0,.91,0);
  const torso=mesh(body,'chest',skinMat);mesh(body,'ribs',armor);mesh(body,'fins',armor);mesh(body,'glow',glowMat);
  const core=new THREE.Mesh(new THREE.OctahedronGeometry(.104*s,1),glowMat);core.position.set(0,.265*s,.232*s);body.add(core);
  const head=joint(body,0,.69,0);mesh(head,'head',skinMat);mesh(head,'eyes',eyeMat);mesh(head,'horns',armor);
  const arms=[],elbows=[],legs=[],knees=[];
  for(const side of [-1,1]){
    const arm=joint(body,side*(isBrute?.422:.331),.46,0);arms.push(arm);mesh(arm,'arm',skinMat);
    const fore=joint(arm,0,-.333,0);elbows.push(fore);mesh(fore,'wrist',armor);
    const leg=joint(root,side*.16,.9,0);legs.push(leg);mesh(leg,'leg',skinMat);
    const knee=joint(leg,0,-.427,0);knees.push(knee);mesh(knee,'shin',armor);
  }
  let bossHalo=null;
  if(boss){bossHalo=mesh(head,'crown',glowMat);bossHalo.position.y=.463*s;bossHalo.rotation.x=.21;}
  const hits=[
    {anchor:head,offset:[0,.012,0],scale:[.195,.23,.19],part:'head'},
    {anchor:body,offset:[0,.28,.025],scale:[isBrute?.37:.29,.36,.25],part:'body'},
    ...legs.map(anchor=>({anchor,offset:[0,-.23,0],scale:[.13,.31,.14],part:'leg'})),
    ...knees.map(anchor=>({anchor,offset:[0,-.20,.035],scale:[.105,.24,.145],part:'leg'})),
    ...arms.map(anchor=>({anchor,offset:[0,-.12,0],scale:[.121,.24,.124],part:'body'})),
  ];
  return {root,body,head,armL:arms[0],armR:arms[1],legL:legs[0],legR:legs[1],elbows,knees,
    skinMat,eyeMat,glowMat,armor,core,torso,scale:s,hipY,neckY,shoulderY,bossHalo,hits};
}
