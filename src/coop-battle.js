import {canBackThrow} from './back-throw.js';
import {turnMirror} from './mirror-circuit.js';
import {damageCoolingValve} from './cooling.js';
import {ELEMENTAL_ULTIMATES} from './elemental-ultimates.js';
import {steerEnemy} from './enemy-steering.js';

// Target is independent of the victim list. A windup, combo and its recovery
// keep the original player even when the other one runs through the attack.
export function chooseTarget(e,players,now){
 const dist=p=>Math.hypot(p.x-e.x,p.z-e.z);
 const a=e.aggro??={id:dist(players[0])===dist(players[1])?e.id%2:Number(dist(players[1])<dist(players[0])),since:now};
 if(!['idle','chase','circle'].includes(e.state)||e.plannedMove?.combo||e.comboQueue?.length||e.linkRecovery||e.counterPending!=null){
  if(players[a.id].hp>0)a.last=players[a.id];
  return a.last??players[a.id];
 }
 const current=players[a.id],other=players[1-a.id];
 const closer=dist(other)+1.35<dist(current);
 if(!closer)a.near=null;
 else a.near??=now;
 const sustained=now-a.since>=2.5&&closer&&now-a.near>=.4;
 const pressure=now-a.since>=5&&now-(a.hitAt??-Infinity)<2&&a.lastAttacker!==a.id&&dist(other)<6;
 if(other.hp>0&&(current.hp<=0||sustained||pressure)){
  a.id=1-a.id;a.since=now;a.near=null;a.turning=true;
 }
 a.last=players[a.id];return a.last;
}
const worldEvents=new Set(['surgeFx','monsterSwing','monsterMove','bossSwing','bossLightning','bossTransitionStarted','groundDischarge','mantisShock','mantisCrash','inductionPulse','terrainFissure','stoneUpheaval','fissureSpray','enemyDefeated','enemyAuraStarted','enemyProjectileReleased','eliteBreakout','coolingActivated','enemyAuraEnded']);
const fields=('x z heading height health maxHealth attackPower state elapsed moving phase transitionDuration transitionHit transitionTo transitionStrikeAt lightningAt evadeDuration windup telegraph swingDuration hitAt hitResolved recovery linkRecovery flash dazeUntil stun actionSuperArmor move throwVisual riseUntil riseDuration downUntil backThrowImmuneUntil groundLightning groundPulses plateReady activeAura recoveryTarget recoveryStrikeResolved healthThresholdMoveCount extractStart extracting swordAnchor parryFeedbackStart parryFeedbackDuration parryGlowUntil field circuit').split(' ');
// Each packet is self-contained. Positional fields avoid repeating long names and
// still clear stale values after a lost packet or a change of attack.
const wireFields=fields.filter(k=>k!=='move'&&k!=='circuit');
// Standard moves already exist on both devices. Only send the table index
// and instance overrides, retaining a full fallback for procedurally built moves.
function packMove(e){
 const move=e.move;
 if(!move)return null;
 const base=e.stats.moves?.[e.moveIndex];
 if(move===base)return e.moveIndex;
 if(base&&Object.getPrototypeOf(move)===base)return [e.moveIndex,{...move}];
 return wireMove(move);
}
function unpackMove(e,m){
 if(typeof m==='number')return e.stats.moves[m];
 if(Array.isArray(m))return Object.assign(Object.create(e.stats.moves[m[0]]),m[1]);
 if(m&&m.windup==null)m.windup=m.prepare+m.swing;
 return m;
}
function packEnemy(e){
 const values=wireFields.map(k=>e[k]??null);
 while(values.length&&values.at(-1)===null)values.pop();
 return {v:values,move:packMove(e),circuit:e.circuit??null,effects:[...e.effects.entries],aim:e.aggro?.id};
}
const pick=(e,keys)=>Object.fromEntries(keys.map(k=>[k,e[k]??null]));
// Ground attacks inherit their base move via Object.create, which JSON omits.
function wireMove(move){
 if(!move)return null;
 const flat={};
 for(const key in move)flat[key]=move[key];
 return {...flat,windup:move.windup,recovery:move.recovery,lockLead:move.lockLead,dealsDamage:move.dealsDamage};
}
export function scaleCoopEnemies(enemies,otherMax){
 for(const [i,e] of enemies.entries()){
  // Each player's encounter modifier applies to their half of the shared pool.
  e.health=e.maxHealth=Math.round((e.maxHealth+(otherMax?.[i]??e.maxHealth))*125)/100;
  if(e.surge)e.surge.max=e.maxHealth;
 }
}
const point=p=>pick(p,['x','z','height','heading','width','length','attackPower','damageMultiplier']);
export function createCoopBattle(b,host,send,readPose){
 let pendingThrow;
 let peer,sim=0,received=-1,next=0,finished=false;
 const aiPose=()=>({...readPose(),hp:b.player.health});
 const live=()=>[aiPose(),peer??{...aiPose(),hp:0}];
 function snapshot(){
  return {kind:'world',seq:++sim,time:b.enemyTime,foes:b.enemies.map(packEnemy),surge:b.surge?.pack(b),
   shots:b.enemyProjectiles.map(({owner,...s})=>({...s,owner:owner.id})),valves:b.coolingValves};
 }
 function sync(m){
  if(m.seq<=received)return;
  if(m.surge&&b.surge)b.surge.restore(b,m.surge,m.time);
  if(m.foes.length!==b.enemies.length)return;
  received=m.seq;b.enemyTime=m.time;b.defeated=0;
  for(const [i,f] of m.foes.entries()){
   const e=b.enemies[i];
   const {circuit,effects,v,move,aim}=f;
   const rest={move:unpackMove(e,move),aim};
   for(let j=0;j<wireFields.length;j++)rest[wireFields[j]]=v[j]??null;
   if(rest.health<=0)b.defeated++;
   if(b.backThrow?.target===e&&rest.health>0)continue;
   e.effects.entries=new Map(effects);
   if(rest.activeAura){
    if(e.activeAura?.until!==rest.activeAura.until)e.localAuraHit=0;
    rest.activeAura.nextHit=e.localAuraHit??0;
   }
   if(circuit&&e.circuit)Object.assign(e.circuit,circuit);
   if(b.coolingValves.length)e.waterZones=b.coolingValves;
   Object.assign(e,rest);
  }
  b.enemyProjectiles=m.shots.map(s=>({...s,owner:b.enemies[s.owner]}));
  m.valves.forEach((v,i)=>Object.assign(b.coolingValves[i],v));
 }
 function strike(e,attack,origin,forced=false){
  send({kind:'strike',enemy:e.id,attack:wireMove(attack),origin:point(origin),forced});
 }
 function remoteDamage(e,m){
  if(!e.alive||e.invulnerable||e.state==='thrown'&&!e.remoteThrow||!(m.damage>0&&Number.isFinite(m.damage)))return;
  const damage=e.surge?e.surge.cap(b,e,m.damage,m.source,'',m.origin,m.level,true):m.damage;
  e.health=Math.max(0,Math.round((e.health-damage)*100)/100);e.flash=.16;e.lastDamageAt=b.enemyTime;
  track(e,1);
  if(!e.alive){
   e.state='dead';e.elapsed=0;e.throwVisual=null;e.remoteThrow=false;b.defeated++;b.emit('enemyDefeated');
  }else{
   if(m.level)b.impactEnemy(m.level,m.origin,m.source,e);
   e.onDamaged(b,m.source);
  }
 }
 function track(e,who){
  if(e.aggro){e.aggro.hitAt=b.enemyTime;e.aggro.lastAttacker=who;}
 }
 // Cosmetic events use the reliable channel. Never insert a peer shot into
 // b.waves or the local attack queue: its owner already resolves collisions.
 const visuals={waves:[],wind:[]};
 const api={
  visuals,host,get peer(){return peer;},get finished(){return finished;},get otherAlive(){return (peer?.hp??1)>0;},
  get rain(){return peer?.rain?{...peer.rain,id:'rain',stats:ELEMENTAL_ULTIMATES.rain}:null;},
  setPeer(p){peer=p;},
  target(e,dt){
   const p=chooseTarget(e,live(),b.enemyTime);
   if(e.aggro.turning){
    const angle=Math.atan2(p.x-e.x,p.z-e.z)-e.heading;
    if(Math.cos(angle)<.76){steerEnemy(e,p,dt,Math.max(e.turnRate,2.6));return null;}
    e.aggro.turning=false;
   }
   // Use one fixed aim point for the last part of an attack, including the lunge.
   if(e.state!=='windup'||e.move!==e.aimMove){e.fixedAim=null;e.aimMove=e.move;}
   if(e.state==='windup'&&e.move&&!e.move.aimThroughout&&e.move.kind!=='channel'&&!e.move.groundTarget){
    const lead=e.move.motion==='buried-overhead'?.22:e.move.leap?.25:.14;
    if(e.elapsed+dt>=e.telegraph-Math.min(lead,e.telegraph*.4)){
     e.fixedAim??={...p};return e.fixedAim;
    }
   }
   return p;
  },
  strike,
  hit(e,damage,level,origin,source){
   if(host)track(e,0);
   else send({kind:'hit',enemy:e.id,damage,level,origin:point(origin??readPose()),source});
  },
  // Only the host reserves a target. Never animate a predicted grab or let
  // an unconfirmed one reach its damage frame while the peer is offline.
  requestThrow(e,pose,start){
   if(pendingThrow)return true;
   pendingThrow={enemy:e.id,start};
   send({kind:'grab',enemy:e.id,pose:point(pose)});
   return true;
  },
  notify(kind,e,data={}){if(!host)send({kind,enemy:e.id,...data});},
  mirror(e,m){
   if(host)turnMirror(e,m);
   else send({kind:'mirror',enemy:e.id,index:e.field.mirrors.indexOf(m),turn:m.turn,puzzle:e.field.index});
  },
  receive(m){
   if(finished)return;
   if(m.kind==='playerFx'){
    const {shot}=m;
    if(m.effect==='waveReleased'&&shot&&visuals.waves.length<16){
     visuals.waves.push({...shot,travel:0});
    }else if((m.effect==='windShot'||m.effect==='windReflect')&&visuals.wind.length<16){
     visuals.wind.push({...shot,type:m.effect});
    }
    return;
   }
   const e=b.enemies[m.enemy];
   if(!host){
    if(m.kind==='world')sync(m);
    if(m.kind==='strike'&&e)b.withEnemy(e,()=>b.strikePlayer(readPose(),m.attack,0,m.origin,m.forced));
    if(m.kind==='event'&&worldEvents.has(m.event.type))b.emit(m.event.type,{...m.event,enemy:e});
    if(m.kind==='grabReply'&&pendingThrow&&pendingThrow.enemy===m.enemy){
     const request=pendingThrow;pendingThrow=null;
     if(m.accepted&&!request.start())send({kind:'release',enemy:m.enemy});
    }
    if(m.kind==='result'){sync(m.world);finish(m.won);}
    return;
   }
   if(m.kind==='valve'){
    const v=b.coolingValves[m.index];if(v)damageCoolingValve(b,v,m.damage);
   }
   if(!e)return;
   if(m.kind==='hit')remoteDamage(e,m);
   if(m.kind==='gelGround'&&e.surge&&peer)e.surge.ground(b,e,m.poolId,peer,true);
   if(m.kind==='gelParry'&&e.surge&&peer)e.surge.parry(b,e,m.serial,peer);
   if(m.kind==='enemyParry'&&e.alive&&e.state==='windup'&&e.move?.kind==='parry'){
    b.setEnemyCounter(e,m.pose);
   }
   if(m.kind==='stun'&&e.alive)b.stunEnemy(e,m.duration);
   if(m.kind==='parry'&&e.alive)b.impactEnemy(1,peer,'parry',e);
   if(m.kind==='mirror'&&e.field&&e.field.brokenAt==null&&e.field.index===m.puzzle){
    const mirror=e.field.mirrors[m.index];if(mirror&&mirror.turn===m.turn)turnMirror(e,mirror);
   }
   if(m.kind==='grab'){
    const accepted=!!m.pose&&e.damageable&&!e.remoteThrow&&b.backThrow?.target!==e&&
     !b.rootedEnemy(e)&&canBackThrow(m.pose,e,b.time);
    if(accepted){e.remoteThrow=true;e.state='thrown';e.move=null;e.elapsed=0;}
    send({kind:'grabReply',enemy:e.id,accepted});
   }
   if(m.kind==='release'&&e.remoteThrow){
    e.remoteThrow=false;e.throwVisual=null;
    if(e.alive){
     e.elapsed=0;
     if(m.rise>0){
      e.state='down';e.downUntil=b.enemyTime+m.down;e.riseUntil=b.enemyTime+m.rise;e.riseDuration=m.duration;
     }else e.state='idle';
    }
   }
  },
  step(events){
   if(finished)return;
   for(const {type,shot,x,y,z,heading,range,hand} of events){
    if(type==='waveReleased'||type==='windShot'||type==='windReflect'){
     send({kind:'playerFx',effect:type,shot:shot??{x,y,z,heading,range,hand}});
    }
   }
   if(!host)return;
   let instant=false;
   for(const {enemy,...event} of events){
    if(!worldEvents.has(event.type))continue;
    instant=true;send({kind:'event',event,enemy:enemy?.id});
   }
   for(const e of b.enemies)if(e.remoteThrow&&peer?.carried?.id===e.id){
    const v=peer.carried.visual;
    if(v){e.throwVisual=v;e.x=v.x;e.z=v.z;e.heading=v.heading;}
   }
   if(!b.backThrow&&peer&&((b.allDefeated&&!peer.grab)||(!b.player.health&&!peer.hp))){
    const won=b.allDefeated;
    send({kind:'result',won,world:snapshot()});finish(won);return;
   }
   if(instant||b.enemyTime>=next){send(snapshot());next=b.enemyTime+1/30;}
  },
 };
 function finish(won){
  finished=true;
  if(won&&b.player.health<=0)b.player.health=Math.max(1,Math.round(b.maxHealth*.25));
  if(!won)b.player.health=0;
 }
 return api;
}
