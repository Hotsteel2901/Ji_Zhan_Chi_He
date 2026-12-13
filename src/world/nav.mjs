import { insideBoundary,heightAt } from './layout.mjs';
const SIZE=1.9,OX=-102,OZ=-124,W=108,H=86,N=W*H;
const DIR=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
class Heap {
  q=[];
  push(n,p){let i=this.q.length;this.q.push([n,p]);while(i){const j=(i-1)>>1;if(this.q[j][1]<=p)break;this.q[i]=this.q[j];i=j;}this.q[i]=[n,p];}
  pop(){const a=this.q,r=a[0],v=a.pop();if(!a.length)return r;let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1][1]<a[j][1])j++;if(a[j][1]>=v[1])break;a[i]=a[j];i=j;}a[i]=v;return r;}
  get length(){return this.q.length;}
}
export class NavGrid {
  constructor(world){
    this.world=world;this.layers=new Map();this.lastExpanded=0;
  }
  xy(i){return {x:OX+(i%W)*SIZE,z:OZ+Math.floor(i/W)*SIZE};}
  layer(radius){
    const r=radius<=.55?.55:radius<=.85?.85:1.23;
    if(this.layers.has(r))return this.layers.get(r);
    const nodes=new Array(N), edges=new Int8Array(N*8).fill(-1);
    for(let i=0;i<N;i++){
      const p=this.xy(i);p.y=heightAt(p.x,p.z);
      if(insideBoundary(p.x,p.z) && !this.world.blocked(p.x,p.y,p.z,r,Math.max(1.65,r*2.4)))nodes[i]=p;
    }
    const layer={r,nodes,edges};this.layers.set(r,layer);return layer;
  }
  trace(a,b,r){
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    // Traverse using the authoritative collision solver, in bounded terrain segments.
    const n=Math.max(1,Math.ceil(len/1.2)),p={x:a.x,y:heightAt(a.x,a.z),z:a.z},out={};
    for(let i=0;i<n;i++){
      const xx=a.x+dx*(i+1)/n,zz=a.z+dz*(i+1)/n;
      const y=heightAt(xx,zz);
      if(!insideBoundary(xx,zz)||Math.abs(y-p.y)>.75)return false;
      this.world.moveAndCollide(p,{x:xx-p.x,y:-1,z:zz-p.z},r,Math.max(1.65,r*2.4),.72,out);
      if(Math.abs(p.x-xx)+Math.abs(p.z-zz)>.015)return false;
      p.y=y;
    }
    return true;
  }
  nearest(p,layer){
    const ix=Math.round((p.x-OX)/SIZE),iz=Math.round((p.z-OZ)/SIZE);
    let best=-1,d=Infinity;
    for(let s=1;s<=3;s++){
      for(let z=Math.max(0,iz-s);z<=Math.min(H-1,iz+s);z++)
        for(let x=Math.max(0,ix-s);x<=Math.min(W-1,ix+s);x++){
          const k=z*W+x,n=layer.nodes[k];if(!n)continue;
          const q=(n.x-p.x)**2+(n.z-p.z)**2;
          if(q<d&&this.trace(p,n,layer.r)){d=q;best=k;}
        }
      if(best>=0)return best;
    }
    return -1;
  }
  path(a,b,r=.46){
    const layer=this.layer(r);this.lastExpanded=0;
    if(Math.hypot(a.x-b.x,a.z-b.z)<12 && this.trace(a,b,layer.r))return [{x:b.x,y:heightAt(b.x,b.z),z:b.z}];
    const start=this.nearest(a,layer),end=this.nearest(b,layer);
    if(start<0||end<0)return [];
    const {nodes,edges}=layer, goal=nodes[end], open=new Heap();
    const g=new Float32Array(N).fill(Infinity),came=new Int16Array(N).fill(-1),done=new Uint8Array(N);
    const heur=p=>Math.hypot(p.x-goal.x,p.z-goal.z);
    open.push(start,heur(nodes[start]));g[start]=0;
    while(open.length && this.lastExpanded<4100){
      const [i]=open.pop();if(done[i])continue;done[i]=1;this.lastExpanded++;
      if(i===end){
        const route=[];for(let at=end;at!==-1;at=came[at])route.push(nodes[at]);
        route.reverse();route.push({x:b.x,y:heightAt(b.x,b.z),z:b.z});
        const result=[];let from=a;
        for(let j=0;j<route.length;){
          let k=Math.min(route.length-1,j+4);
          while(k>j&&!this.trace(from,route[k],layer.r))k--;
          const pt=route[k];result.push(pt);from=pt;j=k+1;
        }
        return result;
      }
      const ix=i%W,iz=Math.floor(i/W);
      for(let k=0;k<8;k++){
        const [dx,dz]=DIR[k],nx=ix+dx,nz=iz+dz;
        if(nx<0||nx>=W||nz<0||nz>=H)continue;
        const j=nz*W+nx;if(!nodes[j]||done[j])continue;
        const e=i*8+k;
        if(edges[e]<0)edges[e]=this.trace(nodes[i],nodes[j],layer.r)?1:0;
        if(!edges[e])continue;
        const slope=Math.abs(nodes[i].y-nodes[j].y);
        const water=nodes[j].y<-.8?.13:0;
        const q=g[i]+SIZE*(k<4?1:Math.SQRT2)+slope*.32+water;
        if(q>=g[j])continue;
        g[j]=q;came[j]=i;open.push(j,q+heur(nodes[j]));
      }
    }
    return [];
  }
}
