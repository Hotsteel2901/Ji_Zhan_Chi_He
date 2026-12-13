// Phase-aligned exploration and danger beds, plus separate authored cues.
const TRACKS = [
  {id:'menu',name:'琥珀水位',en:'Amber Waterline',bpm:91},
  {id:'explore',name:'玻璃环流',en:'Glass Circulation',bpm:168},
  {id:'danger',name:'断潮节拍',en:'Undertow Breaks',bpm:168},
  {id:'boss',name:'潮位倒悬',en:'Inverted Tide',bpm:168},
  {id:'victory',name:'穹顶回光',en:'Daybreak Vault',bpm:111},
  {id:'loss',name:'沉音',en:'Down to Silence',bpm:111},
];
let audio=null,ctx=null,filter=null,gain=null,active=[],epoch=0,serial=0,manual=false,index=0,zone='menu',muted=false;
let volume=.68,paused=false,under=false,intensity=0,lastChange=0;
const VOICE={menu:.76,explore:.77,danger:.82,boss:.72,victory:.8,loss:.82};
function show(){
  const tr=TRACKS[index];
  bgm._onChange?.(tr,index);
}
function mix(){
  if(!ctx)return;
  const t=ctx.currentTime;
  gain.gain.setTargetAtTime(muted?0:volume*(paused?.16:1)*.72,t,.10);
  filter.frequency.setTargetAtTime(under?1370:18000,t,.14);
  for(const a of active){
    const to=a.id==='danger'&&!manual?Math.max(0,Math.min(1,(intensity-.20)*2.1))*VOICE.danger:VOICE[a.id];
    a.v.gain.setTargetAtTime(to,t,.15);
  }
}
async function play(id){
  if(!ctx)return;
  const seq=++serial;
  const ids=id==='explore'&&!manual?['explore','danger']:[id];
  const old=active;
  try{
    const bufs=await Promise.all(ids.map(x=>audio.loadSample(x)));
    if(seq!==serial)return;
    const start=ctx.currentTime+.065;
    for(const a of old){
      a.v.gain.cancelScheduledValues(start);
      a.v.gain.setTargetAtTime(0,start,.13);
      try{a.node.stop(start+.76);}catch{}
    }
    active=bufs.map((buffer,i)=>{
      const cue=ids[i],node=ctx.createBufferSource(),v=ctx.createGain();
      node.buffer=buffer;node.loop=cue!=='victory'&&cue!=='loss';
      node.loopEnd=buffer.duration;
      v.gain.value=0;
      node.connect(v);v.connect(filter);
      node.onended=()=>{node.disconnect();v.disconnect();};
      const off=node.loop&& (cue==='explore'||cue==='danger'||cue==='boss')
        ? ((start-epoch)%buffer.duration+buffer.duration)%buffer.duration:0;
      node.start(start,off);
      return {id:cue,v,node};
    });
    mix();
  }catch(e){if(seq===serial)audio.loadErrors.add(id);}
}
function select(id){
  const ix=TRACKS.findIndex(t=>t.id===id);
  if(ix===-1)return;
  if(index===ix&&active.some(v=>v.id===id))return;
  index=ix;lastChange=ctx?.currentTime??0;show();void play(id);
}
export const bgm={
  tracks:TRACKS,songs:TRACKS,
  get idx(){return index;},get playing(){return !!ctx&&!muted;},get ready(){return !!ctx;},
  get label(){return TRACKS[index].name;},get current(){return TRACKS[index];},
  start(sys){
    if(ctx||!sys?.ready)return;
    audio=sys;ctx=sys.ctx;
    filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.12;
    gain=ctx.createGain();gain.gain.value=0;
    filter.connect(gain);gain.connect(sys.master);
    epoch=ctx.currentTime+.065;
    void play(zone);show();
    for(const id of ['explore','danger','boss','victory','loss'])sys.loadSample(id).catch(()=>{});
  },
  scene(id){
    zone=id;manual=false;select(id);
    if(id==='explore'&&active.length===1)void play(id);
  },
  adapt(boss,mood){
    if(manual||!ctx||(zone!=='explore'&&zone!=='boss'))return;
    if(boss&&zone!=='boss'){zone='boss';select('boss');}
    if(!boss&&zone==='boss'&&ctx.currentTime-lastChange>2.5){zone='explore';select('explore');}
    intensity=mood;
  },
  seek(i){manual=true;select(TRACKS[(i+TRACKS.length)%TRACKS.length].id);},
  next(){this.seek(index+1);},prev(){this.seek(index-1);},
  toggle(){muted=!muted;mix();show();return !muted;},
  stop(){this.scene('menu');},
  setVolume(v){volume=Math.max(0,Math.min(1,v));mix();},
  setPaused(v){paused=v;mix();},
  setUnderwater(v){if(under!==v){under=v;mix();}},
  setIntensity(v){if(Math.abs(v-intensity)>.008){intensity=v;mix();}else if(ctx && active.length===2 && (++mixTicks)%12===0)mix();},
  _probe(){return {id:TRACKS[index].id,active:active.map(a=>a.id),muted,paused,state:ctx?.state,loaded:audio?.buffers.size??0,errors:audio?[...audio.loadErrors]:[]};},
};
let mixTicks=0;
export { TRACKS };
