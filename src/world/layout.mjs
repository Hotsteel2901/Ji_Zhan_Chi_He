// 手工构图。坐标与导航、地形、地标和潮汐目标共享。
import { SECTORS,ARENA } from './campaign.mjs';
export const BASE_OUTLINE = [[-7,16],[8,16],[15,11],[18,4],[29,8],[41,0],[43,-14],[36,-25],[24,-31],[23,-43],[15,-54],[5,-61],[-6,-62],[-19,-54],[-24,-42],[-24,-29],[-37,-26],[-43,-17],[-42,-6],[-36,5],[-26,9],[-16,6],[-12,12]];
export const OUTLINE = [[-7,16],[8,16],[15,11],[18,4],[29,8],[43,9],[59,20],[80,17],[95,7],[98,-7],[89,-22],[87,-41],[73,-50],[57,-48],[45,-39],[33,-43],[38,-59],[40,-76],[33,-96],[24,-110],[15,-122],[-12,-122],[-27,-116],[-40,-103],[-45,-82],[-43,-63],[-34,-48],[-41,-40],[-54,-43],[-71,-41],[-85,-36],[-96,-25],[-100,-12],[-98,1],[-92,15],[-81,26],[-67,34],[-53,35],[-38,27],[-29,17],[-19,10],[-12,12]];
export const SHARDS = [[-8,3],[-28,-22],[-68,3],[-79,-21],[29,-24],[63,-15],[79,3],[70,-37],[-12,-49],[-34,-73],[30,-77],[-18,-95]];
export const RELAYS = [
  { id:'west', name:'折光泵站',x:-29,z:-16,color:0xffa557 },
  { id:'east', name:'回流环廊',x:31,z:-18,color:0x70e8fc },
];
export const EXIT=ARENA.exit;
export const BOSS=ARENA.center;
export const CRATES=[{x:-10,z:-11},{x:13,z:-13},{x:-64,z:12},{x:59,z:-30},{x:2,z:-83}];
export const BOARDS=SECTORS;
export const BASINS = [
  {x:-25,z:-10,w:9.5,d:6.1,a:.65,depth:3.1,flowX:.64,flowZ:-.16,kind:'prism'},
  {x:27,z:-8,w:12.3,d:7.1,a:-.56,depth:3.55,flowX:-.53,flowZ:-.24,kind:'undertow'},
  {x:4,z:-27,w:12.8,d:5.8,a:.26,depth:2.15,flowX:.41,flowZ:.29,kind:'spillway'},
  {x:-76,z:-25,w:13.5,d:9.5,a:-.35,depth:4.15,flowX:.38,flowZ:-.34,kind:'garden'},
  {x:64,z:-19,w:13.6,d:9.7,a:.42,depth:4.95,flowX:-.86,flowZ:.29,kind:'siphon'},
  {x:76,z:3,w:13.2,d:5.8,a:-.34,depth:2.1,flowX:-.53,flowZ:.4,kind:'canal'},
  {x:-22,z:-89,w:8.9,d:9.6,a:.84,depth:5.8,flowX:.50,flowZ:.34,kind:'pressure'},
  {x:22,z:-94,w:9.2,d:8.0,a:-.22,depth:5.5,flowX:-.51,flowZ:.22,kind:'pressure'},
  {x:-6.5,z:-97.0,w:5.4,d:3.6,a:-.47,depth:3.60,flowX:-.68,flowZ:-.27,kind:'arena'},
  {x:8.2,z:-105.5,w:5.3,d:3.25,a:.52,depth:3.62,flowX:.53,flowZ:-.37,kind:'arena'},


];
export const SEA = -.055;
export const MINX=-102, MAXX=101, MINZ=-124, MAXZ=37;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function insideBoundary(x,z){
  let inside=false;
  for(let i=0,j=OUTLINE.length-1;i<OUTLINE.length;j=i++){
    const [ax,az]=OUTLINE[i],[bx,bz]=OUTLINE[j];
    if ((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside;
  }
  return inside;
}
export function basinDist(b,x,z){
  const dx=x-b.x,dz=z-b.z,c=Math.cos(b.a),s=Math.sin(b.a);
  const lx=(c*dx+s*dz)/b.w,lz=(-s*dx+c*dz)/b.d;
  return Math.hypot(lx,lz)*(1+.036*Math.sin(Math.atan2(lz,lx)*3));
}
function rawHeight(x,z){
  let y=0;
  for(const b of BASINS){
    const d=basinDist(b,x,z);
    y=Math.min(y,-b.depth*Math.max(0,1-d*d)**1.45);
  }
  // 斜向抬升到穹顶；东西两翼都有并行上行路线。
  const t=clamp((-z-33+.14*x)/25,0,1);
  const east=clamp((x-47)/20,0,1)*clamp((-z-22)/18,0,1);
  const west=clamp((-x-42)/25,0,1)*clamp((z-9)/16,0,1);
  const main=3.9*t*t*(3-2*t);
  const ring=clamp((-z-74)/24,0,1);
  return y+main+4.1*east*east+2.6*west*west-1.8*ring*ring;
}
const pitch=MAXX-MINX+1;
const table=new Float32Array(pitch*(MAXZ-MINZ+1));
for(let z=MINZ;z<=MAXZ;z++)for(let x=MINX;x<=MAXX;x++)table[(z-MINZ)*pitch+x-MINX]=rawHeight(x,z);
export function heightAt(x,z){
  if(x<MINX || x>=MAXX || z<MINZ || z>=MAXZ)return 0;
  const ix=Math.floor(x),iz=Math.floor(z),a=x-ix,b=z-iz,k=(iz-MINZ)*pitch+ix-MINX;
  const h=table[k],d=table[k+pitch+1];
  // 采样、射线和可视地形用相同的三角剖分。
  return b<a ? h+(table[k+1]-h)*a+(d-table[k+1])*b : h+(table[k+pitch]-h)*b+(d-table[k+pitch])*a;
}
export function* terrainTriangles(bounds=[MINX,MINZ,MAXX,MAXZ]){
  const [xmin,zmin,xmax,zmax]=bounds;
  for(let z=zmin;z<zmax;z++)for(let x=xmin;x<xmax;x++){
    const k=(z-MINZ)*pitch+x-MINX;
    const a=[x,table[k],z],b=[x+1,table[k+1],z],c=[x,table[k+pitch],z+1],d=[x+1,table[k+pitch+1],z+1];
    yield [a,d,b];yield [a,c,d];
  }
}
export function* shoreTriangles(bounds, sea=SEA, accept){
  for(const tri of terrainTriangles(bounds)){
    if(accept&&!accept(tri))continue;
    const poly=[];
    for(let i=0;i<3;i++){
      const a=tri[i],b=tri[(i+1)%3],wet=a[1]<sea;
      if(wet)poly.push(a);
      if(wet!==(b[1]<sea)){const t=(sea-a[1])/(b[1]-a[1]); poly.push([a[0]+t*(b[0]-a[0]),sea,a[2]+t*(b[2]-a[2])]);}
    }
    for(let i=2;i<poly.length;i++)yield [poly[0],poly[i-1],poly[i]];
  }
}

export function bedBounds(b){
 return [Math.max(MINX,Math.floor(b.x-b.w-4)),Math.max(MINZ,Math.floor(b.z-Math.max(b.d,b.w)-4)),Math.min(MAXX,Math.ceil(b.x+b.w+4)),Math.min(MAXZ,Math.ceil(b.z+Math.max(b.d,b.w)+4))];
}
export function sectorFor(x,z){
 let seen=null,best=Infinity;for(const [id,name,en,sx,sz,color] of BOARDS){const d=(x-sx)**2+(z-sz)**2;if(d<best){seen={id,name,en,x:sx,z:sz,color};best=d;}}return seen;
}
