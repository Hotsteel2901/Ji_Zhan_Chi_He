// 手工构图。坐标与导航、地形、地标和潮汐目标共享。
export const OUTLINE = [[-7,16],[8,16],[15,11],[18,4],[29,8],[41,0],[43,-14],[36,-25],[24,-31],[23,-43],[15,-54],[5,-61],[-6,-62],[-19,-54],[-24,-42],[-24,-29],[-37,-26],[-43,-17],[-42,-6],[-36,5],[-26,9],[-16,6],[-12,12]];
export const SHARDS = [[-6,4],[6,3],[-24,2],[-36,-10],[-28,-22],[23,1],[36,-11],[29,-24],[-16,-33],[16,-36],[-12,-49],[11,-48]];
export const RELAYS = [
  { id:'west', name:'折光泵站',x:-29,z:-16,color:0xffa557 },
  { id:'east', name:'回流环廊',x:31,z:-18,color:0x70e8fc },
];
export const EXIT = {x:1,z:-52};
export const BOSS = {x:1,z:-45};
export const CRATES = [{x:-10,z:-11},{x:13,z:-13}];
export const BOARDS = [
  ['01','回声中庭','ATRIUM',0,-11,0x63ddd7],
  ['02','折光泵站','PRISM PUMP',-27,-23,0xffa557],
  ['03','回流环廊','UNDERTOW',29,-25,0x72d6ff],
  ['04','升潮穹顶','TIDE VAULT',1,-55,0xdabbff],
];
export const BASINS = [
  {x:-25,z:-10,w:9.5,d:6.1,a:.65,depth:3.1,flowX:.64,flowZ:-.16,kind:'prism'},
  {x:27,z:-8,w:12.3,d:7.1,a:-.56,depth:3.55,flowX:-.53,flowZ:-.24,kind:'undertow'},
  {x:4,z:-27,w:12.8,d:5.8,a:.26,depth:2.15,flowX:.41,flowZ:.29,kind:'spillway'},
];
export const SEA = -.055;
const MINX=-45, MAXX=45, MINZ=-64, MAXZ=18;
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
  return y+3.9*t*t*(3-2*t);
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
export function* terrainTriangles(){
  for(let z=MINZ;z<MAXZ;z++)for(let x=MINX;x<MAXX;x++){
    const k=(z-MINZ)*pitch+x-MINX;
    const a=[x,table[k],z],b=[x+1,table[k+1],z],c=[x,table[k+pitch],z+1],d=[x+1,table[k+pitch+1],z+1];
    yield [a,d,b];yield [a,c,d];
  }
}
export function* shoreTriangles(){
  for(const tri of terrainTriangles()){
    const poly=[];
    for(let i=0;i<3;i++){
      const a=tri[i],b=tri[(i+1)%3],wet=a[1]<SEA;
      if(wet)poly.push(a);
      if(wet!==(b[1]<SEA)){const t=(SEA-a[1])/(b[1]-a[1]); poly.push([a[0]+t*(b[0]-a[0]),SEA,a[2]+t*(b[2]-a[2])]);}
    }
    for(let i=2;i<poly.length;i++)yield [poly[0],poly[i-1],poly[i]];
  }
}
