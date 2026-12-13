// Small, self-contained material set for the authored map.
import * as THREE from 'three';
let shared;
export function materials(){
  if(shared)return shared;
  const c=document.createElement('canvas');c.width=c.height=128;
  const x=c.getContext('2d');
  x.fillStyle='#4d6367'; x.fillRect(0,0,128,128);
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    const y=row*32,u=col*32,n=((row*37+col*19)%11)-5;
    x.fillStyle=`rgb(${199+n},${217+n},${217+n})`;x.fillRect(u+1.1,y+1.1,30,30);
    x.fillStyle='#c4e0e16a';x.fillRect(u+1,y+1,30,1);
    x.fillStyle='#172d3c31';x.fillRect(u+1,y+30,30,1);
    for(let i=0;i<12;i++){x.fillStyle=i%2?'#243e4b14':'#e4f7fa3a';x.fillRect(u+3+(i*7+n+30)%26,y+3+(i*11+n+30)%26,1+(i%2),1);}
  }
  const tex=new THREE.CanvasTexture(c);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=3;
  shared={water:makeWaterMaterial(),tile:new THREE.MeshStandardMaterial({map:tex,vertexColors:true,envMapIntensity:.11,color:0xffffff,roughness:.66,metalness:.05})};
  return shared;
}
function makeWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime:{value:0},uFoam:{value:1},uEnvMap:{value:null},uEnvK:{value:0},uLite:{value:0},
      uPlayer:{value:new THREE.Vector2()},uTide:{value:new THREE.Vector2(1,1)},uSurges:{value:Array.from({length:8},()=>new THREE.Vector4(0,0,-1,0))},
    },
    side:THREE.DoubleSide, transparent:true,depthWrite:false,
    vertexShader:`
      attribute float aDepth;
      uniform float uTime,uLite;
      varying vec3 vWorld; varying float vDep;
      void main(){
        vec4 wp=modelMatrix*vec4(position,1.0);
        vDep=max(0.0,aDepth);
        float interior=smoothstep(0.03,0.64,vDep);
        float wave=sin(wp.x*0.81+wp.z*0.39-uTime*1.35)+0.56*sin(wp.z*1.47-wp.x*0.37+uTime*1.08);
        wp.y+=interior*wave*0.030*(1.0-uLite*0.73);
        vWorld=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;
      }`,
    fragmentShader:`
      uniform float uTime,uEnvK,uLite,uFoam;
      uniform vec2 uPlayer,uTide;
      uniform vec4 uSurges[8];
      uniform samplerCube uEnvMap;
      varying vec3 vWorld;varying float vDep;
      void main(){
        vec2 p=vWorld.xz;
        vec2 flow=p.x>12.0?vec2(-0.52,-0.24)*uTide.y:p.x<-14.0?vec2(0.61,-0.16)*uTide.x:vec2(.41,.29);
        vec2 q=p-flow*uTime;
        float a=sin(dot(q,vec2(1.63,.81)))*.64+sin(dot(q,vec2(-.86,2.95)))*.36;
        float b=sin(dot(q.yx,vec2(1.75,-.38))+a*.91);
        float glimmer=sin(dot((p-uPlayer),vec2(2.4,-2.4))-uTime)*exp(-length(p-uPlayer)*.65)*.040;
        float glint=pow(max(0.0,a*.45+b*.55),6.0);
        float depth=1.0-exp(-vDep*.93);
        vec3 view=normalize(cameraPosition-vWorld);
        vec3 n=normalize(vec3(-.075*cos(q.x*1.63+q.y*.81),gl_FrontFacing?1.0:-1.0,.083*b));
        float fres=pow(1.0-clamp(abs(dot(n,view)),0.0,1.0),3.8);
        vec3 shallow=vec3(.09,.43,.41),deep=vec3(.018,.12,.245),metal=vec3(.155,.39,.52);
        vec3 c=mix(shallow,deep,depth);
        c=mix(c,metal,fres*.57)+glint*vec3(.36,.78,.75)*(.65+.31*fres);
        if(uLite<.5 && uEnvK>.01)c=mix(c,textureCube(uEnvMap,reflect(-view,n)).rgb,fres*uEnvK*.47);
        float foam=(1.0-smoothstep(.014,.19+sin(q.x*3.3+q.y*2.2)*.040,vDep))*smoothstep(.01,.044,vDep);
        float pulse=0.0;
        for(int i=0;i<8;i++){
          vec4 r=uSurges[i];
          if(r.z<0.0 || (uLite>.5 && i>=4))continue;
          float dist=length(p-r.xy),ring=r.z*(1.95+r.w);
          pulse+=exp(-abs(dist-ring)*13.0)*max(0.0,1.0-r.z*.92)*.42*r.w;
        }
        c+=vec3(.38,.67,.66)*(foam*.54*uFoam+min(.5,pulse)+glimmer);
        float alpha=(.34+depth*.52+fres*.13)*smoothstep(0.0,.16,vDep);
        gl_FragColor=vec4(c,clamp(alpha,0.0,.96));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
