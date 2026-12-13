import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Scene } from 'three';
import { World } from '../src/world/world.mjs';
import { OUTLINE,BASE_OUTLINE,insideBoundary,heightAt,BASINS,BOARDS } from '../src/world/layout.mjs';
import { ARENA } from '../src/world/campaign.mjs';
globalThis.document={createElement(){return {getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{} )});}};}};
const out=resolve(process.argv[2]||'qa-v6'), seed=51012777,start={x:0,y:0,z:2};
await mkdir(out,{recursive:true});
const w=new World(new Scene(),seed);w.prewarmSpawn();for(const t of w.terminals)w.setTerminal(t,true);
const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const bootRoute=(world,items,origin=start)=>{
  let missing=[],legs=[], meter=0,position=origin,max=0;
  for(const q of items){
    const path=world.nav.path(position,q,.40);
    if(!path.length){missing.push(q);continue;}
    let next=position,leg=0;
    for(const p of path){leg+=d(next,p);next=p;}
    meter+=leg;max=Math.max(leg,max);legs.push({id:q.id??q.tag??null,m:leg,points:path});
    position=q;
  }
  return {m:meter,longestLeg:max,legs,missing};
};
const area=p=>Math.abs(p.reduce((a,[x,z],i)=>a+x*p[(i+1)%p.length][1]-z*p[(i+1)%p.length][0],0))/2;
const coords=(id)=>{const s=w.sites.find(p=>p.id===id);return {...w.at(s.x,s.z),id};};
const terminal=(id)=>{const t=w.terminals.find(t=>t.id===id);return {...w.at(t.x+1.6,t.z),id};};
const west=['survey','court','prism','echo-link','bell','garden','undertow','siphon','window','shore','gallery','vault','press-west','return','press-east','balance','shell','core'];
const east=['survey','court','undertow','siphon','shore','window','gallery','prism','echo-link','bell','garden','vault','press-east','balance','press-west','return','shell','core'];
const route=ids=>bootRoute(w,[...ids.map(id=>w.sites.some(s=>s.id===id)?coords(id):terminal(id)),{...w.bossSpot,id:'warden'},{...w.exitPlan().spot,id:'heart'}]);
const isInside=(poly,x,z)=>{let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
 const [a,b]=poly[i],[c,d]=poly[j]; if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;}return inside;};
