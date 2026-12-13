// ============================================================
//  敌人：程序化骨骼模型 / AI / 游泳 / 命中区域 / 远程喷吐
// ============================================================
import * as THREE from 'three';
import { buildEnemyModel } from './enemy-model.mjs';
import { insideBoundary,heightAt } from './world/layout.mjs';
import { ENEMY_TYPES, Y1 } from './config.mjs';
import { clamp, damp, lerp } from './util.mjs';
import { ARENA } from './world/campaign.mjs';
import { newWarden,resolveWardenDamage } from './warden.mjs';
import { raySphere,clipVelocity } from './collision.mjs';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _dir = new THREE.Vector3();

const _eye=new THREE.Vector3(),_center=new THREE.Vector3(),_aim=new THREE.Vector3(),_hitO=new THREE.Vector3(),_hitD=new THREE.Vector3();
const _inv=new THREE.Matrix4(), _mat=new THREE.Matrix4(),_scale=new THREE.Matrix4(),_translation=new THREE.Matrix4();
export class EnemyManager {
  constructor(scene, world, fx, audio, water) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.audio = audio;
    this.water = water;
    this.enemies = [];
    this.projectiles = [];
    this.time = 0;
    this.onDeath = null;         // (enemy) => void
    this.onAttackPlayer = null;  // (enemy) => void
    this.onBossSlam = null;      // (enemy, radius) => void
    this.onBossSlamWind = null;  // (enemy, radius) => void
    this.onBossSummon = null;    // (enemy) => void
    this.onBossEnrage = null;    // (enemy) => void
    this.maxEnemies = 14;this.serial=0;this.navBudget=2;this.noise=null;
  }

  clear() {
    for (const e of this.enemies) this.removeEnemy(e);
    this.enemies.length = 0;
    for (const p of this.projectiles){this.scene.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();}
    this.noise=null;this.serial=0;
    this.projectiles.length = 0;
  }

  spawn(typeId, x, y, z, o = {}) {
    const def = ENEMY_TYPES[typeId];
    const isBrute = def.id === 'brute';
    const m = buildEnemyModel(def, isBrute);
    const group = m.root;
    group.position.set(x, y, z);
    this.scene.add(group);
    const e = {
      def, id: typeId, group, m,
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(),
      hp: def.hp * (o.hpScale || 1), maxHp: def.hp * (o.hpScale || 1),
      state: 'wander', stateT: 0, attackCd: 0.6 + Math.random() * 0.8, windup: -1,
      phase: Math.random() * 7, wander: new THREE.Vector3(), wanderCd: 0,
      hitFlash: 0, dying: false, deathT: 0, lean: 0, emerged: o.emerge ? 1.3 : 0,
      emergeT: o.emerge ? 1.3 : 0, inWater: false, submerged: false, bobY: 0,
      lastSeen: 0, spitCd: 1.5 + Math.random() * 2.5, radius: def.radius, speedNow: 0,
      avoid: new THREE.Vector3(), avoidT: 0, attackAnim: 0, spottedT: 0,
      senseT:(this.serial++%8)*.014, visible:false,lastKnown:null,memory:0, route:[], replan:0, stuck:0, spitWind:0,
      stuckT: 0, teleportCd: 4,
      boss: !!def.boss, slamCd: 4.2, summonCd: 9, volleyCd: 5.5, slamWind: 0, enraged: false,
    };
    if(def.boss)e.phaseState=newWarden(e.maxHp);
    this.enemies.push(e);
    if (o.emerge) {
      e.pos.y = (this.water.surfaceAt(x, z) ?? y) - 1.4;
      group.position.copy(e.pos);
      this.water.splash(x, z, e.pos.y, 1.6);
      this.audio.splash(1.4);
      this.audio.growl(typeId);
    }
    return e;
  }

  /** 射线检测命中区域 */
  raycast(origin, dir, maxDist) {
    let best = null;
    for (const e of this.enemies) {
      if (e.dying || e.emerged > 0.6) continue;
      const s=e.def.scale;
      e.group.updateMatrixWorld(true);
      for(const part of e.m.hits){
        _translation.makeTranslation(part.offset[0]*s,part.offset[1]*s,part.offset[2]*s);
        _scale.makeScale(part.scale[0]*s,part.scale[1]*s,part.scale[2]*s);
        _mat.multiplyMatrices(part.anchor.matrixWorld,_translation).multiply(_scale);
        _inv.copy(_mat).invert();
        _hitO.copy(origin).applyMatrix4(_inv);
        _hitD.copy(origin).add(dir).applyMatrix4(_inv).sub(_hitO);
        const len=_hitD.length();if(len<1e-8)continue;
        const t=raySphere(_hitO,_hitD.multiplyScalar(1/len),_center.set(0,0,0),1,maxDist*len)/len;
        if(t>0 && (!best||t<best.dist))best={enemy:e,part:part.part,dist:t,point:origin.clone().addScaledVector(dir,t)};
      }
    }
    return best;
  }

  damage(e, amount, part, point, dir) {
    if (e.dying || e.emerged > 0.6) return;
    let result=null;
    if(e.phaseState){
      result=resolveWardenDamage(e.phaseState,amount,{pulse:part==='pulse'});
      e.hp=e.phaseState.hp;
      if(result.transition!==undefined){
        this.onWardenPhase?.(e,result.transition);e.enraged=result.transition===2;
      }
      amount=result.applied;
    }else e.hp -= amount;
    e.hitFlash = 0.14;
    e.spottedT = 3;
    const stagger = amount * (e.def.stagger ?? 0.5);
    e.vel.x += dir.x * stagger * (e.phaseState?.025:.5);
    e.vel.z += dir.z * stagger * (e.phaseState?.025:.5);
    this.fx.burst(point || e.pos, e.def.eye, 5, 2, 0.35, 0.05, { grav: 8 });
    this.audio.enemyHit();
    if (e.hp <= 0) {
      e.dying = true;
      e.deathT = 0;
      this.audio.enemyDeath();
      this.fx.burst(e.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), e.def.eye, 18, 3.4, 0.8, 0.07, { grav: 4, up: 0.8 });
      this.onDeath && this.onDeath(e);
    }
    return amount;
  }

  removeEnemy(e){
    this.scene.remove(e.group);
    for(const k of ['skinMat','armor','eyeMat','glowMat'])e.m[k].dispose();
    e.m.core.geometry.dispose();
  }
  hear(p,r){
    this.noise={x:p.x,y:p.y,z:p.z,r,expires:this.time+1.2};
  }
  visible(from,to,eye=1.15){
    _eye.set(from.x,from.y+eye,from.z);
    _aim.set(to.x-_eye.x,to.y+.93-_eye.y,to.z-_eye.z);
    const len=_aim.length();
    return len<.1 || !this.world.raycast(_eye,_aim.multiplyScalar(1/len),Math.max(0,len-.27)).hit;
  }
  update(dt, player) {
    this.time += dt;this.navBudget=2;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const s = e.def.scale;

      // ---- 死亡 ----
      if (e.dying) {
        e.deathT += dt;
        e.group.position.y -= dt * 0.55;
        e.group.rotation.z = Math.min(1.4, e.deathT * 2.2);
        const op = Math.max(0, 1 - e.deathT / 1.2);
        e.m.skinMat.opacity = op * 0.96;
        e.m.eyeMat.opacity = op;e.m.armor.opacity=op;
        e.m.glowMat.emissiveIntensity = 1.7 * op;
        if (Math.random() < dt * 14) {
          this.fx.spawnParticle(e.pos.x, e.pos.y + 0.8, e.pos.z,
            (Math.random() - 0.5) * 1.6, Math.random() * 1.4, (Math.random() - 0.5) * 1.6, 0.5, e.def.eye, 0.05, { grav: 2 });
        }
        if (e.deathT > 1.3) {
          this.removeEnemy(e);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // ---- 命中闪光 ----
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        e.m.skinMat.emissive.setHex(0xff5533);
        e.m.skinMat.emissiveIntensity = Math.max(0, e.hitFlash * 12);
        if (e.hitFlash <= 0) {
          e.m.skinMat.emissive.setHex(e._enrageVis ? 0x1a0400 : 0x000000);
          e.m.skinMat.emissiveIntensity = e._enrageVis ? 0.4 : 0;
        }
      }

      // ---- 涌水出现 ----
      if (e.emerged > 0) {
        e.emerged -= dt;
        e.pos.y += dt * 1.5;
        e.group.position.copy(e.pos);
        e.group.rotation.z = Math.sin(this.time * 6) * 0.08;
        if (e.emerged <= 0) {
          const g = this.world.groundAt(e.pos.x, e.pos.z, e.pos.y + 1.5, 2.5);
          if (g.found && Math.abs(g.y - e.pos.y) < 1.8) e.pos.y = g.y;
          e.group.rotation.z = 0;
        }
        continue;
      }

      const distXZ = Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z);
      const dy = player.pos.y - e.pos.y;
      const dist3 = Math.hypot(distXZ, dy);
      // 首领不因距离被回收；远处冻结，等玩家接近再苏醒
      if (dist3 > 64 && !e.def.boss) { this.removeEnemy(e); this.enemies.splice(i, 1); continue; }
      if (e.def.boss && dist3 > 55) { e.group.position.copy(e.pos); continue; }
      e.teleportCd = Math.max(0, e.teleportCd - dt);

      // ---- 水体判定 ----
      const vol = this.water.volumeAt(e.pos.x, e.pos.z);
      const surface = vol ? vol.surface : null;
      const feetBelow = surface !== null && e.pos.y < surface - 0.15;
      const depth = vol ? surface - e.pos.y : 0;
      const deepWater = feetBelow && depth > 1.15;
      e.inWater = feetBelow; e.submerged = deepWater;

      // Observe on a staggered cadence. Hearing creates an investigation waypoint, not omniscience.
      e.senseT-=dt;e.memory=Math.max(0,e.memory-dt);e.replan-=dt;
      if(e.senseT<=0){
        e.senseT=.14+(e.phase%1)*.085;
        const saw=dist3<e.def.aggro && this.visible(e.pos,player.pos,1.23*s);
        if(saw){
          if(!e.visible && e.memory<.3 && distXZ<23)this.audio.growl(e.id);
          e.lastKnown=player.pos.clone();e.memory=3.8;e.spottedT=1.8;
        }
        e.visible=saw;
        const noise=this.noise;
        if(!saw&&noise&&noise.expires>=this.time&&Math.hypot(e.pos.x-noise.x,e.pos.z-noise.z)<noise.r){
          e.lastKnown={x:noise.x,y:noise.y,z:noise.z};e.memory=Math.max(e.memory,2.6);
        }
      }
      e.spottedT=Math.max(0,e.spottedT-dt);
      const aggro=e.visible||e.memory>0;
      const mv=_v1.set(0,0,0);
      let spd=deepWater?e.def.swimSpeed:e.def.speed;
      let goal=aggro?e.lastKnown:null,effective=goal;
      e.state=e.visible?'chase':aggro?'investigate':'patrol';
      if(deepWater){
        e.pos.y=damp(e.pos.y,surface-.42,2.6,dt);
        e.vel.y=0;
      }
      if(goal){
        const direct=e.visible && Math.abs(dy)<1.6 && !e.stuck;
        if(direct)e.route.length=0;
        if(!direct && this.navBudget>0 && e.replan<=0 && this.world.nav){
          this.navBudget--;e.replan=.48+(e.phase%1)*.40;
          e.route=this.world.nav.path(e.pos,goal,e.radius);
        }
        while(e.route.length && Math.hypot(e.route[0].x-e.pos.x,e.route[0].z-e.pos.z)<.65)e.route.shift();
        effective=e.route[0]??goal;
        const keep=e.def.ranged&&e.visible&&Math.abs(dy)<3;
        if(keep&&distXZ<5.5){
          mv.set(e.pos.x-goal.x,0,e.pos.z-goal.z).normalize();
          spd*=.72;e.state='retreat';
        }else if((!keep||distXZ>10)&&(!e.visible||distXZ>1.3*s||Math.abs(dy)>1.4)){
          mv.set(effective.x-e.pos.x,0,effective.z-e.pos.z).normalize();
        }
      }else{
        e.wanderCd-=dt;
        if(e.wanderCd<=0){
          e.wanderCd=1.3+(e.phase%1)*2.1;
          const a=e.phase*1.7; e.wander.set(Math.cos(a),0,Math.sin(a));
        }
        mv.copy(e.wander);spd*=.35;
      }
      const face=e.visible?player.pos:effective;
      if(face||mv.lengthSq()>.001){
        const yaw=Math.atan2(face?face.x-e.pos.x:mv.x,face?face.z-e.pos.z:mv.z);
        const dYaw=Math.atan2(Math.sin(yaw-e.group.rotation.y),Math.cos(yaw-e.group.rotation.y));
        e.group.rotation.y+=clamp(dYaw,-dt*5.2,dt*5.2);
      }
      const canHit=e.visible&&distXZ<2.5*s+.35&&Math.abs(dy)<2.25&&this.visible(e.pos,player.pos,1.08*s);
      if(e.def.ranged&&!deepWater){
        if(e.spitWind>0){
          e.spitWind-=dt;spd*=.22;e.state='telegraph';e.m.core.scale.setScalar(1.32+.24*Math.sin(this.time*23));
          if(e.spitWind<=0){e.m.core.scale.setScalar(1);if(e.visible&&distXZ<20&&this.visible(e.pos,player.pos,1.19*s))this.spit(e,player);}
        }else if(e.visible&&e.spitCd<=0&&distXZ<17&&Math.abs(dy)<3.5){
          e.spitCd=e.def.attackCd+.55;e.spitWind=.44;e.state='telegraph';this.audio.growl(e.id);
        }
      }else if(!e.def.ranged){
        if(e.windup>=0){
          e.windup-=dt;spd*=.15;e.state='telegraph';
          if(e.windup<=0){e.windup=-1;e.attackAnim=.24;if(canHit)this.onAttackPlayer?.(e);}
        }else if(e.attackCd<=0&&canHit){
          e.windup=.34;e.attackCd=e.def.attackCd;this.audio.growl(e.id);
        }
      }
      e.attackCd-=dt;e.spitCd-=dt;
      if(e.attackAnim>0)e.attackAnim-=dt;
      if(e.phaseState){
        const dHome=Math.hypot(e.pos.x-ARENA.center.x,e.pos.z-ARENA.center.z);
        const dPlayer=Math.hypot(player.pos.x-ARENA.center.x,player.pos.z-ARENA.center.z);
        if(dHome>12||dPlayer>19){mv.set(ARENA.center.x-e.pos.x,0,ARENA.center.z-e.pos.z).normalize();spd=dHome>1?2.2:0;}
        else spd*=e.phaseState.charge>0?.17:e.phaseState.phase===0?.68:1;
      }else if(e.def.boss)this.updateBossAbilities(e,dt,player,distXZ,dy);

      // 分离
      for (const o of this.enemies) {
        if (o === e || o.dying) continue;
        const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 1.4 && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          mv.x += dx / d * 0.5; mv.z += dz / d * 0.5;
        }
      }
      if (mv.lengthSq() > 0.001) mv.normalize();

      e.vel.x += (mv.x * spd - e.vel.x) * Math.min(1, dt * 6);
      e.vel.z += (mv.z * spd - e.vel.z) * Math.min(1, dt * 6);
      if (!deepWater) {
        e.vel.y -= 22 * dt;
        e.vel.y = Math.max(-30, e.vel.y);
      }

      const out=e.collision||(e.collision={}),px=e.pos.x,pz=e.pos.z;
      const flow=feetBelow?(vol.calm?.20:1)*.7:0;
      _v2.set((e.vel.x+(vol?.flowX??0)*flow)*dt,e.vel.y*dt,(e.vel.z+(vol?.flowZ??0)*flow)*dt);
      if(!deepWater&&out.grounded)_v2.y=Math.min(_v2.y,heightAt(px+_v2.x,pz+_v2.z)-e.pos.y-.005);
      this.world.moveAndCollide(e.pos, _v2, e.radius, 1.75 * s, 0.7, out);
      clipVelocity(e.vel,out);
      if(out.grounded)e.vel.y=0;
      const moved=Math.hypot(e.pos.x-px,e.pos.z-pz);
      if(aggro&&mv.lengthSq()>.2&&(out.hitX||out.hitZ)&&moved<dt*spd*.26){
        e.stuck=Math.min(2,e.stuck+dt);
        if(e.stuck>.18)e.replan=Math.min(e.replan,.10);
      }else e.stuck=Math.max(0,e.stuck-dt*1.6);
      if(feetBelow){
        e.wake=(e.wake??0)-dt;
        if(e.wake<=0&&moved>.006){this.water.ripple(e.pos.x,e.pos.z,surface,deepWater?.56:.35);e.wake=.31+(e.phase%1)*.26;}
      }
      if(e.pos.y < -9 || !insideBoundary(e.pos.x,e.pos.z)){
        this.removeEnemy(e);this.enemies.splice(i,1);continue;
      }

      // ---- 动画 ----
      const spdNow = Math.hypot(e.vel.x, e.vel.z);
      e.speedNow = spdNow;
      e.phase += dt * (2.0 + spdNow * 1.9);
      const m = e.m;
      e.lean = damp(e.lean, deepWater ? 1.15 : (aggro ? 0.32 : 0.05), 4, dt);
      m.body.rotation.x = e.lean;
      const swim = deepWater ? 1 : 0;
      m.body.position.y = m.hipY + Math.sin(e.phase * 2) * 0.03 + swim * 0.25;
      m.head.rotation.z = Math.sin(e.phase) * 0.06;
      m.head.rotation.x = -e.lean * 0.6 + Math.sin(e.phase * 2 + 0.6) * 0.03;
      const swing = Math.sin(e.phase * 2) * (spdNow > 0.4 ? 0.7 : 0.1);
      if (e.windup >= 0) {
        const wt = 1 - Math.max(0, e.windup) / 0.34;
        m.armR.rotation.x = -2.5 * wt;
        m.armL.rotation.x = -0.5 * wt;
      } else if (e.attackAnim > 0) {
        const k = e.attackAnim / 0.24;
        m.armR.rotation.x = 1.5 * k;
        m.armL.rotation.x = 1.0 * k;
      } else {
        m.armR.rotation.x = -swing - (aggro ? 0.35 : 0.08) - swim * 0.6;
        m.armL.rotation.x = swing - (aggro ? 0.35 : 0.08) - swim * 0.6;
      }
      m.armR.rotation.z = 0.16 * (aggro ? 1.4 : 1);
      m.armL.rotation.z = -0.16 * (aggro ? 1.4 : 1);
      const legSwing = deepWater ? Math.sin(e.phase * 2) * 0.25 : swing;
      m.legL.rotation.x = legSwing;
      m.legR.rotation.x = -legSwing;
      m.legL.rotation.z = 0.04;
      m.legR.rotation.z = -0.04;
      m.knees[0].rotation.x=Math.max(0,-legSwing*.87)+swim*.22;
      m.knees[1].rotation.x=Math.max(0,legSwing*.87)+swim*.22;
      m.elbows[0].rotation.x=-.21+(e.windup>=0?-.44:0);m.elbows[1].rotation.x=-.29+(e.windup>=0?-.44:0);
      if (e.def.boss && e.slamWind > 0) {
        m.armR.rotation.x = -2.7;
        m.armL.rotation.x = -2.5;
      }

      // 首领：冠环旋转、呼吸光、半血变色
      if (e.def.boss) {
        if (m.bossHalo) m.bossHalo.rotation.z += dt * (e.enraged ? 2.3 : 0.7);
        m.glowMat.emissiveIntensity = e.enraged ? 3.4 : 2.0 + Math.sin(this.time * 2.4) * 0.45;
        if (e.enraged && !e._enrageVis) {
          e._enrageVis = true;
          m.glowMat.emissive.setHex(0xff5a20);
          m.eyeMat.emissive.setHex(0xff3a1a);
          m.skinMat.emissive.setHex(0x1a0400);
          m.skinMat.emissiveIntensity = 0.4;
          if (m.aura) m.aura.material.color.setHex(0xff5a30);
        }
      }

      // 侧倾
      e.group.rotation.z = damp(e.group.rotation.z, swim ? 0 : Math.sin(e.phase) * (aggro ? 0.05 : 0.02), 5, dt);

      const bob = (!deepWater && spdNow > 0.4) ? Math.abs(Math.sin(e.phase)) * 0.045 : 0;
      e.group.position.set(e.pos.x, e.pos.y + bob, e.pos.z);
      // 模型朝向与 group.rotation.y 一致（lookAt 由 rotation.y 控制）
    }

    // ---- 喷吐物 ----
    this.updateProjectiles(dt, player);
  }

  updateBossAbilities(e, dt, player, dist, dy) {
    if (dist > 45 || Math.abs(dy) > 9) return;
    const def = e.def;
    e.slamCd -= dt; e.summonCd -= dt; e.volleyCd -= dt;

    // 半血狂暴
    if (!e.enraged && e.hp < e.maxHp * 0.4) {
      e.enraged = true;
      e.slamCd = 1.2;
      this.audio.bossRoar();
      this.onBossEnrage && this.onBossEnrage(e);
    }

    // 地面重击：蓄力 0.7s 后释放环形冲击
    if (e.slamWind > 0) {
      e.slamWind -= dt;
      e.m.armR.rotation.x = -2.8;
      e.m.armL.rotation.x = -2.8;
      if (e.slamWind <= 0) {
        this.audio.bossSlam();
        this.onBossSlam && this.onBossSlam(e, 8.5);
        e.slamCd = e.enraged ? 5.0 : 7.5;
      }
    } else if (e.slamCd <= 0 && dist < 9.5 && Math.abs(dy) < 5 && e.visible) {
      e.slamWind = 0.7;
      this.audio.growl('brute');
      this.onBossSlamWind && this.onBossSlamWind(e, 8.5);
    }

    // 召唤溺影
    if (e.summonCd <= 0 && dist < 35 && this.countAlive() < this.maxEnemies-1) {
      e.summonCd = 15;
      let n = 0;
      for (let i = 0; i < 10 && n < 2; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.5;
        const r = 1.5 + Math.random() * 2.6;
        const x = e.pos.x + Math.cos(a) * r, z = e.pos.z + Math.sin(a) * r;
        const g = this.world.groundAt(x, z, e.pos.y + 3, 4);
        if (!insideBoundary(x,z)||!g.found || Math.abs(g.y - e.pos.y) > 4) continue;
        if (this.world.blocked(x, g.y + 0.1, z, 0.45, 1.7)) continue;
        this.spawn('drowned', x, g.y + 0.05, z);
        n++;
      }
      if (n > 0) this.onBossSummon && this.onBossSummon(e);
    }

    // 扇形喷吐
    if (e.volleyCd <= 0 && dist < 30 && dist > 3.5 && e.visible) {
      e.volleyCd = e.enraged ? 6 : 9;
      this.spitFan(e, player, e.enraged ? 7 : 5);
    }
  }

  spitFan(e, player, count = 5) {
    const def = e.def;
    const origin = new THREE.Vector3(e.pos.x, e.pos.y + 1.6 * def.scale, e.pos.z);
    const target = player.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
    const base = target.sub(origin).normalize();
    const spread = 0.23;
    for (let i = 0; i < count; i++) {
      const a = (i - (count - 1) / 2) * spread;
      const dir = base.clone();
      const cos = Math.cos(a), sin = Math.sin(a);
      const dx = dir.x * cos - dir.z * sin;
      const dz = dir.x * sin + dir.z * cos;
      dir.x = dx; dir.z = dz;
      dir.y += (Math.random() - 0.5) * 0.03;
      dir.normalize();
      this._spawnProjectile(origin, dir, def, 22, def.damage * 0.7, 1.2);
    }
    this.audio.spit();
  }

  _spawnProjectile(origin, dir, def, speed, damage, size = 1) {
    const geo = new THREE.IcosahedronGeometry(0.16 * size, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a2a10, emissive: def.eye, emissiveIntensity: 1.8, roughness: 0.4 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, vel: dir.clone().multiplyScalar(speed), t: 0, damage, def });
    return mesh;
  }

  spit(e, player) {
    const def = e.def;
    const origin = new THREE.Vector3(e.pos.x, e.pos.y + 1.35 * def.scale, e.pos.z);
    const target = player.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
    const dir = target.sub(origin).normalize();
    dir.x += (Math.random() - 0.5) * 0.05;
    dir.y += (Math.random() - 0.5) * 0.05;
    dir.z += (Math.random() - 0.5) * 0.05;
    dir.normalize();
    this._spawnProjectile(origin, dir, def, def.projectileSpeed, def.damage, 1);
    this.audio.spit();
  }

  updateProjectiles(dt, player) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt;
      p.vel.y -= 8 * dt;
      const step = _v2.copy(p.vel).multiplyScalar(dt);
      const from = p.mesh.position.clone();
      const hit = this.world.raycast(from, _v1.copy(p.vel).normalize(), step.length());
      const pt=_eye.set(player.pos.x,player.pos.y+.88,player.pos.z);
      const playerT=raySphere(from,_v1,pt,.82,step.length());
      const hitPlayer=playerT!==null && playerT>=0 && (!hit.hit||playerT<hit.t);

      if (hit.hit || hitPlayer || p.t > 4) {
        if (hitPlayer) this.onProjectileHit && this.onProjectileHit(p);
        else if (hit.hit) {
          this.fx.burst(hit.point, p.def.eye, 8, 2.2, 0.4, 0.05, { grav: 8 });
        }
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }
      p.mesh.position.add(step);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 4;
    }
  }

  countAlive() { return this.enemies.filter(e => !e.dying).length; }
}

void lerp; void Y1;