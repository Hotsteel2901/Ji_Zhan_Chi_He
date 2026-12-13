// Browser acceptance: follows authored coordinates with ordinary movement and E. No shard/boss state is forced in the traversal.
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');
const {spawn}=require('node:child_process'), {resolve}=require('node:path'), fs=require('node:fs'),a=require('node:assert/strict');
const src=resolve(process.argv[2]||'.'),out=resolve(process.argv[3]||'qa-v6');
const port=process.env.PORT||8193,base='http://127.0.0.1:'+port;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const logs=[];
const errors=[];
function bindHarness(){
  const d=window.__pc;
  const w=d.world(),p=d.player;
  const xy=(q)=>Math.hypot(q.x-p.pos.x,q.z-p.pos.z);
  let distance=0;
  function face(x,z,ty){
    const dx=x-p.pos.x,dz=z-p.pos.z;
    d.setLook(Math.atan2(-dx,-dz),Math.atan2((ty??p.pos.y+1.62)-(p.pos.y+1.62),Math.max(.01,Math.hypot(dx,dz))));
  }
  function tick(dt){
    const q=p.pos.clone();d.fastStep(dt);distance+=Math.hypot(p.pos.x-q.x,p.pos.z-q.z);
  }
  function follow(q,tolerance=.59,limit=9){
    let s=0,jam=0;
    while(s<limit && (xy(q)>tolerance||q.deep&&Math.abs(q.y-p.pos.y)>.75)){
      face(q.x,q.z);
      const wet=w.waterAt(p.pos.x,p.pos.z);
      const rise=!!wet&&p.pos.y<q.y-.50;
      const dive=!!wet&&p.pos.y>q.y+.70&&xy(q)<3.0&&q.deep;
      const dist=xy(q);
      const before=p.pos.clone();
      d.setInput({sprint:dist>2.5,fwd:dist>tolerance?Math.min(1,dist*.73):0,strafe:0,up:rise,down:dive});
      tick(.11);s+=.11;
      jam=before.distanceTo(p.pos)<.018?jam+.11:0;
      if(jam>1.4)break;
      if(d.getState()!=='playing')break;
    }
    d.clearInput();
    return xy(q)<tolerance+.21&&(!q.deep||Math.abs(q.y-p.pos.y)<.95);
  }
  function goto(q,tolerance=.78){
    const base=w.at(q.x,q.z),q2={...base,...q};
    for(let i=0;i<3;i++){
      const way=w.nav.path(p.pos,q2,.34);
      if(i===0)console.log('PATH '+[q2.x,q2.z,way.length,Math.round(distance)].join(' '));
      if(!way.length)break;
      for(let k=0;k<way.length;k++){
        const item={...way[k],deep:Math.abs(way[k].y-p.pos.y)>1.25&&!!w.waterAt(way[k].x,way[k].z)&&k===way.length-1};
        if(!follow(item,k===way.length-1?tolerance:.51,k===way.length-1?12:21))break;
      }
      if(xy(q2)<tolerance+.28)break;
    }
    const direct=follow(q2,tolerance,14);
    if(!direct && d.getState()!=='win' && xy(q2)>tolerance+.3)throw Error('No physical route: '+JSON.stringify({q2,x:p.pos.x,y:p.pos.y,z:p.pos.z,state:d.getState(),distance}));
    return {x:p.pos.x,y:p.pos.y,z:p.pos.z,distance,clock:d.game.time,state:d.getState()};
  }
  window.qa={go:goto,tick,xy,face,follow,distance:()=>distance};
}
async function scene(p,q,name,shot=true){
  shot=shot&&process.env.SKIP_SHOTS!=='1';
  await p.evaluate(({q,shot})=>{
    const d=__pc,p=d.player;
    if(q)qa.face(q.x,q.z,q.y ?? p.pos.y+1.76);
    d.step(.04);
    if(shot)d.rawDraw();
  },{q,shot});
  if(shot && process.env.SKIP_SHOTS!=='1')await p.screenshot({path:out+'/'+name+'.png',timeout:90000,animations:'disabled'});
}
async function full(b){
 const p=await b.newPage({viewport:{width:800,height:450}});
 p.on('pageerror',e=>{errors.push(e.stack);console.error('PAGE ERROR',e.stack);});
 p.on('console',m=>{if(m.text().startsWith('PATH '))console.log(m.text());else if(m.type()==='error' && !m.text().includes('PointerLock'))console.error('CONSOLE',m.text());});
 await p.goto(base+'/?debug=1&manual=1&quality=low&seed=core-route-26',{waitUntil:'commit'});
 await p.waitForFunction(()=>window.__pc?.getState()==='title',null,{timeout:150000});console.log('TITLE DESKTOP');
 await p.locator('#btnStart').click({timeout:35000});
 await p.waitForFunction(()=>__pc.getState()==='playing',null,{timeout:35000});
 await p.waitForFunction(()=>__pc.stats().music.active.includes('explore'),null,{timeout:35000});
 await p.evaluate(bindHarness);await p.evaluate(()=>__pc.quiet(true));
 const initial=await p.evaluate(()=>{__pc.step(.08);return {seed:__pc.world().seed,compass:__pc.game.compassTargets.length,stats:__pc.stats(),raw:__pc.rawDraw()};});
 a.equal(initial.compass,0);
 logs.push({test:'fresh desktop game, default marker disabled and offline audio',initial});
 await p.keyboard.press('g');for(let i=0;i<2;i++)await p.keyboard.press('g');
 a.equal(await p.evaluate(()=>__pc.game.intel?.rank),3);
 await scene(p,{x:0,z:-18},'01-atrium');
 async function interact(id,mobile=false){
  const info=await p.evaluate(id=>{
    const d=__pc,t=d.world().terminals.find(v=>v.id===id);
    const y=d.world().at(t.x+1.6,t.z).y;
    return qa.go({x:t.x+1.6,z:t.z,y},.72);
  },id);
  await p.keyboard.down('e');
  const ok=await p.evaluate(id=>{for(let i=0;i<21;i++)qa.tick(.085);return __pc.campaign().flags.has(id);},id);
  await p.keyboard.up('e');
  a.equal(ok,true,'authored device '+id);
  logs.push({test:'physical interaction',id, ...info});
  console.log('TERMINAL',id,info.distance.toFixed(1));
 }
 async function take(id){
  const info=await p.evaluate(id=>{
    const d=__pc,s=d.game.shards.find(v=>v.entry.site.id===id),q=s.group.position;
    const dest=qa.go({x:q.x,z:q.z,y:q.y-.24,deep:!!d.world().waterAt(q.x,q.z)},.61);
    for(let i=0;i<12&&!s.collected;i++)qa.tick(.066);
    return {...dest,taken:s.collected,actualHp:d.player.hp,found:d.campaign().found.size};
  },id);
  console.log('TRACE',id,JSON.stringify(info));a.ok(info.taken,'trace '+id);
  logs.push({test:'walk/swim and actual pickup',id,...info});
 }
 await interact('survey');await take('court');await take('prism');
 await interact('echo-link');await take('bell');await take('garden');
 await scene(p,{x:-70,z:-20},'02-listening-garden');
 await take('undertow');
 await interact('siphon');await take('window');await take('shore');await take('gallery');
 await scene(p,{x:57,z:-27},'03-upper-gallery');
 await take('vault');await interact('press-west');await take('return');
 await interact('press-east');await take('balance');await take('shell');
 await scene(p,{x:0,z:-108,y:8},'04-core-preshift');
 await interact('core');
 a.ok(await p.evaluate(()=>__pc.boss()?.phaseState?.phase===0));
 console.log('BOSS START, full walk successful');
 await scene(p,{x:0,z:-105,y:5},'05-warden-approach');
 const fight= await p.evaluate(()=>{
   const d=__pc,w=d.world(),p=d.player,b=d.boss(),st=b.phaseState,records=[],health=[],dur=d.game.time,spotted={};
   let fired=0,rounds=0,last=-1,goals=0,loss=0;
   d.weapons.currentId='smg';
   for(let n=0;n<1900 && !st.done && d.getState()==='playing';n++){
     const close=qa.xy(b.pos),phase=st.phase;
     if(last!==phase){last=phase;records.push({phase,at:st.totalTime,hp:p.hp});}
     const dest=phase===2?w.pylons[st.charge>0?st.target:(st.cycles+1)%3]:
       phase===1&&st.calibrated<2?w.pylons.find(t=>!st.pylons.has(t.i)):null;
     if(dest && qa.xy(dest)>(phase===2?2.6:1.85)){
       qa.face(dest.x,dest.z);
       d.setInput({fwd:1,sprint:true,strafe:0,up:false,down:false,aim:false,fire:false});
     }else if(phase===0 && close<8.65 && st.charge>0){
       qa.face(b.pos.x,b.pos.z);
       d.setInput({fwd:-1,sprint:true,strafe:0,up:false,down:false,aim:false,fire:false});
     }else{
       qa.face(b.pos.x,b.pos.z,b.pos.y+1.28*b.def.scale);
       const shouldFire=(st.window>0.02||st.remaining>st.total*.11)&&(phase!==1||st.calibrated>=2);
       d.setInput({fwd:close>18?.63:0,sprint:false,strafe:0,up:false,down:false,aim:false,fire:shouldFire});
       if(shouldFire&&d.weapons.slot.ammo===0)d.reload();
     }
     qa.tick(.083);
     // No support station, no forced damage. Use the platform-independent E intent for this loop.
     if(phase===1&&dest&&qa.xy(dest)<2.5){
       d.touch.interact=true;
     }else d.touch.interact=false;
     if(n%60===0)health.push({phase,now:st.totalTime,health:p.hp,boss:st.hp,clips:d.weapons.slot.ammo,packs:d.weapons.slot.reserve,stable:st.stable,calibrated:st.calibrated,xy:[p.pos.x,p.pos.z]});
   }
   d.clearInput();d.touch.interact=false;
   return {done:st.done,records,health,state:d.getState(),seconds:st.totalTime,events:st.events,gameSeconds:d.game.time-dur,rounds:d.weapons.slot.shotsFired,distance:qa.distance(),raw:st.remaining};
 });
 logs.push({test:'default SMG / uncapped normal player health / no optional support stations / real weapon shots and movement',fight});
 console.log('BOSS RESULT',JSON.stringify(fight));
 a.ok(fight.done,'default SMG combat ends');
 a.equal(fight.records.length,3);
 await p.evaluate(()=>{
   const d=__pc,end=d.getExit();
   qa.go({x:end.x,y:end.y,z:end.z},1.69);
 });
 a.equal(await p.evaluate(()=>__pc.getState()),'win');
 logs.push({test:'walk into heart after phase three',result:await p.evaluate(()=>({state:__pc.getState(),distance:qa.distance(),time:__pc.game.time}))});
 await scene(p,null,'06-core-complete');
 await p.close();
}
async function touch(b){
 const c=await b.newContext({isMobile:true,hasTouch:true,deviceScaleFactor:1,viewport:{width:390,height:844}});
 const p=await c.newPage(),cdp=await c.newCDPSession(p);p.on('pageerror',e=>errors.push(e.stack));
 await p.goto(base+'/?debug=1&manual=1&quality=low&seed=mobile-core-26',{waitUntil:'commit'});
 await p.waitForFunction(()=>window.__pc?.getState()==='title',null,{timeout:150000});
 await p.locator('#btnStart').tap({timeout:40000});
 await p.locator('#touchClue').tap();
 const initial=await p.evaluate(()=>{
   const get=id=>{const a=document.getElementById(id).getBoundingClientRect();return {x:a.left+a.width/2,y:a.top+a.height/2};};
   __pc.step(.04);__pc.rawDraw();
   return {hint:__pc.game.intel.rank,s:get('touchStick'),f:get('touchFire')};
 });
 a.equal(initial.hint,1);
 const x={id:1,x:initial.s.x,y:initial.s.y-31},y={id:2,x:290,y:315},z={id:3,...initial.f};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[x,y,z]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[x,{...y,x:328},z]});
 const moved=await p.evaluate(()=>{__pc.step(.11);return {fire:__pc.touch.fire,fwd:__pc.touch.fwd,yaw:__pc.look.yaw,ammo:__pc.weapons.slot.ammo};});
 a.ok(moved.fire&&moved.fwd>.2&&Math.abs(moved.yaw)>.04&&moved.ammo<30);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 a.equal(await p.evaluate(()=>__pc.touch.fire),false);
 await p.setViewportSize({width:844,height:390});
 await p.waitForTimeout(300);
 await p.evaluate(()=>{__pc.step(.083);__pc.rawDraw();});
 if(process.env.SKIP_SHOTS!=='1')await p.screenshot({path:out+'/07-mobile-landscape.png',timeout:90000});
 await p.locator('#touchPause').tap();
 a.equal(await p.evaluate(()=>__pc.getState()),'paused');
 await p.locator('#btnResume').tap();
 await p.goBack({waitUntil:'commit'});
 await p.waitForFunction(()=>__pc.getState()==='paused');
 logs.push({test:'mobile three pointers, hint, cancel, landscape & back',initial,moved});
 await c.close();
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1'],{cwd:src,stdio:'ignore'});
 let b;
 try{
  await wait(385);b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
  for(const name of (process.env.SUITE||'full,touch').split(',')){console.log('BEGIN',name);await ({full,touch}[name])(b);console.log('PASS',name);}
  a.deepEqual(errors,[]);
 }finally{
  fs.writeFileSync(out+'/browser-evidence.json',JSON.stringify({logs,errors},null,2)+'\n');
  if(b)await b.close();server.kill();
 }
})().catch(e=>{console.error(e);process.exit(1);});
