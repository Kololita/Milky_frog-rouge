import {bladeContact} from './mantis-contact.js';
import {groundRush,groundFold} from './induction.js';
import {MOB_RULES,MOB_AI_DEFAULTS} from './monster-rules.js';
import {steerEnemy,steerCounter} from './enemy-steering.js';
import {PLAYER_STATS} from './battle-values.js';
import {retreatFlightProgress} from './enemy-move.js';
import {launchEnemyProjectiles} from './enemy-projectiles.js';
import {moveActorMotion} from './actor-collision.js';
import {ATTACK_PREVIEW_LEAD,recoveryStrikeTime} from './attack-warning.js';
import {stoneFissureSpan} from './stone-terrace.js';
const smooth=u=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u);};
export function decisionRoll(enemy){
 enemy.decisionSeed=(Math.imul(enemy.decisionSeed??(enemy.seed^Math.imul((enemy.id??0)+1,0x9e3779b9)),1664525)+1013904223)>>>0;
 return enemy.decisionSeed/4294967296;
}
function moveAvailable(battle,index,distance,thresholdTriggered=false){
 const enemy=battle.enemy,stats=battle.enemyStats,move=stats.moves[index];
 if(index===stats.ai?.healthThresholdMove?.index&&!thresholdTriggered)return false;
 return Boolean(move&&(!move.requiresMeleeBeat||enemy.hasMeleeBeat)
  &&(!battle.canEnemyAttack||battle.canEnemyAttack(enemy,move,distance)));
}
function beginMove(battle,index,repeated=false,thresholdTriggered=false,pose=null){
 const e=battle.enemy,move=battle.enemyStats.moves[index];
 if(!moveAvailable(battle,index,undefined,thresholdTriggered)){e.state='idle';e.elapsed=0;e.move=null;e.linkRecovery=false;e.repeatQueued=null;e.counterPending=null;e.plannedMove=null;return;}
 if(move.requiresMeleeBeat)e.hasMeleeBeat=false;
 if(move.kind==='aura')e.auraCasting=move;
 if(move.kind==='parry')e.activeParryStance=move;
 e.moveIndex=index;e.move=move;
 if(move.kind==='ground'){
  const target=pose??e;
  e.move=Object.assign(Object.create(move),{
   groundTarget:{x:target.x,z:target.z,height:0,heading:e.heading}
  });
 }
 e.bladeFrame=0;e.bladeDone=false;e.remoteBladeFrame=0;e.coopBlade=null;
 e.recoveryStrikeResolved=false;e.recoveryTarget=null;e.repeatQueued=null;e.repeatRemaining=!repeated&&e.move.repeatBelowRatio&&e.health<=e.maxHealth*e.move.repeatBelowRatio?1:0;
 const tempo=e.powered===false?1.5:1;
 e.swingDuration=move.swing*tempo;
 const contactOffset=move.kind==='channel'||move.kind==='ground'?0:e.swingDuration*(move.bladeSweep ? .4 : move.leap?.contact??MOB_RULES.hitProgress);
 const needsWarning=!move.skipWarning&&(move.dealsDamage||move.kind==='aura');
 e.telegraph=needsWarning?Math.max(move.prepare,(battle.enemyStats.ai?.previewLead??ATTACK_PREVIEW_LEAD)-contactOffset):move.prepare;
 e.telegraph*=tempo;
 e.hitAt=e.telegraph+contactOffset;
 e.nextChannelHit=e.hitAt;
 e.windup=e.telegraph+e.swingDuration;
 if(e.move.kind==='projectile'&&e.stats.combatRole==='ranged'&&battle.isGroupAggressor?.(e)===false)
   battle.nextSupportShot=battle.enemyTime+(e.stats.visual==='spitter'?7:8);
 e.retreatHeading=e.heading;
 e.leapDistance=0;
 e.state='windup';e.elapsed=0;e.hitResolved=false;e.lungeDone=0;e.retreatDone=0;e.superArmor=e.move.startupResilience>=3;e.moving=false;

 battle.emit('monsterMove',{label:e.move.label,motion:e.move.motion});
}
function selectMove(battle,distance){
 const e=battle.enemy,stats=battle.enemyStats,policy=stats.ai??MOB_AI_DEFAULTS;
 const value=x=>typeof x==='string'?x.split('.').reduce((o,k)=>o?.[k],stats):x;
 // The spitter's fallback cycle includes retreat. Waiting for a ranged
 // support turn must never select it at long range.
 if(stats.visual==='spitter'&&distance>=stats.retreatDistance&&!moveAvailable(battle,0,distance))return null;
 const inReach=distance<=stats.stopDistance+MOB_RULES.approachTolerance||
  (battle.isGroupAggressor?.(e)===false&&stats.moves.some((move,index)=>move.kind==='melee'&&moveAvailable(battle,index,distance)));
 for(const rule of policy.rules??[]){
  if(!inReach&&!policy.startAnywhere&&!rule.atDistance)continue;
  if(rule.min!=null&&(rule.inclusive?distance<value(rule.min):distance<=value(rule.min)))continue;
  if(rule.max!=null&&distance>value(rule.max))continue;
  if(rule.ready&&battle.enemyTime<(e[rule.ready]??0))continue;
  if(rule.respectRecovery&&battle.enemyTime<(e.actionReadyAt??0))continue;
  if(rule.attackingOrCadence&&!battle.attack){const c=rule.attackingOrCadence;if(e.decisions++%c.period!==c.index)continue;}
  if(rule.chance!=null&&decisionRoll(e)>=value(rule.chance)){
   if(rule.ready&&rule.retry!=null)e[rule.ready]=battle.enemyTime+value(rule.retry);
   continue;
  }
  let index=rule.move;
  if(rule.weighted){const roll=decisionRoll(e);let total=0;index=rule.weighted.at(-1).move;for(const choice of rule.weighted){total+=value(choice.chance)??1;if(roll<total){index=choice.move;break;}}}
  if(!moveAvailable(battle,index,distance))continue;
  if(rule.ready&&rule.cooldown)e[rule.ready]=battle.enemyTime+value(rule.cooldown);
  return {index,priority:true};
 }
 if(!inReach&&!policy.startAnywhere)return null;
 const available=policy.cycle??stats.moves.map((_,i)=>i).filter(i=>!stats.moves[i].reaction);
 const cycle=available.filter(i=>moveAvailable(battle,Array.isArray(i)?i[0]:i,distance));
 if(!cycle.length)return null;
 const entry=cycle[cycle.length>1?e.decisions++%cycle.length:0];
 return {index:Array.isArray(entry)?entry[0]:entry,sequence:Array.isArray(entry)?entry.slice(1):[],priority:false};
}
function adjustSpacing(battle,pose,dt,target=battle.enemy.stats.ai?.preferredDistance){
 const e=battle.enemy;if(target==null)return false;
 const dx=pose.x-e.x,dz=pose.z-e.z,d=Math.hypot(dx,dz),error=d-target;if(d<1e-6||Math.abs(error)<Math.min(.08,MOB_RULES.approachTolerance))return true;
 if(error>0&&battle.canEnemyChase?.(e,d)===false)return false;
 const step=Math.sign(error)*Math.min(Math.abs(error),e.stats.speed*dt),result=moveActorMotion(e,{x:e.x+dx/d*step,z:e.z+dz/d*step},[{...pose,radius:PLAYER_STATS.radius,health:1},...battle.enemies.filter(a=>a!==e)],e.radius);
 e.moving=Math.hypot(result.x-e.x,result.z-e.z)>1e-6;e.x=result.x;e.z=result.z;return true;
}
export function updateMonster(battle,dt,pose){
 const e=battle.enemy,stats=battle.enemyStats;e.moving=false;
 e.playerSample=pose;
 const threshold=stats.ai?.healthThresholdMove;
 if(threshold&&e.health>0){
  const crossed=threshold.ratios.filter(ratio=>e.health<e.maxHealth*ratio).length;
  e.healthThresholdsCrossed=Math.max(e.healthThresholdsCrossed??0,crossed);
 }
 if(e.auraCasting&&(e.state!=='windup'||e.move!==e.auraCasting)){e.nextAuraAt=battle.enemyTime+e.auraCasting.aura.cooldown;e.auraCasting=null;}
 const auraIndex=stats.ai?.auraMove;
 if(auraIndex!=null&&!e.activeAura&&!e.auraCasting&&battle.enemyTime>=(e.nextAuraAt??0)&&['idle','chase','circle'].includes(e.state)&&!e.plannedMove?.combo&&!e.comboQueue?.length){beginMove(battle,auraIndex);return;}
 if(e.state==='hurt'){
  e.superArmor=false;e.turnVelocity=0;e.repeatQueued=null;e.comboQueue=null;e.plannedMove=null;
  if(e.elapsed>=e.stun){e.state='recover';e.elapsed=0;e.recovery=Math.max(MOB_RULES.hurtRecovery,(e.actionReadyAt??0)-battle.enemyTime);e.linkRecovery=false;e.counterPending=null;e.counterTargetHeading=null;e.move=null;}
  return;
 }
 if(e.state==='windup'){
  const moveRate=battle.enemyMovementRate?.(e)??1;
  const trackingEnd=Math.max(0,e.telegraph-e.move.lockLead),trackDt=Math.max(0,Math.min(dt,trackingEnd-(e.elapsed-dt)));
  const startsLunge=e.move.lunge>0&&e.elapsed>=e.telegraph&&e.elapsed-dt<e.telegraph;
  if(e.move.groundTarget)e.turnVelocity=0;
  else if(startsLunge){
   steerEnemy(e,pose,trackDt,e.windupTurnRate);e.turnVelocity=0;
   if(e.move.leap)e.leapDistance=Math.min(e.move.lunge,Math.max(0,Math.hypot(pose.x-e.x,pose.z-e.z)-e.move.leap.landingGap));
  }
  else if(e.move.kind==='parry'||e.move.aimThroughout&&!e.hitResolved)steerEnemy(e,pose,dt,e.move.trackingTurnRate??e.windupTurnRate);
  else if(trackDt)steerEnemy(e,pose,trackDt,e.windupTurnRate);
  else e.turnVelocity=0;
  if(e.move.retreat){
   const progress=e.move.retreatHop?retreatFlightProgress(e):e.elapsed/Math.max(e.telegraph,e.swingDuration);
   const travel=e.move.retreat*smooth(progress),step=Math.max(0,travel-e.retreatDone)*moveRate;
   const target={x:e.x-Math.sin(e.retreatHeading)*step,z:e.z-Math.cos(e.retreatHeading)*step};
   const result=moveActorMotion(e,target,[{...pose,radius:PLAYER_STATS.radius,health:1},...battle.enemies.filter(other=>other!==e)],e.radius);
   e.x=result.x;e.z=result.z;e.retreatDone=travel;e.moving=step>0;
  }
  e.superArmor=e.move.startupResilience>=3;
  const leap=e.move.leap,lungeWindow=leap?e.hitAt-e.telegraph:e.swingDuration;
  const travel=(leap?e.leapDistance:e.move.lunge)*smooth((e.elapsed-e.telegraph)/Math.max(.001,lungeWindow)),fx=Math.sin(e.heading),fz=Math.cos(e.heading);
  const dx=pose.x-e.x,dz=pose.z-e.z,along=dx*fx+dz*fz,side=dx*fz-dz*fx,clearance=e.radius+PLAYER_STATS.radius;
  let step=Math.max(0,travel-e.lungeDone)*moveRate;
  if(along>0&&Math.abs(side)<clearance)step=Math.min(step,Math.max(0,along-Math.sqrt(clearance*clearance-side*side)));
  const startX=e.x,startZ=e.z;
  e.x+=fx*step;e.z+=fz*step;e.lungeDone=travel;
  if(e.move.conductive&&step>0&&groundRush(battle,e,startX,startZ))return;
  if(e.move.kind==='channel'&&e.elapsed>=e.nextChannelHit-1e-9&&e.elapsed<e.windup-1e-9){
   e.nextChannelHit+=e.move.hitInterval;
   if(!battle.canEnemyAttack||battle.canEnemyAttack(e,e.move))battle.strikePlayer(pose,e.move);
  }
  if(e.move.motion==='fold'&&!e.hitResolved&&e.elapsed>=e.hitAt-1e-9&&groundFold(battle,e))return;
  if(battle.coop&&e.move.bladeSweep&&e.elapsed>=e.hitAt-1e-9&&e.coopBlade!==e.move){
   const remote=battle.coop.peer;
   const blade={...e,bladeFrame:e.remoteBladeFrame};
   const contact=remote?.hp>0&&bladeContact(battle,blade,remote,dt,startX,startZ)!==null;
   e.remoteBladeFrame=blade.bladeFrame;
   if(contact){
    e.coopBlade=e.move;battle.coop.strike(e,e.move,e,true);
   }
  }
  if(e.move.bladeSweep&&!e.bladeDone&&e.elapsed>=e.hitAt-1e-9){
   const at=bladeContact(battle,e,battle.coop?.local??pose,dt,startX,startZ);
   if(at!==null){
    e.bladeDone=true;
    battle.strikePlayer(battle.coop?.local??pose,e.move,(e.elapsed-at)/(battle.worldTimeScale||1),e,true);
    if(e.state!=='windup')return;
   }
  }
  const hitAt=e.hitAt??e.telegraph+e.swingDuration*MOB_RULES.hitProgress;
  if(e.move.kind!=='channel'&&!e.hitResolved&&e.elapsed>=hitAt-1e-9){
   const canRelease=e.move.kind!=='projectile'||!battle.canEnemyAttack||battle.canEnemyAttack(e,e.move);
   e.hitResolved=true;if(e.move.dealsDamage&&canRelease)battle.emit('monsterSwing',{motion:e.move.motion,label:e.move.label,x:e.x,z:e.z});
   if(e.move.kind==='melee')e.hasMeleeBeat=true;
   if(e.move.lockRecovery??stats.ai?.lockRecovery)e.actionReadyAt=battle.enemyTime+Math.max(0,e.windup-e.elapsed)+e.move.recovery;
   if(e.move.kind==='aura'){
    e.activeAura={...e.move.aura,until:battle.enemyTime+e.move.aura.duration,nextHit:battle.enemyTime};e.auraCasting=null;battle.emit('enemyAuraStarted',{enemy:e});
   }else if(e.move.kind==='buff'){
    battle.applyEffect(e.move.effect);
    if(e.move.cooldownKey)e[e.move.cooldownKey]=battle.enemyTime+e.move.effect.duration;
   }else if(e.move.groundTarget){
    const lag=Math.max(0,e.elapsed-hitAt);
    e.groundLightning={...e.move.groundTarget,at:battle.enemyTime-lag};
    battle.strikePlayer(pose,e.move,lag/(battle.worldTimeScale||1),e.move.groundTarget);
   }else if(e.move.kind==='projectile'){
    if(canRelease)launchEnemyProjectiles(battle,e.move,pose);
   }
   else if(!e.move.bladeSweep&&!['parry','movement'].includes(e.move.kind))battle.strikePlayer(pose,e.move,Math.max(0,(e.elapsed-hitAt)/(battle.worldTimeScale||1)));
   if(e.state!=='windup')return;
  }
  if(e.elapsed>=e.windup-1e-9){
   e.state='recover';e.elapsed=0;e.superArmor=false;
   const release=e.move.recoveryStrike;
   e.recoveryTarget=release?.lockTarget?{
    x:e.x,z:e.z,height:0,
    heading:e.heading,
    width:release.attack.rectangleWidth,
    length:release.attack.reach,
    ...(release.terrainFissure?stoneFissureSpan(e.x,e.z,e.heading):null),
   }:null;
   e.recoveryWaterResolved=false;
   e.linkRecovery=Number.isFinite(e.move.link)&&e.moveIndex+1<stats.moves.length;
   e.recovery=e.linkRecovery?e.move.link*(e.health<=e.maxHealth*(stats.lowHealthThreshold??0)?stats.lowHealthLinkScale??1:1):e.move.recovery;
   if(e.comboQueue?.length)e.recovery=e.move.comboRecovery??Math.min(.25,e.move.recovery);
   if(e.repeatRemaining){e.repeatRemaining=0;e.repeatQueued=e.moveIndex;e.recovery=e.move.repeatGap;}
   if(release){
    e.recovery=Math.max(e.recovery,recoveryStrikeTime(release)+(release.water?release.waterDelay:0));
   }
   if(e.move.lockRecovery??stats.ai?.lockRecovery)e.actionReadyAt=Math.max(e.actionReadyAt??0,battle.enemyTime+e.recovery);
  }
  return;
 }
 if(e.state==='recover'){
  if(e.elapsed<=dt)e.turnVelocity=0;
  if(e.counterPending!=null)steerCounter(e,dt);
  e.superArmor=false;
  const release=e.move?.recoveryStrike;
  const releaseAt=release?recoveryStrikeTime(release):Infinity;
  const waterAt=release?.water?releaseAt+release.waterDelay:Infinity;
  const impactLag=at=>Math.max(0,(e.elapsed-at)/(battle.worldTimeScale||1));
  if(release&&!e.recoveryStrikeResolved&&e.elapsed>=releaseAt-1e-9){
   e.recoveryStrikeResolved=true;
   const forward=release.forward??0,side=release.side??0;
   const origin=e.recoveryTarget??{...e,x:e.x+Math.sin(e.heading)*forward+Math.cos(e.heading)*side,z:e.z+Math.cos(e.heading)*forward-Math.sin(e.heading)*side};
   if(release.upheaval)battle.emit('stoneUpheaval',{x:origin.x,z:origin.z,radius:release.attack.reach,at:battle.enemyTime-Math.max(0,e.elapsed-releaseAt)});
   if(release.terrainFissure&&e.recoveryTarget)
    battle.emit('terrainFissure',{...e.recoveryTarget,at:battle.enemyTime-Math.max(0,e.elapsed-releaseAt)});
   battle.emit('monsterSwing',{recoveryStrike:true,label:release.attack.label,x:origin.x,z:origin.z});
   battle.strikePlayer(pose,release.attack,impactLag(releaseAt),origin);
   if(e.state!=='recover')return;
  }
  if(release?.water&&!e.recoveryWaterResolved&&e.elapsed>=waterAt-1e-9){
   e.recoveryWaterResolved=true;
   battle.emit('fissureSpray');
   battle.strikePlayer(pose,release.water,impactLag(waterAt),e.recoveryTarget);
   if(e.state!=='recover')return;
  }
  if(e.move?.recoveryMovement&&e.elapsed>e.recovery*e.move.recoveryMovement.start&&e.elapsed<e.recovery){
   const dx=pose.x-e.x,dz=pose.z-e.z,d=Math.hypot(dx,dz);
   if(d>1e-5){
    steerEnemy(e,pose,dt);const radial=d>stats.stopDistance&&battle.canEnemyChase?.(e,d)!==false?e.move.recoveryMovement.forward:0,side=(e.id%2?1:-1)*e.move.recoveryMovement.side;
    const result=moveActorMotion(e,{x:e.x+(dx/d*radial-dz/d*side)*dt,z:e.z+(dz/d*radial+dx/d*side)*dt},[{...pose,radius:PLAYER_STATS.radius,health:1},...battle.enemies.filter(other=>other!==e)],e.radius);
    e.moving=Math.hypot(result.x-e.x,result.z-e.z)>1e-6;e.x=result.x;e.z=result.z;
   }
  }
  if(e.elapsed<e.recovery)return;
  if(e.repeatQueued!=null){const index=e.repeatQueued;beginMove(battle,index,true);return;}
  if(e.counterPending!=null){const index=e.counterPending;e.counterPending=null;e.counterTargetHeading=null;beginMove(battle,index);return;}
  if(e.linkRecovery){beginMove(battle,e.move.followUp??e.moveIndex+1);return;}
  if(e.comboQueue?.length){e.plannedMove={index:e.comboQueue.shift(),priority:true,combo:true};e.state='idle';e.elapsed=0;e.move=null;}
  else if(e.move)e.freeMoveUntil=battle.enemyTime+MOB_RULES.freeMovementMin;
  e.state='idle';e.elapsed=0;e.move=null;
 }
 if(threshold&&!e.plannedMove?.combo&&!e.comboQueue?.length&&
    battle.enemyTime>=(e.freeMoveUntil??0)-1e-9&&
    (e.healthThresholdMoveCount??0)<e.healthThresholdsCrossed&&moveAvailable(battle,threshold.index,undefined,true)){
  e.healthThresholdMoveCount=(e.healthThresholdMoveCount??0)+1;
  e.plannedMove=null;
  beginMove(battle,threshold.index,false,true);return;
 }
 const dx=pose.x-e.x,dz=pose.z-e.z,distance=Math.hypot(dx,dz);steerEnemy(e,pose,dt);
 if(distance>stats.noticeRange){e.state='idle';return;}
 const canChase=battle.canEnemyChase?.(e,distance)!==false;
 if(e.plannedMove&&!moveAvailable(battle,e.plannedMove.index,distance))e.plannedMove=null;
 if(stats.ai?.preferredDistance!=null&&!e.plannedMove)e.plannedMove=selectMove(battle,distance);
 const preferredDistance=e.plannedMove?stats.moves[e.plannedMove.index].preferredDistance??stats.ai?.preferredDistance:stats.ai?.preferredDistance;
 const spacingTarget=stats.ai?.closeWhenBreathLocked&&!e.hasMeleeBeat&&preferredDistance!=null
  ?Math.min(distance,preferredDistance):preferredDistance;
 if(battle.enemyTime<(e.freeMoveUntil??0)-1e-9){
  if(adjustSpacing(battle,pose,dt,spacingTarget))return;
  const radial=canChase&&distance>stats.stopDistance+MOB_RULES.approachTolerance?Math.min(stats.speed,(distance-stats.stopDistance)/Math.max(dt,1e-6)):0;
  const side=(e.stepSide??(e.id%2?1:-1))*stats.speed*.35;
  if(distance>1e-5){const result=moveActorMotion(e,{x:e.x+(dx/distance*radial-dz/distance*side)*dt,z:e.z+(dz/distance*radial+dx/distance*side)*dt},[{...pose,radius:PLAYER_STATS.radius,health:1},...battle.enemies.filter(other=>other!==e)],e.radius);e.moving=Math.hypot(result.x-e.x,result.z-e.z)>1e-6;e.x=result.x;e.z=result.z;}
  e.state=radial?'chase':'circle';return;
 }
 const choice=battle.guide?.openingJab
  ?(distance<=stats.stopDistance+MOB_RULES.approachTolerance?{index:0,priority:true}:null)
  :e.plannedMove??selectMove(battle,distance);
 const spaced=choice?.combo?false:adjustSpacing(battle,pose,dt,spacingTarget);
 if(!choice){
  if(spaced){e.state=e.moving?(canChase?'chase':'circle'):'idle';return;}
  if(!canChase||distance<=stats.stopDistance+MOB_RULES.approachTolerance){e.state='idle';return;}
  e.state='chase';e.elapsed=0;const step=Math.min(distance-stats.stopDistance,stats.speed*dt);
  if(distance>1e-5){e.x+=dx/distance*step;e.z+=dz/distance*step;e.moving=step>0;}return;
 }
 const policy=stats.ai??MOB_AI_DEFAULTS;
 if(!choice.priority&&policy.orbitDuration>0&&e.elapsed<policy.orbitDuration){
  e.state='circle';const step=stats.orbitSpeed*dt/Math.max(.1,distance);e.x-=dz*step;e.z+=dx*step;e.moving=true;return;
 }
 e.plannedMove=null;if(choice.sequence)e.comboQueue=choice.sequence;
 beginMove(battle,choice.index,false,false,pose);
}

export function reactToPressure(battle,enemy,source){
 const rules=enemy.stats?.pressureBreak;
 if(battle.enemyTime<(enemy.freeMoveUntil??0)-1e-9)return;
 if(!rules||source!=='attack'||enemy.health<=0||!['hurt','recover','idle','chase','circle'].includes(enemy.state)||battle.enemyTime<(enemy.nextPressureBreak??0))return;
 enemy.pressureHits=battle.enemyTime-(enemy.lastPressureHit??-Infinity)<=rules.window?(enemy.pressureHits??0)+1:1;
 enemy.lastPressureHit=battle.enemyTime;
 if(enemy.pressureHits<rules.hits)return;
 const index=enemy.stats.moves.findIndex(m=>m.reaction==='pressure-breakout');if(index<0)return;
 enemy.pressureHits=0;enemy.nextPressureBreak=battle.enemyTime+rules.cooldown;
 battle.withEnemy(enemy,()=>beginMove(battle,index));battle.emit('eliteBreakout',{enemy});
}