const sample=(world,poly,h)=>{
 let valid=0,wet=0,sites=0;
 for(let z=-123.5;z<37;z++)for(let x=-101.5;x<101;x++){
  if(!isInside(poly,x,z))continue;sites++;
  const y=h(x,z);
  if(world.blocked(x,y,z,.32,1.8))continue;
  valid++;if(world.waterAt(x,z))wet++;
 }
 return {inside1mCells:sites,unobstructed1mCells:valid,wetCells:wet};
};
const result={seed,new:{area:area(OUTLINE),sectors:10,waterVolumes:BASINS.length,tileSampling:sample(w,OUTLINE,heightAt),west:route(west),east:route(east),returnLegs:[]}};
const rpts=[[-55,-7],[-67,-27],[-30,-25],[-17,-2],[1,-13],[31,-17],[58,-8],[72,-37],[45,-36],[25,-41],[0,-56],[-23.4,-78],[24.6,-78],[0,-90]];
for(let i=0;i<rpts.length;i++){
 const p=w.at(...rpts[i]),q=w.at(...rpts[(i+1)%rpts.length]);result.new.returnLegs.push(bootRoute(w,[q],p));
}
if(process.argv[3]){
 const path=pathToFileURL(resolve(process.argv[3]));
 const [{World:Old},{heightAt:oldHeight}]=await Promise.all([import(path+'/src/world/world.mjs'),import(path+'/src/world/layout.mjs')]);
 const old=new Old(new Scene(),seed);old.prewarmSpawn();
 const sites=old.shardPlan(12,seed).map(e=>e.spot),items=[];
 let last=start;
 while(sites.length){sites.sort((a,b)=>d(last,a)-d(last,b));last=sites.shift();items.push(last);}
 result.before={area:area(BASE_OUTLINE),sectors:4,waterVolumes:old.waterVolumes.length,tileSampling:sample(old,BASE_OUTLINE,oldHeight),nearestTraceRoute:bootRoute(old,[...items,old.bossSpot,old.exitPlan().spot])};
}
await writeFile(out+'/map-metrics.json',JSON.stringify(result,null,2)+'\n');
const c=(x,z)=>[510+x*4.27,606+z*4.27];
const ln=(path)=>path.map(([x,z])=>c(x,z).join(',')).join(' ');
const map=[
 '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1030 840" role="img" aria-label="Poolcore v6 spoiler-free campaign map">',
 '<defs><radialGradient id="bg"><stop stop-color="#163846"/><stop offset="1" stop-color="#07141f"/></radialGradient><pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="#446874" stroke-width=".5" opacity=".28"/></pattern></defs>',
 '<rect width="1030" height="840" fill="url(#bg)"/><rect x="28" y="28" width="974" height="784" fill="url(#grid)" rx="16" stroke="#55747f"/>',
 '<text fill="#d6fafd" x="50" y="72" font-size="31" font-family="sans-serif" font-weight="bold">激战池核 v6 · 池核回响</text><text x="51" y="97" fill="#9ec6ce" font-size="14" font-family="monospace">LIVING ARCHIVE / TEN DISTRICTS / SPOILER-FREE</text>',
 `<polygon points="${ln(OUTLINE)}" fill="#153849" stroke="#76acb9" stroke-width="2"/>`,
 `<polygon points="${ln(BASE_OUTLINE)}" fill="#2b5960" fill-opacity=".28" stroke="#7aafaa" stroke-dasharray="6 5" stroke-width="1.3"/>`,
];
for(const b of BASINS){const [x,z]=c(b.x,b.z);map.push(`<ellipse cx="${x}" cy="${z}" rx="${b.w*4.27}" ry="${b.d*4.27}" fill="#2586a2" fill-opacity=".47" stroke="#72c7d6" stroke-width="1.6" transform="rotate(${b.a*180/Math.PI} ${x} ${z})"/>`);}
for(const [color,path] of [
 ['#e9a86e',[[0,-11],[-27,-19],[-44,-3],[-61,-1],[-74,-19],[-69,-34],[-43,-32],[-27,-23]]],
 ['#75ddeb',[[0,-11],[24,-15],[46,-8],[61,-11],[78,-12],[82,-30],[69,-36],[52,-39],[29,-25],[24,-17]]],
 ['#be9af4',[[0,-11],[0,-55],[-24,-70],[-26,-82],[-17,-93],[0,-102],[19,-92],[24,-76],[16,-63],[0,-55]]],
 ]){
 map.push(`<polyline points="${ln(path)}" fill="none" stroke="${color}" stroke-opacity=".82" stroke-width="2.6" stroke-dasharray="5 5" stroke-linecap="round"/>`);
}
for(const [id,name,en,a,b,col] of BOARDS){
 const [x,z]=c(a,b),color='#'+col.toString(16);
 const ox=id==='10'?22:id==='09'?-95:11;
 map.push(`<circle cx="${x}" cy="${z}" r="5" fill="${color}" stroke="#c3edf0"/><text x="${x+ox}" y="${z-7}" font-size="15" fill="${color}" font-family="sans-serif" paint-order="stroke" stroke="#0d2632" stroke-width="4">${id} ${name}</text>`);
}
for(const g of w.gates){const [x,z]=c(g.x,g.z);map.push(`<rect x="${x-3}" y="${z-3}" width="6" height="6" fill="#efbd79" transform="rotate(45 ${x} ${z})"/>`);}
for(const t of w.terminals){const [x,z]=c(t.x,t.z);map.push(`<rect x="${x-3.5}" y="${z-3.5}" width="7" height="7" fill="#9ae2db" stroke="#fff" transform="rotate(45 ${x} ${z})"/>`);}
map.push('<g font-family="sans-serif" fill="#c4e6e8" font-size="14"><text x="53" y="761">虚线青框：v5 枢纽　　青菱：管线仪器　　金菱：连通后打开的回程闸</text><text x="53" y="786">橙 / 蓝 / 紫：西翼回声、东翼虹吸、北侧分压路线　　不标注碎片藏点</text></g></svg>');
await writeFile(out+'/POOLCORE-v6-Map.svg',map.join('\n'));
console.log(JSON.stringify({before:result.before?{...result.before,nearestTraceRoute:{m:result.before.nearestTraceRoute.m,missing:result.before.nearestTraceRoute.missing}}:null,
 new:{area:result.new.area,sample:result.new.tileSampling,west:{m:result.new.west.m,missing:result.new.west.missing},east:{m:result.new.east.m,missing:result.new.east.missing},returnLegs:result.new.returnLegs.map(x=>({m:x.m,missing:x.missing.length}))}},null,2));
