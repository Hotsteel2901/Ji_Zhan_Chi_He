// Campaign encounter, entirely fictional. Timers are game simulation seconds.
export const WARDEN_PHASES=[
 {id:'echo',title:'Ⅰ · 闭潮甲',budget:.34,minTime:10,period:4.65,wind:1.12,window:2.10,breaks:2},
 {id:'pressure',title:'Ⅱ · 双潮分压',budget:.31,minTime:13,period:5.40,wind:1.28,window:2.45,breaks:2},
 {id:'overflow',title:'Ⅲ · 池核逆涌',budget:.35,minTime:15,period:5.55,wind:1.48,window:2.15,breaks:2},
];
export function newWarden(hp){
 return {phase:0,hp,total:hp,remaining:hp*WARDEN_PHASES[0].budget,age:0,until:1.65,
  charge:0,cycles:0,calibrated:0,stable:0,window:0,lastDamage:0,totalTime:0,pylons:new Set(),
  events:[],position:0,done:false};
}
export const phaseOf=w=>WARDEN_PHASES[w.phase];
export function objectiveOf(w){return w.phase===0?w.cycles>=2:w.phase===1?w.calibrated>=2:w.stable>=2;}
export function stepWarden(w,dt,player){
 if(!w||w.done)return [];
 w.totalTime+=dt;w.age+=dt;w.lastDamage=Math.max(0,w.lastDamage-dt);w.window=Math.max(0,w.window-dt);
 const out=[],p=phaseOf(w);
 if(w.charge>0){
   w.charge-=dt;
   if(w.charge<=0){
     w.charge=0;w.cycles++;w.window=p.window;w.until=Math.max(.85,p.period-p.wind);
     if(w.phase===2&&player.evaded)w.stable++;
     out.push({event:'release',phase:w.phase,cycle:w.cycles,origin:w.origin,angle:w.angle,target:w.target});
   }
 }else{
   w.until-=dt;
   if(w.until<=0){
     w.charge=p.wind;w.origin={x:player.bossX,z:player.bossZ};w.angle=Math.atan2(player.z-player.bossZ,player.x-player.bossX);
     w.target=w.phase===1?w.cycles%3:w.phase===2?(w.cycles+1)%3:null;
     out.push({event:'wind',phase:w.phase,cycle:w.cycles,origin:w.origin,angle:w.angle,target:w.target});
   }
 }
 w.events.push(...out.map(e=>({...e,t:w.totalTime})));
 if(w.events.length>100)w.events.splice(0,w.events.length-100);
 return out;
}
export function tuneWarden(w,i,{automatic=false}={}){
 if(!w||w.done)return false;
 if(w.phase===1&&!w.pylons.has(i)){
   w.pylons.add(i);w.calibrated++;w.window=Math.max(w.window,automatic?2.2:3.35);return true;
 }
 if(w.phase===2 && !automatic && w.window<=1.45){w.window=Math.max(w.window,1.85);return true;}
 return false;
}
export function resolveWardenDamage(w,raw,{pulse=false}={}){
 if(!w||w.done||raw<=0)return {applied:0};
 const p=phaseOf(w),active=w.window>0;
 let amt=raw*(active?1.0:pulse?.56:.16);
 // Opening can be exploited by any game loadout; one frame cannot swallow a segment.
 amt=Math.min(amt,active?w.total*.13:w.total*.045);
 const floor=objectiveOf(w)&&w.age>=p.minTime ? 0:w.total*.028;
 const before=w.remaining;
 w.remaining=Math.max(Math.min(before,floor),before-amt);w.lastDamage=.25;
 const applied=before-w.remaining;
 if(w.remaining>0){
   const future=WARDEN_PHASES.slice(w.phase+1).reduce((a,n)=>a+n.budget,0)*w.total;
   w.hp=w.remaining+future;
   return {applied,window:active,held:w.remaining<=floor+.00001&&floor>0};
 }
 if(w.phase===2){
   w.hp=0;w.done=true;w.events.push({event:'defeat',phase:2,t:w.totalTime});
   return {applied,window:active,dead:true};
 }
 w.events.push({event:'transition',phase:w.phase+1,t:w.totalTime});
 w.phase++;w.age=0;w.charge=0;w.until=1.5;w.window=.9;w.cycles=0;w.calibrated=0;w.stable=0;w.pylons.clear();
 w.remaining=w.total*phaseOf(w).budget;
 w.hp=WARDEN_PHASES.slice(w.phase).reduce((a,n)=>a+n.budget,0)*w.total;
 return {applied,window:active,transition:w.phase};
}
export function wardenDirective(w){
 if(!w)return '';
 if(w.phase===0)return w.window>0?'甲缝开放 · 压制护甲':'红环蓄力 · 离开内圈或跃过潮波';
 if(w.phase===1)return w.calibrated>=2?(w.window>0?'分压完成 · 瞄准开口':'分压完成 · 等它露出环心'):'用 E / 校准同步两座柱，或把蓝线引向未通电的柱';
 return w.stable<2?'逆涌前进入发亮水压岛，躲过两次冲波':w.window>0?'逆涌已过 · 破开核心窗口':'站位读潮 · 下一次标记会变';
}
