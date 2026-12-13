const {chromium}=require(process.env.PLAYWRIGHT || 'playwright');
const {spawn}=require('node:child_process'),fs=require('fs'),path=require('node:path'),assert=require('node:assert/strict');
const folder=path.resolve(process.argv[2]||'release'),out=path.resolve(process.argv[3]||'qa');
const port=process.env.PORT||8180,root='http://127.0.0.1:'+port;
const mem=process.env.SKIP_BROWSER_SHOTS==='1';
const launch={executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']};
const events=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const screenshot=async(p,name)=>{if(!mem)await p.screenshot({path:out+'/'+name+'.png',timeout:60000,animations:'disabled'});};
async function desktop(b){
  const p=await b.newPage({viewport:{width:960,height:540}});
  const errors=[];p.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack)});p.on('console',m=>{if(m.type()==='error' && !m.text().includes('PointerLock'))errors.push(m.text());});
  await p.goto(root+'/?quality=low&debug=1&manual=1&seed=jz-qa',{waitUntil:'commit'});
  await p.waitForFunction(()=>window.__pc?.getState()==='title',null,{timeout:120000});
  console.log('TITLE desktop');const t0=Date.now();await p.waitForTimeout(400);await screenshot(p,'01-menu');
  await p.locator('#btnStart').click({timeout:30000});
  await p.waitForFunction(()=>__pc.getState()==='playing',null,{timeout:25000});
  await p.waitForFunction(()=>__pc.stats().music.active.includes('explore'),null,{timeout:30000});
  const start=await p.evaluate(()=>{__pc.step(1/60);return {world:__pc.world().stats,music:__pc.stats().music,draw:__pc.rawDraw()};});
  assert.deepEqual(start.music.active,['explore','danger']);
  events.push({test:'desktop start from UI / audio unlock + synchronized exploration layers',start,elapsedMs:Date.now()-t0});
  await screenshot(p,'02-atrium');
  const map=await p.evaluate(()=>{
    const w=__pc.world(),home={x:0,y:0,z:2};
    const points=[...__pc.game.shards.map(s=>s.entry.spot),...w.cratePlan().map(c=>c.spot),
      ...w.relays.map(r=>({x:r.x+1.4,y:r.y,z:r.z})),w.exitPlan().spot,w.bossSpot];
    const checked=points.map(goal=>{
      const route=w.nav.path(home,goal,.44);
      let from=home;const valid=route.every(q=>{const ok=w.nav.trace(from,q,.42);from=q;return ok;});
      return {goal,routeSegments:route.length,valid,expanded:w.nav.lastExpanded};
    });
    const boss=w.nav.path(w.bossSpot,{x:0,y:0,z:-23},.95);
    return {checked,bossSegments:boss.length};
  });
  assert.ok(map.checked.every(q=>q.valid&&q.routeSegments>0),JSON.stringify(map));
  assert.ok(map.bossSegments>0);
  events.push({test:'18 authored objectives navigate with live geometry and Warden route',...map});
  const wall=await p.evaluate(()=>{
    const d=__pc;d.teleport(-9,0,11.6);d.setLook(Math.PI,0);d.step(.02);
    d.setInput({fwd:1,strafe:1,sprint:true});
    const rows=[];
    for(let i=0;i<32;i++){d.step(.10);rows.push({x:d.player.pos.x,z:d.player.pos.z,spd:Math.hypot(d.player.vel.x,d.player.vel.z),solid:d.world().blocked(d.player.pos.x,d.player.pos.y,d.player.pos.z,.28,1.75)});}
    d.clearInput();
    return rows;
  });
  assert.ok(wall.every(q=>!q.solid&&Number.isFinite(q.spd)));
  assert.ok(Math.max(...wall.map(x=>x.spd))<12);
  events.push({test:'real arena angled boundary / low-framerate repeated sprint',wall});
  const water=await p.evaluate(()=>{
    const d=__pc;d.teleport(27,-3.45,-8);d.setLook(0,-.26);
    for(let i=0;i<16;i++)d.step(.10);
    const initial={sub:d.player.submerged,air:d.game.air,current:d.player.pos.x};
    d.rawDraw();return initial;
  });
  assert.equal(water.sub,true);assert.ok(water.air<.97);
  await screenshot(p,'03-undertow-underwater');
  const recover=await p.evaluate(()=>{
    const d=__pc;
    d.setInput({up:true});for(let i=0;i<30;i++)d.step(.1);d.clearInput();
    return {sub:d.player.submerged,air:d.game.air,y:d.player.pos.y};
  });
  assert.equal(recover.sub,false);assert.ok(recover.air>water.air);
  events.push({test:'water depth / oxygen / current + swimmer surfaces',water,recover});
  const r=await p.evaluate(()=>{const v=__pc.world().relays[0];__pc.teleport(v.x+.95,v.y,v.z);__pc.step(.02);return {x:v.x,z:v.z};});
  await p.keyboard.down('e');
  const relay=await p.evaluate(()=>{const d=__pc;for(let i=0;i<20;i++)d.step(.09);const w=d.world();return {on:w.relays[0].on,calm:w.waterVolumes[0].calm,echo:d.player.echo};});
  await p.keyboard.up('e');assert.equal(relay.on,true);assert.equal(relay.calm,true);
  events.push({test:'keyboard hold calibrates west pump using a normal E key event',r,relay});
  const ai=await p.evaluate(()=>{
    const d=__pc,E=d.enemies,w=d.world();E.clear();
    const e=d.spawnEnemy('drowned',-7,0,-11);d.teleport(-7,0,-.3);d.step(.06);
    const initially=E.visible(e.pos,d.player.pos);E.hear(d.player.pos,25);
    let sawRoute=false,seen=false,start=e.pos.clone();
    for(let i=0;i<90;i++){d.step(.085);sawRoute||=e.route.length>0;seen||=e.visible;if(e.dying)break;}
    return {initially,sawRoute,seen,distance:e.pos.distanceTo(start),finite:Number.isFinite(e.pos.x),state:e.state};
  });
  assert.equal(ai.initially,false);
  assert.equal(ai.sawRoute,true);
  assert.ok(ai.distance>2 && ai.finite);
  events.push({test:'los/hearing/obstacle replan in curved inner arc',...ai});
  const boss=await p.evaluate(()=>{
    const d=__pc;d.enemies.clear();d.tune(1);d.forceShards();
    const e=d.boss();d.teleport(e.pos.x,e.pos.y,e.pos.z+8);d.setLook(0,0);d.step(.1);d.rawDraw();
    return {hp:e.hp,basis:e.def.hp,gated:d.game.exitUnlocked,blocked:d.world().blocked(e.pos.x,e.pos.y,e.pos.z,e.radius,2.4),tag:e.id};
  });
  assert.equal(boss.gated,false);assert.equal(boss.hp,boss.basis*.72);assert.equal(boss.blocked,false);
  await screenshot(p,'04-warden-vault');
  const win=await p.evaluate(()=>{
    const d=__pc;const e=d.boss(),p=d.getExit();d.enemies.damage(e,e.hp+20,'body',e.pos,d.camera.position.clone().sub(e.pos).normalize());
    d.teleport(p.x,p.y+.04,p.z);d.step(.08);return {state:d.getState(),unlocked:d.game.exitUnlocked};
  });
  assert.equal(win.state,'win');
  await p.waitForFunction(()=>__pc.stats().music.active.includes('victory'),null,{timeout:25000});
  await screenshot(p,'05-victory');
  events.push({test:'Warden two-relay scaling / defeating Warden unlocks exit / victory music',boss,win});
  assert.deepEqual(errors,[]);
  await p.close();
}
async function mobile(b){
  const c=await b.newContext({isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width:390,height:844}});
  const p=await c.newPage(),cdp=await c.newCDPSession(p),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
  await p.goto(root+'/?quality=low&debug=1&manual=1&seed=jz-qa',{waitUntil:'commit'});
  await p.waitForFunction(()=>window.__pc?.getState()==='title',null,{timeout:120000});
  console.log('TITLE mobile');await p.locator('#btnStart').tap({timeout:25000});
  await p.waitForFunction(()=>__pc.stats().music.active.includes('explore'),null,{timeout:35000});
  const pos=await p.evaluate(()=>{
    const get=(id)=>{const a=document.getElementById(id).getBoundingClientRect();return {x:a.left+a.width/2,y:a.top+a.height/2,w:a.width,h:a.height};};
    __pc.step(.02);__pc.rawDraw();
    return {stick:get('touchStick'),fire:get('touchFire'),look:{x:280,y:325},body:document.body.classList.contains('touch'),viewport:[innerWidth,innerHeight]};
  });
  assert.ok(pos.body && pos.viewport[0]===390);
  await screenshot(p,'06-mobile-portrait');
  const a={id:1,x:pos.stick.x,y:pos.stick.y-32},l={id:3,x:pos.look.x,y:pos.look.y},f={id:2,x:pos.fire.x,y:pos.fire.y};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,l,f]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...a,y:a.y-3},{...l,x:l.x+41},f]});
  const held=await p.evaluate(()=>{__pc.step(.10);return {fwd:__pc.touch.fwd,fire:__pc.touch.fire,yaw:__pc.look.yaw,ammo:__pc.weapons.slot.ammo,speed:__pc.player.speedNow};});
  assert.ok(held.fwd>.35 && held.fire && Math.abs(held.yaw)>.06 && held.ammo<30);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  const reset=await p.evaluate(()=>({fwd:__pc.touch.fwd,fire:__pc.touch.fire,look:__pc.touch.lookId}));
  assert.deepEqual(reset,{fwd:0,fire:false,look:null});
  await p.setViewportSize({width:844,height:390});
  await p.waitForTimeout(260);await p.evaluate(()=>{__pc.step(.02);__pc.rawDraw();});
  await screenshot(p,'07-mobile-landscape');
  await p.locator('#touchPause').tap();
  assert.equal(await p.evaluate(()=>__pc.getState()),'paused');
  const pause=await p.evaluate(()=>({paused:__pc.stats().music.paused,audio:__pc.audio.paused,uiHidden:document.getElementById('touchUI').classList.contains('hidden')}));
  assert.deepEqual(pause,{paused:true,audio:true,uiHidden:true});
  await p.locator('#btnResume').tap();await p.waitForFunction(()=>__pc.getState()==='playing');
  await p.goBack({waitUntil:'commit'});
  await p.waitForFunction(()=>__pc.getState()==='paused');
  events.push({test:'mobile 3 pointers + cancellation, rotate, pause and OS/browser back',pos,held,reset,pause});
  assert.deepEqual(errors,[]);
  await c.close();
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const s=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1'],{cwd:folder,stdio:'ignore'});
  let browser;
  try{
    await sleep(450);browser=await chromium.launch(launch);
    for(const suite of (process.env.SUITE||'desktop,mobile').split(',')){console.log('BEGIN '+suite); await ({desktop,mobile}[suite])(browser);console.log('PASS '+suite);}
  }finally{
    fs.writeFileSync(out+'/browser-qa.json',JSON.stringify(events,null,2)+'\n');
    if(browser) await browser.close();
    s.kill();
  }
})().catch(e=>{console.error(e);process.exit(1);});
