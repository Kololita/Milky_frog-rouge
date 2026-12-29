import {SKILL_COOLDOWN,SKILL_STATS} from './skills.js';
import {MONSTER_GEAR_EFFECTS as GEAR} from './monster-equipment.js';
import {moveActorMotion} from './actor-collision.js';
import {createCoolingState,createFoundryColliders,damageCoolingValve,updateCooling,watered} from './cooling.js';
import {rankOf,attackScale,healthScale,flaskScale,exposure,regenerateEnemy} from './ascension.js';
import {updateEnemyAuras} from './enemy-auras.js';
import {StatusEffects} from './status-effects.js';
import {GOLDEN_GUARD,passiveLevels,concentrationTimeScale} from './equipment-passives.js';
import {Monster} from './monster.js';
import {isDamagingMove} from './enemy-move.js';
import {MOB_RULES,MONSTER_RULES} from './monster-rules.js';
import {PLAYER_STATS,POSE_STATS,LAUGH_STATS,GUARD_STATS,ENEMY_STATS,ATTACK_STATS,IMPACT_LEVELS,ENERGY_STATS,RAGE_STATS,FISTWIND_STATS,FISTWIND_ENERGY_COST,COUNTER_CHARGE,WAVE_STATS,energyDamageMultiplier,currentImpactResistance,effectiveImpactLevel,playerImpactReaction} from './battle-values.js';
import {guardTier,dodgeInvulnerable} from './defense.js';
import {equipmentBonuses,normalizeEquipmentLoadout} from './equipment.js';
import {STARTING_LOADOUT} from './equipment-catalog.js';
import {installedEquipment,equipmentSkillStats} from './equipment-rolls.js';
import {POTION_STATS} from './battle-values.js';
import {updateGroundPulses} from './induction.js';
import {attackHeight,forwardAttackCapsule,overlapsForwardCapsule,overlapsHeight} from './attack-volume.js';
import {encounterFor,actorTypeFor} from './encounters.js';
import {BACK_THROW,RAIN_BACK_THROW_CARRY,canBackThrow,sampleBackThrow,throwRecovery} from './back-throw.js';
import {talentMultiplier} from './run-talents.js';
import {COMBAT_DAMAGE_TYPES,ELEMENTAL_DAMAGE,NO_RESISTANCES,damageResistanceMultiplier,damageTypeOf,elementalFuryMultiplier,motionDamage,playerDamageComponents,resistanceMultiplier} from './combat-damage.js';
import {updateEnemyProjectiles} from './enemy-projectiles.js';
import {ELEMENTAL_ULTIMATES,electricChainStage} from './elemental-ultimates.js';
import {advanceEarthRoll} from './earth-roll.js';
import {professionFor} from './professions.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const roundDamage=v=>Math.round(v*100)/100;
function rainDamageMultiplier(rain,element){
  if(!rain)return 1;
  if(element==='electric')return 1+rain.stats.electricBonus;
  if(element==='fire')return 1-rain.stats.fireResistance;
  return 1;
}
const walkingEnemyStates=new Set(['idle','chase','circle','recover','bait']);
export function inAttackArea(origin,heading,target,range,halfAngle,targetRadius=0) {
  const dx=target.x-origin.x,dz=target.z-origin.z,distance=Math.hypot(dx,dz);
  if(distance>range+targetRadius)return false;
  if(distance<1e-8||distance<=targetRadius)return true;
  const forward=dx*Math.sin(heading)+dz*Math.cos(heading),side=dx*Math.cos(heading)-dz*Math.sin(heading);
  if(forward/distance>=Math.cos(halfAngle)-1e-9)return true;
  if(targetRadius<=0)return false;
  const edgeForward=Math.cos(halfAngle),edgeSide=Math.sin(halfAngle),projection=Math.max(0,Math.min(range,forward*edgeForward+Math.abs(side)*edgeSide));
  return Math.hypot(forward-projection*edgeForward,Math.abs(side)-projection*edgeSide)<=targetRadius+1e-9;
}

/** Renderer-independent encounter. Each authored impact can hit at most once. */
export class Battle {
  constructor(){this.enabled=true;this.flaskRefillClaims=new Set();this.reset();}
  reset(mode=this.mode??'practice',{ascension=this.ascension??4,floor=this.encounterFloor??0,runHealthBonus=this.runHealthBonus??0,runHealthScale=this.runHealthScale??1,runPoseBonus=this.runPoseBonus??0,runPotionCapacityDelta=this.runPotionCapacityDelta??0,runGold=this.runGold??0,profession=this.professionId??null,runTalents=this.runTalents,eventStats=null}={}) {
    this.ascension=rankOf(ascension);
    this.runTalents=runTalents;this.eventStats=eventStats??{};
    this.springRecovery=null;this.laughCharges=0;
    this.talentDodgeUntil=-Infinity;
    this.talentParryUntil=-Infinity;
    this.talentLaughReadyUntil=-Infinity;
    this.talentFirstDamage=true;this.raiderReprisal=1;
    this.talentEnemyState=new WeakMap();
    this.professionId=profession;
    this.profession=professionFor(profession);
    this.basePoseRegenRate=(this.profession?.pose??PLAYER_STATS.pose)*POSE_STATS.regenFraction;
    this.runHealthBonus=runHealthBonus;
    this.runHealthScale=runHealthScale;
    this.runPoseBonus=runPoseBonus;
    this.runPotionCapacityDelta=runPotionCapacityDelta;
    this.runGold=runGold;
    this.tookEnemyHealthDamage=false;this.runAttackLockUntil=0;this.counterOrbOrigin=null;this.counterCharge=null;this.pendingChargeMultiplier=1;this.drinking=null;this.encounterFloor=Math.max(0,Math.floor(floor));
    this.encounter=encounterFor(mode);this.mode=this.encounter.id;this.coolingValves=createCoolingState(this.mode);this.sceneryColliders=createFoundryColliders(this.mode);this.enemyStats=this.encounter.stats;
    this.nextSupportShot=3;this.groupAggressor=null;this.groupAggroChangedAt=-Infinity;this.time=0;this.enemyTime=0;this.windQueue=[];this.events=[];this.attack=null;this.absorption=null;this.breakLaugh=null;this.backThrow=null;this.defeated=0;
    this.waves=[];this.waveHitUntil=new WeakMap();this.nextWaveId=0;this.enemyProjectiles=[];this.nextEnemyProjectileId=0;this.attackIntent=0;this.elementalUltimate=null;this.earthExit=null;
    this.player={effects:new StatusEffects(),resistances:{...NO_RESISTANCES,...this.profession?.resistances},lastHealthLossAt:0,shield:0,health:PLAYER_STATS.health,attackPower:PLAYER_STATS.attackPower,energy:0,rageUntil:0,fistwindUntil:0,nextDrainTick:Infinity,counterReady:false,counterUntil:0,lateGuardDamageRatio:GUARD_STATS.lateDamageRatio,invulnerableUntil:0,lastGuardHit:-Infinity,deadTime:0};
    this.player.pose=PLAYER_STATS.pose;this.player.potions=POTION_STATS.capacity;this.player.longarmUntil=0;this.player.drainUntil=0;this.player.energyGainMultiplier=1;
    Object.defineProperty(this.player,'guard',{get(){return this.pose;},set(value){this.pose=value;}});
    this.applyEquipment(this.loadout??STARTING_LOADOUT,false);
    this.player.lastAttackAt=-Infinity;this.player.nextPoseRegenAt=Infinity;
    const group=this.encounter;
    this.enemies=(group.members??[group.id]).map((id,index)=>{
      const encounter=encounterFor(id),e=this.createEnemy(encounter,index);
      if(group.members){e.x=(index-(group.members.length-1)/2)*2.7;e.z=3.8;}
      return e;
    });
    this.enemy=this.enemies[0];this.enemyStats=this.enemy.stats;
    this.enemyName=group.name??this.enemyStats.name??'训练人偶';
    this.surge=group.createSurge?.(this)??null;
  }
  createEnemy(encounter,index=0) {
    const Actor=actorTypeFor(encounter),enemy=new Actor(encounter,index);
    const factor=encounter.kind==='training'?1:1+this.encounterFloor*MONSTER_RULES.floorBonusPerFloor;
    const rank=encounter.kind==='training'?4:this.ascension;
    enemy.maxHealth=enemy.health=enemy.health*factor*healthScale(rank);
    enemy.attackPower*=factor*attackScale(rank);
    return enemy;
  }
  spawnEnemy(){
    const previous=this.enemy,index=this.enemies.indexOf(previous),enemy=this.createEnemy(encounterFor(previous.encounterId),previous.id);
    if(index>=0)this.enemies[index]=enemy;this.enemy=enemy;this.enemyStats=enemy.stats;
  }
  get allDefeated(){return this.enemies.every(e=>e.health<=0);}
  focusEnemy(enemy){if(this.enemies.includes(enemy)){this.enemy=enemy;this.enemyStats=enemy.stats;}}
  nearestEnemy(pose){return this.enemies.filter(e=>e.health>0).sort((a,b)=>Math.hypot(a.x-pose.x,a.z-pose.z)-Math.hypot(b.x-pose.x,b.z-pose.z))[0];}
  withEnemy(enemy,callback){
    const previous=this.enemy,stats=this.enemyStats,encounter=this.encounter;
    this.enemy=enemy;this.enemyStats=enemy.stats;this.encounter=encounterFor(enemy.encounterId);
    try{return callback();}finally{this.enemy=previous;this.enemyStats=stats;this.encounter=encounter;}
  }
  viewOf(enemy){
    const view=Object.create(this);view.enemy=enemy;view.enemyStats=enemy.stats;view.encounter=encounterFor(enemy.encounterId);view.mode=enemy.encounterId;return view;
  }
  applyEffect(effect,Target=Monster){
    let count=0;
    for(const actor of this.enemies)if(actor instanceof Target&&actor.alive&&actor.applyEffect(effect,this.enemyTime))count++;
    this.emit('monsterEffectApplied',{enemy:this.enemy,effect,count});return count;
  }
  get potionCapacity(){return Math.max(0,POTION_STATS.capacity*flaskScale(this.ascension)+Math.floor(this.passives?.flasks??0)+this.runPotionCapacityDelta);}
  get restPotionGain(){return Math.floor(this.potionCapacity*POTION_STATS.restFraction);}
  talent(id){return talentMultiplier(this.runTalents,id);}
  talentStateFor(enemy){
    let state=this.talentEnemyState.get(enemy);
    if(!state){state={};this.talentEnemyState.set(enemy,state);}
    return state;
  }
  startTalentEncounter(){
    this.player.shield=roundDamage((this.player.shield??0)+Math.min(100,this.runGold*(1-this.talent('goldShield'))));
  }
  readyLaughTalent(){
    const laugh=this.breakLaugh;
    if(this.runTalents?.laughEnergy&&laugh?.active&&!laugh.talentTriggered&&this.time-laugh.start>=2){
      laugh.talentTriggered=true;this.laughCharges=2;
      this.talentLaughReadyUntil=this.time+8;
    }
  }
  applyRunTalents(talents){
    const healthFraction=this.player.health/this.maxHealth,poseFraction=this.player.pose/this.maxPose;
    this.runTalents=talents;
    this.player.health=roundDamage(healthFraction*this.maxHealth);
    this.player.pose=roundDamage(poseFraction*this.maxPose);
    this.updatePoseRecoveryRate();
  }
  get simpleBoardActive(){return this.loadout.openCells>0&&this.loadout.basicCells*2>=this.loadout.openCells;}
  updatePoseRecoveryRate(){
    this.player.poseRegenRate=Math.max(.1,this.basePoseRegenRate+this.gear.regen)*this.talent('recovery')*
      (this.simpleBoardActive?this.talent('simpleBoard'):1);
  }
  get maxPose(){return Math.max(1,((this.profession?.pose??PLAYER_STATS.pose)+this.runPoseBonus+(this.gear?.pose??0))*this.talent('pose'));}
  get maxHealth(){return Math.max(1,((this.profession?.health??PLAYER_STATS.health)*this.runHealthScale+this.runHealthBonus+(this.gear?.health??0))*this.talent('health')-(this.eventStats?.lostHealth??0));}
  get attackSpeedMultiplier(){return PLAYER_STATS.attackSpeed*(1+(this.gear?.attackSpeed??0))*(this.isRaging()?RAGE_STATS.attackSpeed:1)*(1+(GEAR.stoneSpeed-1)*(this.passives?.stoneForce??0));}
  get meleeIntervalScale(){return 1+(GEAR.stoneInterval-1)*(this.passives?.stoneForce??0);}
  get attackIntervalMultiplier(){return PLAYER_STATS.attackInterval*(this.isRaging()?RAGE_STATS.attackInterval:1)*this.meleeIntervalScale;}
  get potionHealRatio(){return (this.ascension===0?1:POTION_STATS.healRatio)*(1+this.gear.potionHeal)*(1+.05*(this.passives?.medicine??0))*this.talent('potion');}
  get canUsePotion(){
    const p=this.player;
    return p.health>0&&(p.health<this.maxHealth||this.runTalents?.overheal>0)&&p.potions>0&&
      !this.breakLaugh&&!this.backThrow&&!this.drinking&&!this.electricChain;
  }
  usePotion(){
    const p=this.player;
    if(!this.canUsePotion)return false;
    p.potions--;this.cancelAttack();this.cancelAbsorption();this.drinking={start:this.time};this.emit('potionStarted');return true;
  }
  cancelPotion(reason='self'){
    if(!this.drinking)return false;this.drinking=null;
    const refunded=reason==='self';if(refunded)this.player.potions=Math.min(this.potionCapacity,this.player.potions+1);
    this.emit('potionInterrupted',{reason,refunded});return true;
  }
  refillPotions(amount=this.restPotionGain){this.player.potions=Math.min(this.potionCapacity,this.player.potions+Math.max(0,Math.floor(amount)));}
  get energyGainMultiplier(){const value=this.player.energyGainMultiplier;return (Number.isFinite(value)?Math.max(0,value):1)*(1+(this.gear?.energyGain??0)+.10*(this.passives?.energy??0));}
  clearUltimates(){
    this.player.fistwindUntil=0;this.player.rageUntil=0;this.windQueue=[];
    this.elementalUltimate=null;this.earthExit=null;
  }
  clearBattleEffects({preserveScenery=false}={}){
    this.raiderReprisal=1;
    if(!preserveScenery){this.coolingValves=createCoolingState(this.mode);this.sceneryColliders=createFoundryColliders(this.mode);}
    this.player.effects.clear();this.drinking=null;
    this.cancelAbsorption();this.cancelAttack();this.clearCounter();this.player.energy=0;this.clearUltimates();
    this.player.longarmUntil=0;this.player.drainUntil=0;this.player.invulnerableUntil=0;
    this.player.energyGainMultiplier=1;this.player.shield=0;
    this.breakLaugh=null;this.waves=[];this.enemyProjectiles=[];for(const e of this.enemies){e.activeAura=null;e.auraCasting=null;e.nextAuraAt=0;e.dazeUntil=0;e.parryFlashUntil=0;e.flash=0;e.effects.clear();}
  }
  applyEquipment(loadout,preserve=true){
    const oldMax=this.maxHealth,oldPose=this.maxPose,oldSkill=this.loadout?.skill,oldUltimate=this.loadout?.ultimate;
    const oldFlasks=this.passives?.flasks??0,oldCapacity=this.potionCapacity;
    const previousItems=this.flaskEquipmentIds??[];
    this.loadout=normalizeEquipmentLoadout(loadout);
    this.gear=equipmentBonuses(this.loadout);
    const installed=(this.loadout.installed??Object.values(this.loadout).filter(id=>typeof id==='string'))
      .map(id=>installedEquipment(this.loadout,id)).filter(Boolean);
    this.passives=passiveLevels(installed);
    this.flaskEquipmentIds=installed.filter(item=>item.passives?.flasks>0).map(item=>item.id);
    if(preserve){
      let addedSlots=Math.min((this.passives.flasks??0)-oldFlasks,this.potionCapacity-oldCapacity);
      for(const id of this.flaskEquipmentIds){
        if(addedSlots<=0)break;
        if(previousItems.includes(id)||this.flaskRefillClaims.has(id))continue;
        this.flaskRefillClaims.add(id);
        this.player.potions++;
        addedSlots--;
      }
      this.player.potions=Math.min(this.player.potions,this.potionCapacity);
    }else this.player.potions=this.potionCapacity;
    this.resolvedSkills=Object.fromEntries(Object.keys(SKILL_STATS).map(id=>[id,installedEquipment(this.loadout,id)]));
    if(oldUltimate!==this.loadout.ultimate)this.clearUltimates();
    if(oldSkill!==this.loadout.skill){this.player.longarmUntil=0;this.player.drainUntil=0;}
    this.player.attackPower=Math.max(1,roundDamage(PLAYER_STATS.attackPower+this.gear.attack+(this.eventStats.attack??0)));
    this.updatePoseRecoveryRate();
    this.player.pose=preserve?roundDamage(Math.min(this.maxPose,this.player.pose/oldPose*this.maxPose)):this.maxPose;
    this.player.health=preserve?roundDamage(Math.min(this.maxHealth,this.player.health/oldMax*this.maxHealth)):this.maxHealth;
  }
  emit(type,data={}) {const event={type,...data};this.events.push(event);return event;}
  takeEvents(){return this.events.splice(0);}
  noteAttackInput(){this.attackIntent++;}
  get chargeTimeScale(){return concentrationTimeScale(this.passives?.concentration);}
  get counterChargeTime(){return this.counterCharge?Math.max(0,this.time-this.counterCharge.start):0;}
  get counterChargeElapsed(){return this.counterChargeTime/(this.counterCharge?.scale??1);}
  get counterChargeStageProgress(){return this.counterChargeElapsed/COUNTER_CHARGE.stageDuration;}
  get counterChargeFull(){
    return Boolean(this.counterCharge)&&this.counterChargeTime+1e-9>=COUNTER_CHARGE.minimum&&
      this.counterChargeStageProgress+1e-9>=COUNTER_CHARGE.maxStages;
  }
  get counterChargeAutoRelease(){
    return this.counterChargeFull||
      (Boolean(this.counterCharge?.releaseQueued)&&this.counterChargeTime+1e-9>=COUNTER_CHARGE.minimum);
  }
  beginCounterCharge(){
    this.expireCounter();
    if(!this.player.counterReady||this.player.health<=0||this.counterCharge)return false;
    this.counterCharge={start:this.time,scale:this.chargeTimeScale};return true;
  }
  releaseCounterCharge(){
    if(!this.counterCharge)return false;
    if(this.counterChargeTime+1e-9<COUNTER_CHARGE.minimum){
      this.counterCharge.releaseQueued=true;
      return false;
    }
    const held=this.counterCharge.releaseQueued?COUNTER_CHARGE.minimum:this.counterChargeTime;
    const progress=held/(this.counterCharge.scale*COUNTER_CHARGE.stageDuration);
    const stages=Math.min(COUNTER_CHARGE.maxStages,Math.floor(progress+1e-8));
    const fullBonus=stages===COUNTER_CHARGE.maxStages?COUNTER_CHARGE.fullBonus:0;
    this.counterCharge=null;
    this.pendingChargeMultiplier=1+COUNTER_CHARGE.bonusPerStage*stages+fullBonus;
    return true;
  }
  cancelCounterCharge(){this.counterOrbOrigin=null;this.counterCharge=null;this.pendingChargeMultiplier=1;}
  beginAttack(name){if(ATTACK_STATS[name])this.stopElectricChain();this.cancelAbsorption();this.attack=ATTACK_STATS[name]?{name,consumed:new Set(),chargeMultiplier:name==='CounterWave'?this.pendingChargeMultiplier:1}:null;this.pendingChargeMultiplier=1;if(this.attack)this.noteAttackInput();}
  cancelAttack(){this.attack=null;}
  get laughRecoveryDuration(){
    const rate=Number.isFinite(this.player.poseRegenRate)?Math.max(LAUGH_STATS.minimumRegenRate,this.player.poseRegenRate):this.basePoseRegenRate;
    return LAUGH_STATS.recoveryLead+this.maxPose/rate;
  }
  beginActiveLaugh(){
    if(this.breakLaugh||this.backThrow||this.player.health<=0)return false;
    this.laughCharges=0;this.talentLaughReadyUntil=-Infinity;
    this.breakLaugh={active:true,start:this.time,duration:this.laughRecoveryDuration,initialPose:this.player.pose};
    this.cancelAbsorption();this.cancelAttack();
    return true;
  }
  endActiveLaugh(){
    if(!this.breakLaugh?.active)return false;
    this.readyLaughTalent();
    this.breakLaugh=null;
    this.player.nextPoseRegenAt=this.time+POSE_STATS.regenDelay;
    return true;
  }
  beginBreakLaugh(){
    if(this.breakLaugh||this.player.health<=0)return;
    this.breakLaugh={start:this.time,duration:this.laughRecoveryDuration};
    this.player.pose=0;this.cancelAbsorption();this.cancelAttack();
    this.emit('breakLaughStarted',{duration:this.breakLaugh.duration});
  }
  isRaging(now=this.time){return this.player.health>0&&this.player.rageUntil>now+1e-9;}
  activeElementalUltimate(now=this.time){
    const effect=this.elementalUltimate;
    return this.player.health>0&&effect&&effect.start<=now+1e-9&&now<effect.until-1e-9?effect:null;
  }
  get earthRoll(){const effect=this.activeElementalUltimate();return effect?.id==='earth'?effect:null;}
  get electricChain(){const effect=this.activeElementalUltimate();return effect?.id==='electric'?effect:null;}
  isFistWindActive(){return this.player.health>0&&this.time<this.player.fistwindUntil-1e-9;}
  stopElectricChain(){
    if(!this.electricChain)return false;
    this.elementalUltimate=null;return true;
  }
  rootedEnemy(enemy){
    if(this.coop?.peer?.root===enemy.id)return true;
    const effect=this.elementalUltimate;
    return effect?.id==='wood'&&effect.target===enemy&&this.time<=effect.until+1e-9;
  }
  rainAt(point,now=this.time){
    const other=this.coop?.rain;
    if(other&&Math.hypot(point.x-other.x,point.z-other.z)<=other.stats.radius)return other;
    const rain=this.elementalUltimate;
    return rain?.id==='rain'&&now>=rain.start-1e-9&&now<=rain.until+1e-9&&
      Math.hypot(point.x-rain.x,point.z-rain.z)<=rain.stats.radius+1e-9?rain:null;
  }
  quenchRain(pose){
    const local=this.activeElementalUltimate();
    const rain=local?.id==='rain'?local:this.coop?.rain;
    if(!rain)return;
    if(this.rainAt(pose)&&this.player.effects.has('burn')){
      this.player.effects.remove('burn');this.emit('statusRemoved',{status:'burn'});
    }
    for(const enemy of this.enemies){
      if(this.rainAt(enemy))enemy.effects.remove('burn');
      const aura=enemy.activeAura;
      if(!aura||!(aura.hit?.element==='fire'||aura.hit?.fire))continue;
      const distance=Math.hypot(enemy.x-rain.x,enemy.z-rain.z);
      if(distance-rain.stats.radius>aura.outerRadius||distance+rain.stats.radius<aura.innerRadius)continue;
      enemy.activeAura=null;enemy.nextAuraAt=this.enemyTime+aura.cooldown;this.emit('enemyAuraEnded',{enemy});
    }
  }
  get rainZone(){
    const effect=this.activeElementalUltimate();
    return effect?.id==='rain'?{x:effect.x,z:effect.z,radius:effect.stats.radius,
      until:this.enemyTime+(effect.until-this.time)*(this.worldTimeScale??1)}:null;
  }
  enemyAttackRate(enemy){return this.rootedEnemy(enemy)?1-ELEMENTAL_ULTIMATES.wood.slow:1;}
  enemyMovementRate(enemy){
    if(this.rootedEnemy(enemy))return 0;
    if(this.coop?.peer?.chain?.includes(enemy.id))return 1-ELEMENTAL_ULTIMATES.electric.slow;
    const chain=this.electricChain;
    return 1-(chain?.links.includes(enemy)?chain.stats.slow:this.rainAt(enemy)?.stats.slow??0);
  }
  hasSuperArmor(now=this.time){return this.isRaging(now);}
  get goldenGuardResistance(){
    return this.player.health>this.maxHealth*GOLDEN_GUARD.healthThreshold?GOLDEN_GUARD.physicalPerLevel*(this.passives?.golden??0):0;
  }
  skillStatsFor(id){
    const stats=equipmentSkillStats(this.resolvedSkills?.[id]);
    if(stats?.energyCost)stats.energyCost=roundDamage(stats.energyCost*this.talent('skillCost'));
    return stats;
  }
  get skillStats(){return this.skillStatsFor(this.loadout.skill);}
  get attackRangeMultiplier(){return this.player.health>0&&this.time<this.player.longarmUntil?1+this.skillStatsFor('longarm').rangeBonus+(this.gear.range??0)+.03*(this.passives?.reach??0):1+(this.gear.range??0)+.03*(this.passives?.reach??0);}
  applyPlayerStatus(effect){
    if(this.earthRoll||effect?.type==='burn'&&this.activeElementalUltimate()?.id==='water')return;
    if(this.player.health>0&&effect&&this.player.effects.apply(effect,this.time))this.emit('statusApplied',{status:effect.type});
  }
  extinguishByDodge(name){if(name==='DodgeRoll'&&this.player.effects.has('burn')){this.player.effects.remove('burn');this.emit('statusRemoved',{status:'burn'});}}
  changeOathAttack(delta){
    if(!this.runTalents?.oath)return;
    const before=this.player.attackPower;
    this.player.attackPower=Math.max(1,roundDamage(before+delta));
    this.eventStats.attack=roundDamage((this.eventStats.attack??0)+this.player.attackPower-before);
  }
  healSpring(){
    const r=this.springRecovery,p=this.player;
    if(!r||p.health<=0)return;
    const due=roundDamage(r.loss*Math.min(1,(this.time-r.start)/20));
    p.health=Math.min(this.maxHealth,roundDamage(p.health+due-r.restored));
    r.restored=due;
    if(this.time-r.start>=20)this.springRecovery=null;
  }
  absorbPlayerDamage(damage,enemyAttack=false,element='normal'){
    const p=this.player,before=p.health,absorbed=Math.min(p.shield??0,damage);
    p.shield=Math.max(0,(p.shield??0)-absorbed);
    const healthDamage=(damage-absorbed)*(this.talentFirstDamage?this.talent('firstDamage'):1);
    p.health=roundDamage(Math.max(0,p.health-healthDamage));
    if(enemyAttack&&damage>0){
      this.changeOathAttack(-1);
      if(this.runTalents?.spring)this.springRecovery=before>p.health?{loss:before-p.health,restored:0,start:this.time}:null;
    }
    if(enemyAttack&&damage>0&&this.passives?.raiderReprisal)this.raiderReprisal=1;
    if(p.health<before){
      this.talentFirstDamage=false;
      p.lastHealthLossAt=this.time;
      if(enemyAttack)this.tookEnemyHealthDamage=true;
      if(enemyAttack&&this.passives?.shellThorns&&this.enemy.damageable){
        this.damageEnemy(this.enemy,(before-p.health)*GEAR.thorns*this.passives.shellThorns,{label:'荆棘',impactLevel:0,source:'thorns',credited:false});
      }
    }
  }
  get canAbsorbGold(){
    const p=this.player;
    return p.health>0&&!this.breakLaugh&&!this.backThrow&&!this.absorption&&
      p.counterReady&&!this.counterCharge&&this.time<p.counterUntil-1e-9;
  }
  get skillCooldownRemaining(){return Math.max(0,(this.player.skillReadyAt??0)-this.time);}
  get canUseSkill(){
    const p=this.player,id=this.loadout.skill,stats=this.skillStats;
    if(this.loadout.scales?.[id]===0||!stats||this.skillCooldownRemaining>0||p.health<=0||this.breakLaugh||this.backThrow||this.absorption)return false;
    const cost=(stats.energyCost??0);
    if(id==='drain')return this.time>=p.drainUntil&&p.health>this.maxHealth*stats.healthRatio;
    if(p.energy<cost)return false;
    if(id==='focus')return !this.counterCharge&&(!p.counterReady||this.time>=p.counterUntil-1e-9);
    if(id==='shield')return p.shield<stats.shield;
    if(stats.allyDamageBonus!==undefined)return !p.effects.has('lanternChant');
    return id==='longarm'&&this.time>=p.longarmUntil;
  }
  beginSkill(){
    if(!this.canUseSkill)return false;
    const p=this.player,id=this.loadout.skill,stats=this.skillStats;
    if(id==='drain'){
      p.health=roundDamage(p.health-this.maxHealth*stats.healthRatio);
      p.lastHealthLossAt=this.time;p.drainUntil=this.time+stats.duration;p.nextDrainTick=this.time+stats.tick;
    }else{
      p.energy-=(stats.energyCost??0);
      if(id==='focus'){
        p.counterReady=true;p.counterUntil=this.time+(GUARD_STATS.counterDuration+(this.passives?.goldDuration??0))*(this.loadout.scales?.[id]??1);
      }else if(id==='shield')p.shield=stats.shield;
      else if(stats.allyDamageBonus!==undefined){
        const effect={amount:stats.allyDamageBonus,duration:stats.duration,group:'lantern-chant'};
        p.effects.apply({...effect,type:'lanternChant'},this.time);
        for(const ally of this.allies??[])if(ally.alive)ally.applyEffect({...effect,type:'damageIncrease'},this.time);
      }
      else p.longarmUntil=this.time+stats.duration;
    }
    p.skillReadyAt=this.time+(stats.cooldown??SKILL_COOLDOWN);
    this.emit('skillStarted',{id,duration:stats.duration});return true;
  }
  ultimateTarget(pose,lockedTarget,range=Infinity,visited){
    if(lockedTarget?.alive&&this.enemies.includes(lockedTarget))
      return lockedTarget.damageable&&Math.hypot(lockedTarget.x-pose.x,lockedTarget.z-pose.z)<=range?lockedTarget:null;
    let target,best=range;
    for(const enemy of this.enemies){
      if(!enemy.damageable||visited?.has(enemy))continue;
      const distance=Math.hypot(enemy.x-pose.x,enemy.z-pose.z);
      if(distance<=best&&(!target||distance<best)){target=enemy;best=distance;}
    }
    return target;
  }
  get ultimateCostMultiplier(){return this.talent('skillCost')*(this.loadout.emptyCells>=10?this.talent('emptyBoard'):1);}
  get ultimateCost(){
    const id=this.loadout.ultimate;
    return roundDamage((ELEMENTAL_ULTIMATES[id]?.energyCost??(id==='rage'?RAGE_STATS.energyCost:FISTWIND_ENERGY_COST))*this.ultimateCostMultiplier);
  }
  get canUseUltimate(){
    const p=this.player,id=this.loadout.ultimate,elemental=ELEMENTAL_ULTIMATES[id];
    if(id==='electric'&&this.electricChain)return true;
    if(!elemental&&id!=='rage'&&id!=='fistwind')return false;
    if(id==='electric'&&p.energy+1e-9<elemental.energyPerTick*this.ultimateCostMultiplier)return false;
    if(p.health<=0||this.breakLaugh||this.backThrow||this.absorption||
      this.isRaging()||this.time<p.fistwindUntil||this.activeElementalUltimate()||p.energy<this.ultimateCost)return false;
    return (id!=='wood'&&id!=='thunder')||this.enemies.some(enemy=>enemy.damageable);
  }
  beginUltimate(pose={x:0,z:0,heading:0},lockedTarget){
    if(!this.canUseUltimate)return false;
    const p=this.player,id=this.loadout.ultimate,elemental=ELEMENTAL_ULTIMATES[id];
    if(id==='electric'&&this.stopElectricChain())return true;
    let target;
    if(id==='wood'||id==='thunder'){
      target=(lockedTarget?.damageable&&this.enemies.includes(lockedTarget)?lockedTarget:null)??this.ultimateTarget(pose);
      if(!target)return false;
    }
    const costMultiplier=this.ultimateCostMultiplier,cost=this.ultimateCost;
    p.energy-=cost;
    if(id==='rage'){
      p.rageUntil=this.time+RAGE_STATS.duration;
      p.pose=Math.max(1,p.pose);
      this.emit('rageStarted',{duration:RAGE_STATS.duration});
    }else if(id==='fistwind'){
      p.fistwindUntil=this.time+FISTWIND_STATS.duration;
      this.emit('fistwindStarted',{duration:FISTWIND_STATS.duration});
    }else{
      const stats={...elemental};
      if(id==='electric')stats.energyPerTick*=costMultiplier;
      const duration=id==='thunder'?stats.firstStrike+stats.tick*(stats.multipliers.length-1):id==='electric'?Infinity:stats.duration;
      this.elementalUltimate={id,stats,start:this.time,until:this.time+duration,nextTick:this.time+(stats.firstStrike??stats.tick??Infinity),target,
        x:pose.x,z:pose.z,...(id==='earth'?{vx:0,vz:0,distanceSinceImpact:0}:{})};
      if(id==='metal')this.resolveMetalUltimate(pose,stats);
      if(id==='rain'){
        const aimed=lockedTarget?.alive&&this.enemies.includes(lockedTarget);
        const dx=aimed?lockedTarget.x-pose.x:Math.sin(pose.heading??0)*stats.forwardRange;
        const dz=aimed?lockedTarget.z-pose.z:Math.cos(pose.heading??0)*stats.forwardRange;
        const scale=aimed?Math.min(1,stats.aimRange/(Math.hypot(dx,dz)||1)):1;
        this.elementalUltimate.x+=dx*scale;this.elementalUltimate.z+=dz*scale;
        this.quenchRain(pose);
      }
      if(id==='thunder')this.elementalUltimate.strikes=0;
      if(id==='electric')Object.assign(this.elementalUltimate,{links:[],primary:null,linkedAt:null});
      if(id==='water'){
        if(p.effects.has('burn'))this.emit('statusRemoved',{status:'burn'});
        p.effects.remove('burn');
      }
      this.emit('elementalUltimateStarted',{id,name:stats.name,duration});
    }
    return true;
  }
  beginRage(){return this.beginUltimate();}
  stunEnemy(enemy,duration){
    if(enemy.field||!enemy.alive||enemy.surge?.transition)return;
    this.coop?.notify('stun',enemy,{duration});
    if(enemy.state==='transition'&&!enemy.transitionHit)enemy.pendingPhase=enemy.transitionTo;
    if(enemy.state==='rising'){
      enemy.throwVisual=null;
      enemy.backThrowImmuneUntil=this.time+BACK_THROW.regrabProtection;
    }
    enemy.circuit?.onStun(this.enemyTime,enemy.health);
    enemy.state='dazed';enemy.elapsed=0;enemy.dazeUntil=Math.max(enemy.dazeUntil,this.enemyTime+duration);
    enemy.move=null;enemy.sequence=null;enemy.comboQueue=null;enemy.plannedMove=null;enemy.counterPending=null;
    enemy.repeatQueued=null;enemy.repeatRemaining=0;enemy.linkRecovery=false;
    enemy.extracting=false;enemy.swordAnchor=null;enemy.moving=false;enemy.superArmor=false;
    enemy.knockX=enemy.knockZ=enemy.turnVelocity=0;
  }
  resolveMetalUltimate(pose,stats){
    const damageType=COMBAT_DAMAGE_TYPES.metal;
    const damage=this.playerDamage(stats.multiplier+this.runGold*stats.multiplierPerGold,damageType);
    if(this.debugHitboxes)this.emit('debugHitbox',{owner:'player',x:pose.x,z:pose.z,heading:pose.heading,
      range:stats.radius,radial:true,yMin:0,yMax:3});
    for(const enemy of this.enemies){
      if(!enemy.damageable||Math.hypot(enemy.x-pose.x,enemy.z-pose.z)>stats.radius+1e-9)continue;
      const rising=enemy.state==='rising';
      this.damageEnemy(enemy,damage,{...damageType,label:stats.name,impactLevel:0,origin:pose,source:'ultimate'});
      if(!rising)this.stunEnemy(enemy,stats.stun+this.runGold*stats.stunPerGold);
    }
  }
  moveEarthRoll(position,direction,dt,boundary,onTravel){
    const roll=this.earthRoll;
    if(!roll)return;
    if(boundary){
      const distance=Math.hypot(position.x,position.z),limit=boundary(position.x,position.z)-roll.stats.radius;
      if(distance>limit){position.x*=limit/distance;position.z*=limit/distance;}
    }
    const colliders=this.movementObstacles.filter(actor=>actor.health>0&&!['thrown','down'].includes(actor.state));
    advanceEarthRoll(roll,position,direction,Math.min(dt,roll.until-this.time),colliders,{
      boundary,onTravel:(dx,dz)=>{
        roll.distanceSinceImpact+=Math.hypot(dx,dz);
        onTravel?.(dx,dz);
      },onContact:actor=>{
        const multiplier=roll.stats.baseMultiplier+roll.stats.multiplierPerMeter*roll.distanceSinceImpact;
        roll.distanceSinceImpact=0;
        if(!this.enemies.includes(actor))return 0;
        if(actor.damageable){
          const damageType=COMBAT_DAMAGE_TYPES.earth;
          const damage=this.playerDamage(multiplier,damageType);
          this.damageEnemy(actor,damage,{...damageType,label:roll.stats.name,impactLevel:0,origin:position,source:'ultimate'});
        }
        return roll.stats.enemyReboundSpeed;
      },
    });
  }
  updateElementalUltimate(pose){
    const effect=this.elementalUltimate,p=this.player;
    if(!effect)return;
    if(p.health<=0){this.elementalUltimate=null;return;}
    const {stats,target}=effect;
    let chainTarget;
    if(effect.id==='electric'){
      if(p.energy+1e-9<stats.energyPerTick){this.stopElectricChain();return;}
      chainTarget=this.ultimateTarget(pose,pose.lockedTarget,stats.reach)??null;
      if(chainTarget!==effect.primary){
        effect.links=[];effect.primary=null;effect.linkedAt=null;
      }
    }
    while(effect.nextTick<=Math.min(this.time,effect.until)+1e-9){
      const tickAt=effect.nextTick;
      effect.nextTick+=stats.tick;
      if(effect.id==='water'){
        p.shield=roundDamage(p.shield+stats.shield);
        p.pose=roundDamage(Math.min(this.maxPose,p.pose+stats.poseRegen));
        if(this.breakLaugh)this.breakLaugh.initialPose=(this.breakLaugh.initialPose??0)+stats.poseRegen;
      }else if(effect.id==='wood'&&target.alive){
        const drained=this.damageEnemy(target,stats.drain*this.encounterDamageMultiplier,{...COMBAT_DAMAGE_TYPES.wood,label:stats.name,impactLevel:0,origin:effect,source:'siphon',ignoreReduction:true});
        p.health=roundDamage(Math.min(this.maxHealth,p.health+drained));
      }else if(effect.id==='rain'){
        const damageType=COMBAT_DAMAGE_TYPES.rain,damage=this.playerDamage(stats.multiplier,damageType);
        for(const enemy of this.enemies)if(enemy.damageable&&Math.hypot(enemy.x-effect.x,enemy.z-effect.z)<=stats.radius)
          this.damageEnemy(enemy,damage,{...damageType,label:stats.name,impactLevel:0,origin:effect,source:'ultimate'});
      }else if(effect.id==='thunder'&&target.alive){
        const multiplier=stats.multipliers[effect.strikes++];
        this.emit('elementalLightning',{strike:effect.strikes,x:target.x,z:target.z,height:target.bodyHeight});
        if(target.damageable){
          const damageType=COMBAT_DAMAGE_TYPES.thunder;
          this.damageEnemy(target,this.playerDamage(multiplier,damageType),{...damageType,label:stats.name,impactLevel:0,origin:target,attackStart:effect,source:'ultimate'});
          this.stunEnemy(target,stats.stun);
        }
      }else if(effect.id==='electric'){
        this.tickElectricChain(effect,pose,chainTarget,tickAt);
        if(p.energy+1e-9<stats.energyPerTick){this.stopElectricChain();return;}
      }
    }
    if(this.time>=effect.until-1e-9||target&&!target.alive){
      this.elementalUltimate=null;
      if(effect.id==='earth'){
        this.earthExit={stats,vx:effect.vx,vz:effect.vz,elapsed:0};
        this.emit('earthRollEnded');
      }
    }
  }
  tickElectricChain(effect,pose,target,tickAt){
    const {stats}=effect;
    effect.links=[];
    if(this.player.energy+1e-9<stats.energyPerTick)return;
    if(!target)return;
    if(target!==effect.primary){
      effect.primary=target;
      effect.linkedAt=tickAt;
      this.emit('electricLinked');
    }
    const stage=electricChainStage(stats,tickAt-effect.linkedAt);
    this.player.energy=roundDamage(Math.max(0,this.player.energy-stats.energyPerTick));
    if(this.absorption)this.absorption.baseEnergy-=stats.energyPerTick;
    const visited=new Set();
    const damageType=COMBAT_DAMAGE_TYPES.electric;
    let damage=this.playerDamage(stats.multiplier*stats.rampMultipliers[stage],damageType),from=pose;
    while(target){
      visited.add(target);
      effect.links.push(target);
      this.damageEnemy(target,damage,{...damageType,label:stats.name,impactLevel:0,origin:from,source:'ultimate'});
      from=target;target=this.ultimateTarget(from,null,stats.jumpReach,visited);
      damage*=stats.jumpMultiplier;
    }
  }
  applyFistWind(shot){
    const {pose,volume,range,halfAngle,damage}=shot;
    const reaches=(target,height)=>overlapsHeight(volume,target,height)&&
      inAttackArea(pose,pose.heading,target,range,halfAngle,target.radius);
    this.emit('windShot',{...pose,range,hand:shot.hand});
    for(const valve of this.coolingValves)if(valve.health>0&&reaches(valve,valve.bodyHeight))damageCoolingValve(this,valve,damage);
    for(const enemy of this.enemies){
      if(!enemy.damageable||!reaches(enemy,enemy.bodyHeight))continue;
      const resistance=currentImpactResistance(enemy);
      this.damageEnemy(enemy,damage,{...COMBAT_DAMAGE_TYPES.fistWind,label:'拳风',impactLevel:0,origin:pose,source:'fistwind'});
      if(!enemy.alive||enemy.stats?.permanentSuperArmor||['dazed','knockback','rising'].includes(enemy.state)||this.rootedEnemy(enemy))continue;
      const push=PLAYER_STATS.radius*2*FISTWIND_STATS.pushBodyFraction*Math.max(0,1-resistance/FISTWIND_STATS.pushResistanceLimit);
      if(push<=0)continue;
      const direction=Math.atan2(enemy.x-pose.x,enemy.z-pose.z);
      const target={x:enemy.x+Math.sin(direction)*push,z:enemy.z+Math.cos(direction)*push};
      const obstacles=this.movementObstacles.filter(actor=>actor!==enemy);
      const result=moveActorMotion(enemy,target,obstacles,enemy.radius);
      if(Math.hypot(result.x-enemy.x,result.z-enemy.z)<=push+1e-8){enemy.x=result.x;enemy.z=result.z;}
    }
  }
  expireRage() {
    if(this.player.rageUntil&&this.time>=this.player.rageUntil-1e-9){this.player.rageUntil=0;this.emit('rageEnded');return true;}
    return false;
  }
  clearCounter(){this.counterCharge=null;this.player.counterReady=false;this.player.counterUntil=0;}
  expireCounter(now=this.time) {
    if(!this.counterCharge&&this.player.counterReady&&now>=this.player.counterUntil-1e-9)this.clearCounter();
  }
  beginAbsorption() {
    this.expireCounter();
    if(!this.canAbsorbGold)return false;
    this.absorption={start:this.time,baseEnergy:this.player.energy,gain:ENERGY_STATS.gain*this.energyGainMultiplier,fullEnergy:this.player.energy>=ENERGY_STATS.max};
    this.emit('energyAbsorbing');return true;
  }
  cancelAbsorption() {
    if(!this.absorption)return;
    this.creditAbsorption();this.absorption=null;this.clearCounter();this.emit('energyInterrupted');
  }
  creditAbsorption(){
    const a=this.absorption;if(!a||this.player.health<=0)return;
    const progress=clamp((this.time-a.start-ENERGY_STATS.raiseEnd)/(ENERGY_STATS.rainEnd-ENERGY_STATS.raiseEnd),0,1);
    const total=a.gain*progress;
    this.player.energy=Math.min(ENERGY_STATS.max,a.baseEnergy+total);
  }
  healRageHit(damage) {
    if(damage<=0||!this.isRaging())return;
    const before=this.player.health;
    this.player.health=roundDamage(Math.min(this.maxHealth,before+this.maxHealth*RAGE_STATS.onHitHealRatio));
    this.emit('rageHealed',{healed:roundDamage(this.player.health-before)});
  }
  get invigorated(){return this.player.health>0&&this.time-(this.player.lastHealthLossAt??0)>=10;}
  get glassCannonDamage(){return Math.max(1,this.player.effects.value('glassCannon'));}
  get encounterDamageMultiplier(){return (this.player.eventDamageMultiplier??1)*this.glassCannonDamage;}
  get energyTalentMultiplier(){return energyDamageMultiplier(this.player.energy)**(this.runTalents?.energyEdge??0);}
  playerDamage(multiplier,{delivery,element}=COMBAT_DAMAGE_TYPES.punch){
    const ranged=delivery==='ranged'?1+.15*(this.passives?.marksman??0):1;
    const elemental=element==='normal'?1:elementalFuryMultiplier(this.passives);
    return motionDamage(this.player,multiplier,this.encounterDamageMultiplier*this.energyTalentMultiplier*(1+this.player.effects.value('lanternChant'))*ranged*elemental*
      (this.invigorated?1+.075*(this.passives?.vigor??0):1)*(this.player.health<this.maxHealth*.2?1+.15*(this.passives?.comeback??0):1));
  }
  playerResistanceMultiplier(type,time=this.time){
    const p=this.player;
    let remaining=resistanceMultiplier(p.resistances[type])*resistanceMultiplier(this.gear.resistances[type]);
    if(type==='normal')remaining*=resistanceMultiplier(this.goldenGuardResistance);
    for(const effect of p.effects.entries.values()){
      if(effect.type==='resistance'&&effect.element===type&&time<effect.until-1e-9)
        remaining*=resistanceMultiplier(effect.amount);
    }
    return Math.max(remaining,resistanceMultiplier(Math.min(99.99,ELEMENTAL_DAMAGE.playerResistanceCap)));
  }
  playerHitResistance({element,delivery},time=this.time){
    const talent=element==='normal'?this.talent('physical'):this.player.shield>0?this.talent('shield'):1;
    return exposure(this.ascension,this.player.pose,this.maxPose)*this.playerResistanceMultiplier(element,time)*this.playerResistanceMultiplier(delivery,time)*talent*(this.potionCapacity>0&&this.player.potions===this.potionCapacity?this.talent('fullFlasks'):1);
  }
  damageEnemy(enemy,damage,{label,impactLevel,origin,attackName,source='attack',strong=impactLevel>=2,credited=true,ignoreReduction=false,delivery='melee',element='normal',attackStart=origin,punch=false}){
    if(enemy.field||enemy.surge&&!enemy.damageable)return 0;
    const before=enemy.health;
    // Circuit armour also attenuates siphons that bypass move-specific protection.
    const rain=this.rainAt(enemy);
    const reduction=(enemy.powered ? .1 : 1)*(ignoreReduction?1:enemy.damageTakenMultiplier??1);
    const parts=credited&&source!=='reflectedProjectile'?playerDamageComponents(damage,element,this.passives):[{element,amount:damage}];
    const hitState=credited&&this.runTalents&&this.runTalents.threeBeat?this.talentStateFor(enemy):null;
    const activeBeat=hitState&&this.time<hitState.beatUntil;
    const parryStrike=credited&&delivery==='melee'&&this.time<this.talentParryUntil;
    let talentDamage=1;
    if(credited){
      talentDamage=this.talent('damage')*this.talent(delivery==='ranged'?'ranged':'melee');
      if(this.time<this.talentDodgeUntil)talentDamage*=this.talent('dodge');
      if(this.player.health<this.maxHealth*.3)talentDamage*=this.talent('lowHealth');
      if(this.defeated>0)talentDamage*=this.talent('kill');
      if(!this.player.potions)talentDamage*=this.talent('emptyFlasks');
      if(before>enemy.maxHealth*.6)talentDamage*=this.talent('freshTarget');
      if(['knockback','dazed','down','rising'].includes(enemy.state))talentDamage*=this.talent('punishRise');
      if(this.simpleBoardActive)talentDamage*=1.08**(this.runTalents?.simpleBoard??0);
      if(parryStrike)talentDamage*=this.talent('parryStrike');
      if(delivery==='ranged'&&activeBeat&&hitState.beats>=3)talentDamage*=this.talent('threeBeat');
      if(delivery==='ranged'&&attackStart&&Math.hypot(enemy.x-attackStart.x,enemy.z-attackStart.z)>=4)
        talentDamage*=this.talent('distance');
      if(this.passives?.stoneForce&&delivery==='melee')talentDamage*=1+(GEAR.stoneDamage-1)*this.passives.stoneForce;
      if(this.passives?.raiderReprisal)talentDamage*=1+(this.raiderReprisal-1)*this.passives.raiderReprisal;
    }
    if(credited&&damage>0&&before>0&&this.passives?.scytheExecution&&before<enemy.maxHealth*GEAR.scytheThreshold)
      parts.push({element:'electric',amount:damage*GEAR.scytheDamage*this.passives.scytheExecution});
    const components=parts.map(({element,amount})=>({
      element,damage:amount*talentDamage*(credited&&element!=='normal'?this.talent('elemental'):1)*
        rainDamageMultiplier(rain,element)*damageResistanceMultiplier(enemy.resistances,element,delivery)*reduction,
    }));
    damage=roundDamage(components.reduce((sum,part)=>sum+part.damage,0));
    const sealed=this.guide?.waitingForAttack&&enemy===this.enemy;
    if(sealed&&damage>0){
      // Split after defenses. The breaking hit still only deals 30% to the body.
      this.guide.hitShell(damage);
      damage=roundDamage(damage*.3);
      for(const part of components)part.damage*=.3;
    }
    if(enemy.surge){
      const original=damage;
      damage=enemy.surge.cap(this,enemy,damage,source,attackName??label,origin,impactLevel);
      if(!damage)return 0;
      for(const part of components)part.damage*=damage/original;
    }
    if(damage>0&&before>0&&credited&&punch&&this.passives?.raiderReprisal)this.raiderReprisal=Math.min(GEAR.raiderComboCap,this.raiderReprisal*GEAR.raiderComboStep);
    if(credited&&damage>0&&before>0){
      this.changeOathAttack(.3);
      if(parryStrike)this.talentParryUntil=-Infinity;
      if(hitState){
        if(delivery==='melee'){hitState.beats=Math.min(3,(activeBeat?hitState.beats:0)+1);hitState.beatUntil=this.time+10;}
        else hitState.beats=0;
      }
    }
    if(source==='melee'&&damage>0&&enemy.health>0&&this.player.health>0){
      const boosted=punch&&this.laughCharges>0&&this.time<this.talentLaughReadyUntil&&!this.attack?.laughUsed;
      const gain=2*this.energyGainMultiplier+(boosted?10*this.runTalents.laughEnergy:0);
      if(boosted){this.laughCharges--;if(this.attack)this.attack.laughUsed=true;}
      this.player.energy=Math.min(ENERGY_STATS.max,this.player.energy+gain);if(this.absorption)this.absorption.baseEnergy+=gain;}
    if(damage>0)enemy.lastDamageAt=this.enemyTime;
    enemy.health=roundDamage(Math.max(0,enemy.health-damage));enemy.flash=.16;if(credited)this.healRageHit(damage);
    const level=origin?.ignoreImpactResistance?impactLevel:effectiveImpactLevel(enemy,impactLevel),impact=IMPACT_LEVELS[level];
    const impacted=!sealed&&this.impactEnemy(impactLevel,origin,source,enemy);
    this.emit(credited?'enemyHit':'environmentDamage',{enemy,damage,source,ultimateId:source==='ultimate'?this.elementalUltimate?.id:undefined,attackName,label,delivery,element,components,impactLevel:level,dazed:impacted&&Boolean(impact.daze),dazeDuration:impact.daze??0,x:enemy.x,z:enemy.z,strong:strong&&level>=2});
    const replica=this.coop&&!this.coop.host;
    if(source!=='environment'&&damage>0&&before>0)this.coop?.hit(enemy,damage,impactLevel,origin,source);
    if(!replica&&before>0&&!enemy.health){
      if(!this.backThrow||enemy!==this.backThrow.target){enemy.state='dead';enemy.elapsed=0;}
      enemy.dazeUntil=0;enemy.knockX=0;enemy.knockZ=0;this.defeated++;this.emit('enemyDefeated');
    }else if(!sealed&&!replica&&enemy.health>0)enemy.onDamaged(this,source);
    const dealt=roundDamage(before-enemy.health);
    if(replica)enemy.health=before;
    if(credited&&dealt>0&&this.passives?.cinderFeed){
      const fireDamage=components.filter(part=>part.element==='fire').reduce((sum,part)=>sum+part.damage,0);
      const gain=Math.min(ENERGY_STATS.max-this.player.energy,fireDamage*GEAR.cinderEnergy*this.passives.cinderFeed*Math.min(1,dealt/damage));
      this.player.energy+=gain;if(this.absorption)this.absorption.baseEnergy+=gain;
    }
    if(credited&&delivery==='ranged'&&dealt>0&&this.passives?.spitterSplash){
      for(const other of this.enemies){
        if(other===enemy||!other.damageable||Math.hypot(enemy.x-other.x,enemy.z-other.z)>GEAR.spitterSplashRange)continue;
        for(const part of components){
          if(part.damage<=0||!other.damageable)continue;
          this.damageEnemy(other,dealt*GEAR.spitterSplash*this.passives.spitterSplash*part.damage/damage,{label:'散矢',impactLevel:0,delivery:'ranged',element:part.element,source:'spitterSplash',credited:false});
        }
      }
    }
    return dealt;
  }
  backThrowTarget(pose) {
    if(this.guide?.waitingForAttack||this.backThrow||this.breakLaugh||this.player.health<=0)return undefined;
    return this.enemies.find(enemy=>!enemy.remoteThrow&&!this.rootedEnemy(enemy)&&canBackThrow(pose,enemy,this.time));
  }
  beginBackThrow(pose,onReady) {
    const target=this.backThrowTarget(pose);if(!target)return false;
    const start=()=>{
      if(this.backThrowTarget(pose)!==target||onReady?.()===false)return false;
      this.startBackThrow(pose,target);
      return true;
    };
    if(this.coop&&!this.coop.host)return this.coop.requestThrow(target,pose,start);
    return start();
  }
  startBackThrow(pose,target) {
    this.focusEnemy(target);
    const e=this.enemy;
    this.cancelAttack();this.cancelAbsorption();this.clearCounter();
    this.backThrow={target:e,elapsed:0,origin:{x:pose.x,z:pose.z},targetOrigin:{x:e.x,z:e.z},heading:e.heading,targetScale:e.stats.visualScale??1,carryProfile:this.professionId==='rain'?RAIN_BACK_THROW_CARRY:undefined};
    e.state='thrown';e.elapsed=0;e.sequence=null;e.move=null;e.moving=false;e.superArmor=false;e.knockX=0;e.knockZ=0;e.dazeUntil=0;e.turnVelocity=0;
    this.backThrow.sample=sampleBackThrow(this.backThrow,0);e.throwVisual=this.backThrow.sample.enemy;
    this.emit('backThrowStarted');
  }
  cancelBackThrow() {
    if(!this.backThrow)return;
    const e=this.backThrow.target;this.coop?.notify('release',e);this.backThrow=null;e.throwVisual=null;e.knockX=0;e.knockZ=0;
    e.state=e.health>0?'idle':'dead';e.elapsed=0;
  }
  updateBackThrow(dt) {
    const t=this.backThrow;if(!t)return;const e=t.target;
    t.elapsed=Math.min(BACK_THROW.duration,t.elapsed+dt);t.sample=sampleBackThrow(t,t.elapsed);
    const pose=t.sample.enemy;
    if(!t.recoveryStarted){e.x=pose.x;e.z=pose.z;e.heading=pose.heading;e.throwVisual=pose;}
    if(!t.impacted&&t.elapsed>=BACK_THROW.impact-1e-9){
      t.impacted=true;e.state='down';e.elapsed=0;
      this.damageEnemy(e,this.playerDamage(BACK_THROW.motionMultiplier*(1+.225*(this.passives?.sumo??0))),{...COMBAT_DAMAGE_TYPES.backThrow,attackName:'BackThrow',label:'过肩背摔 · 坐砸',impactLevel:3,origin:this.backThrow.sample.hero});
    }
    if(!t.recoveryStarted&&t.elapsed>=BACK_THROW.flipStart-1e-9){
      t.recoveryStarted=true;const total=throwRecovery(e);
      const start=this.enemyTime-(t.elapsed-BACK_THROW.flipStart)*(this.worldTimeScale??1);
      e.downUntil=start+total*.75;e.riseUntil=start+total;e.riseDuration=total*.25;
    }
    if(t.sample.hero.landed){
      this.coop?.notify('release',e,{down:e.downUntil-this.enemyTime,rise:e.riseUntil-this.enemyTime,duration:e.riseDuration});
      this.backThrow=null;
      if(e.health<=0){e.state='dead';e.elapsed=0;e.throwVisual=null;}
      this.emit('backThrowCompleted');
    }
  }
  impactEnemy(level,origin,source='attack',enemy=this.enemy) {
    if(enemy.invulnerable)return false;
    if(['thrown','down','rising'].includes(enemy.state))return false;
    level=origin?.ignoreImpactResistance?level:effectiveImpactLevel(enemy,level);const impact=IMPACT_LEVELS[level];
    if(enemy.stats?.permanentSuperArmor||!level||!impact||enemy.health<=0||(enemy.superArmor&&enemy.state!=='windup'))return false;
    const interruptStun=enemy.state==='windup'?enemy.move?.interruptStun??0:0;
    enemy.superArmor=false;
    enemy.counterPending=null;
    // Additional hits cannot move a dazed enemy or refresh its fixed duration.
    if(['dazed','knockback'].includes(enemy.state)&&this.enemyTime<enemy.dazeUntil&&level!==3)return false;
    enemy.elapsed=0;enemy.stun=Math.max(impact.stun,interruptStun);
    if(impact.daze) {
      const hitTime=Number.isFinite(origin.impactTime)?origin.impactTime:this.enemyTime;
      const dx=enemy.x-origin.x,dz=enemy.z-origin.z,d=Math.hypot(dx,dz);
      const nx=d>1e-5?dx/d:Math.sin(origin.heading??0),nz=d>1e-5?dz/d:Math.cos(origin.heading??0);
      enemy.circuit?.onStun(hitTime,enemy.health);
      enemy.state='knockback';enemy.knockStart=hitTime;enemy.knockUntil=hitTime+impact.knockDuration;
      enemy.knockOrigin={x:enemy.x,z:enemy.z};enemy.knockTarget={x:enemy.x+nx*impact.knockback,z:enemy.z+nz*impact.knockback};
      enemy.dazeUntil=enemy.knockUntil+impact.daze;
      enemy.knockX=0;enemy.knockZ=0;
    } else {
      const dx=enemy.x-origin.x,dz=enemy.z-origin.z,d=Math.hypot(dx,dz);
      const nx=d>1e-5?dx/d:Math.sin(origin.heading??0),nz=d>1e-5?dz/d:Math.cos(origin.heading??0);
      enemy.state='hurt';enemy.knockX+=nx*impact.knockback*9;enemy.knockZ+=nz*impact.knockback*9;
    }
    this.emit('enemyImpact',{level,source,dazed:Boolean(impact.daze),x:enemy.x,z:enemy.z});
    return true;
  }
  resolveAttack(clipTime,pose) {
    if(!this.enabled || !this.attack || this.player.health<=0)return;
    const attack=this.attack,stats=ATTACK_STATS[attack.name];
    if(attack.name==='CounterWave'&&!attack.waveReleased&&clipTime+1e-6>=stats.times[0]){attack.waveReleased=true;this.launchWave(pose);}
    for(let i=0;i<stats.times.length;i++) {
      if(clipTime+1e-6<stats.times[i] || attack.consumed.has(i))continue;
      attack.consumed.add(i); // A missed swing cannot become a delayed hit.
      const volume=attackHeight(pose,stats);
      if(this.debugHitboxes)this.emit('debugHitbox',{...volume,owner:'player',x:pose.x,z:pose.z,heading:pose.heading,range:stats.range*this.attackRangeMultiplier,halfAngle:stats.halfAngle,radial:stats.radial});
      if(stats.radial&&!pose.landed)continue;
      const swing=this.emit('playerSwing',{name:attack.name,index:i,heavy:stats.impactLevel>=2,connected:false});
      const damageType=!stats.radial&&this.isRaging()?COMBAT_DAMAGE_TYPES.ragePunch:damageTypeOf(stats);
      const damage=this.playerDamage(stats.motionMultiplier*(attack.name==='Attack1'?1+.3*(this.passives?.openingStrike??0):1),damageType);
      if(!stats.radial&&this.isFistWindActive())this.windQueue.push({at:this.time+FISTWIND_STATS.delay,pose:{...pose},volume:{...volume},range:stats.range*this.attackRangeMultiplier,halfAngle:stats.halfAngle,damage:this.playerDamage(FISTWIND_STATS.multiplier,COMBAT_DAMAGE_TYPES.fistWind),hand:attack.name==='Attack1'||attack.name==='Attack3'&&i%2===0?0:1});
      for(const valve of this.coolingValves)if(valve.health>0&&overlapsHeight(volume,valve,valve.bodyHeight)&&inAttackArea(pose,pose.heading,valve,stats.range*this.attackRangeMultiplier,stats.halfAngle,valve.radius)){swing.connected=true;damageCoolingValve(this,valve,damage);}
      for(const enemy of this.enemies){
        if(!enemy.damageable||!overlapsHeight(volume,enemy,enemy.bodyHeight))continue;
        if(!inAttackArea(pose,pose.heading,enemy,stats.range*this.attackRangeMultiplier,stats.halfAngle,enemy.contactRadius?.(pose)??enemy.radius))continue;
        swing.connected=true;
        if(this.tryEnemyParry(enemy,pose,stats,{contact:true}))return;
        this.damageEnemy(enemy,damage,{...damageType,attackName:attack.name,label:stats.label,impactLevel:stats.impactLevel,origin:pose,source:stats.radial?'slam':'melee',punch:['Attack1','Attack2','Attack3'].includes(attack.name)});
      }
    }
  }
  get currentAttackStats(){return this.attack?ATTACK_STATS[this.attack.name]:null;}
  tryEnemyParry(enemy,pose,attack,{contact=false}={}){
    const stance=enemy.move;
    if(!isDamagingMove(attack)||attack.kind==='projectile'||attack.projectile||enemy.state!=='windup'||stance?.kind!=='parry')return false;
    if(enemy.elapsed<stance.parryStart-1e-9||enemy.elapsed>stance.parryEnd+1e-9)return false;
    if(!inAttackArea(enemy,enemy.heading,pose,contact?Infinity:stance.reach,stance.halfAngle))return false;
    if(!contact&&(attack.radial||!overlapsHeight(attackHeight(enemy,stance),pose,PLAYER_STATS.bodyHeight)))return false;
    this.setEnemyCounter(enemy,pose);
    this.coop?.notify('enemyParry',enemy,{pose:{x:pose.x,z:pose.z}});
    const armored=this.hasSuperArmor();if(!armored)this.cancelAttack();
    this.emit('enemyParry',{enemy,x:enemy.x,z:enemy.z});
    this.emit('playerHit',{damage:0,armored,stun:stance.recoil,knockback:.08,x:pose.x,z:pose.z,heading:enemy.heading});
    return true;
  }
  setEnemyCounter(enemy,pose){
    const stance=enemy.move;
    enemy.counterPending=stance.counterIndex;enemy.counterTargetHeading=Math.atan2(pose.x-enemy.x,pose.z-enemy.z);enemy.parryFeedbackStart=this.enemyTime;enemy.parryFeedbackDuration=stance.feedbackDuration;enemy.parryGlowUntil=this.enemyTime+stance.feedbackDuration;
    enemy.state='recover';enemy.elapsed=0;enemy.recovery=stance.counterDelay;enemy.linkRecovery=false;
  }
  get chargedOrbElement(){return this.profession?.orbElement??COMBAT_DAMAGE_TYPES.chargedOrb.element;}
  launchWave(pose){
    const damageType={...COMBAT_DAMAGE_TYPES.chargedOrb,element:this.chargedOrbElement};
    const damage=this.playerDamage(WAVE_STATS.motionMultiplier*(this.attack?.chargeMultiplier??1),damageType);
    const attackStart={x:this.counterOrbOrigin?.x??pose.x,z:this.counterOrbOrigin?.z??pose.z};
    const wave={attackStart,...attackHeight(pose,WAVE_STATS),...damageType,id:++this.nextWaveId,x:this.counterOrbOrigin?.x??pose.x,z:this.counterOrbOrigin?.z??pose.z,visualY:this.counterOrbOrigin?.y,heading:pose.heading,travel:0,range:WAVE_STATS.range*this.attackRangeMultiplier,damage};this.waves.push(wave);this.emit('waveReleased',{...damageType,x:pose.x,z:pose.z,
      shot:{x:wave.x,z:wave.z,visualY:wave.visualY??(wave.yMin+wave.yMax)/2,element:wave.element,
        heading:wave.heading,range:wave.range,speed:WAVE_STATS.speed}});return wave;
  }
  updateWaves(dt,targets=this.enemies){
    for(const wave of this.waves){
      const startX=wave.x,startZ=wave.z,step=Math.min(wave.range-wave.travel,WAVE_STATS.speed*dt);
      wave.x+=Math.sin(wave.heading)*step;wave.z+=Math.cos(wave.heading)*step;wave.travel+=step;
      if(this.debugHitboxes)this.emit('debugHitbox',{yMin:wave.yMin,yMax:wave.yMax,owner:'player',shape:'capsule',x:startX,z:startZ,toX:wave.x,toZ:wave.z,radius:WAVE_STATS.radius});
      const dx=wave.x-startX,dz=wave.z-startZ,length2=dx*dx+dz*dz;
      const shield=targets.find(e=>e.field&&e.field.brokenAt==null);
      if(shield){
        const u=length2?clamp(((shield.x-startX)*dx+(shield.z-startZ)*dz)/length2,0,1):0;
        if(Math.hypot(shield.x-startX-dx*u,shield.z-startZ-dz*u)<1.6+WAVE_STATS.radius){
          const move={label:'领域反射',kind:'projectile',delivery:'ranged',element:'electric',motionMultiplier:2.25,poseDamage:19,impactLevel:1};
          this.enemyProjectiles.push({id:++this.nextEnemyProjectileId,owner:shield,move,heading:wave.heading+Math.PI,x:wave.x,z:wave.z,height:1,attackPower:shield.attackPower,speed:WAVE_STATS.speed,radius:WAVE_STATS.radius,range:wave.range,color:'#63cfff',travel:0});
          wave.travel=wave.range;continue;
        }
      }
      wave.valvesHit??=new Set();
      for(const valve of this.coolingValves){if(valve.health<=0||wave.valvesHit.has(valve)||!overlapsHeight(wave,valve,valve.bodyHeight))continue;const u=length2?clamp(((valve.x-startX)*dx+(valve.z-startZ)*dz)/length2,0,1):0;if(Math.hypot(valve.x-startX-dx*u,valve.z-startZ-dz*u)<=WAVE_STATS.radius+valve.radius){wave.valvesHit.add(valve);damageCoolingValve(this,valve,wave.damage);}}
      for(const enemy of targets){
        if(enemy.health<=0||['thrown','down'].includes(enemy.state)||this.time<(this.waveHitUntil.get(enemy)??-Infinity)-1e-9)continue;
        if(!overlapsHeight(wave,enemy,enemy.bodyHeight??1.55))continue;
        const u=length2?clamp(((enemy.x-startX)*dx+(enemy.z-startZ)*dz)/length2,0,1):0;
        if(Math.hypot(enemy.x-startX-dx*u,enemy.z-startZ-dz*u)>WAVE_STATS.radius+(enemy.radius??.36))continue;
        this.waveHitUntil.set(enemy,this.time+WAVE_STATS.hitCooldown);
        this.damageEnemy(enemy,wave.damage,{...damageTypeOf(wave),label:'气功冲击波',impactLevel:WAVE_STATS.impactLevel,origin:{x:startX,z:startZ,heading:wave.heading},attackStart:wave.attackStart,source:'wave'});
      }
    }
    this.waves=this.waves.filter(wave=>wave.travel<wave.range-1e-9);
  }
  strikePlayer(pose,attack=this.enemyStats,impactLag=0,origin=this.enemy,bladeContact=false) {
    if(!isDamagingMove(attack))return;
    if(this.coop?.ai&&!bladeContact){
      this.coop.strike(this.enemy,attack,origin);
      pose=this.coop.local;
    }
    const p=this.player,e=this.enemy;
    const hitTime=this.time-Math.max(0,impactLag);
    const damageType=damageTypeOf(attack),fire=damageType.element==='fire';
    const rectangle=attack.rectangleWidth?{width:origin.width??attack.rectangleWidth,length:origin.length??attack.reach}:null;
    if(fire&&watered(this.coolingValves,pose,this.enemyTime))return;
    const elemental=this.activeElementalUltimate(hitTime)?.id;
    const volume=attackHeight(attack.absoluteHeight?{...origin,height:0}:origin,attack);
    if(this.debugHitboxes&&!attack.projectile&&!bladeContact){
      const footprint=rectangle?{shape:'rectangle',x:origin.x,z:origin.z,heading:origin.heading,...rectangle}:
        attack.capsuleRadius?forwardAttackCapsule(origin,attack):{x:origin.x,z:origin.z,heading:origin.heading,range:attack.reach,halfAngle:attack.halfAngle};
      this.emit('debugHitbox',{...volume,owner:'enemy',...footprint});
    }
    if(p.health<=0||this.backThrow||elemental==='earth'||(elemental==='water'&&fire)||hitTime<p.invulnerableUntil)return;
    const immune=pose.dodgeName ? dodgeInvulnerable(pose.dodgeName,pose.dodgeElapsed-Math.max(0,impactLag)) : pose.invulnerable;
    const dx=pose.x-origin.x,dz=pose.z-origin.z;
    const sine=Math.sin(origin.heading),cosine=Math.cos(origin.heading);
    const inRange=rectangle?
      Math.hypot(Math.max(0,Math.abs(dx*cosine-dz*sine)-rectangle.width/2),
        Math.max(0,Math.abs(dx*sine+dz*cosine)-rectangle.length/2))<=PLAYER_STATS.radius:
      attack.capsuleRadius?overlapsForwardCapsule(origin,attack,pose,PLAYER_STATS.radius):
      inAttackArea(origin,origin.heading,pose,attack.reach,attack.halfAngle,PLAYER_STATS.radius);
    const intersects=bladeContact||(inRange&&overlapsHeight(volume,pose,PLAYER_STATS.bodyHeight));
    if(immune&&pose.dodgeName&&intersects){
      if(this.runTalents?.dodge)this.talentDodgeUntil=this.time+8;
      if(this.runTalents?.dodgePose){
        const gain=5*this.runTalents.dodgePose;
        p.pose=roundDamage(Math.min(this.maxPose,p.pose+gain));
        if(this.breakLaugh)this.breakLaugh.initialPose=(this.breakLaugh.initialPose??0)+gain;
      }
    }
    if(immune || !intersects) {
      this.emit('miss');return;
    }
    let guardElapsed=(pose.guardElapsed??Infinity)-impactLag,guardScale=pose.guardPerfectScale,guardHeading=pose.heading,guardToken=pose.guardToken;
    let guardActive=pose.guarding&&guardElapsed>=-1e-8;
    const previous=pose.previousGuard;
    if(!guardActive&&previous&&impactLag>=previous.endedAgo-1e-9&&previous.elapsed-impactLag>=-1e-9){
      guardActive=true;guardElapsed=previous.elapsed-impactLag;guardScale=previous.scale;guardHeading=previous.heading;guardToken=previous.token;
    }
    const guarding=!attack.unblockable&&!this.breakLaugh&&guardActive && inAttackArea(pose,guardHeading,origin,Infinity,GUARD_STATS.halfAngle);
    const tier=guarding?guardTier(Math.max(0,guardElapsed),guardScale):null;
    // Suspend only a real, intersecting strike. Misses and i-frames already returned.
    if(tier?.name!=='perfect'&&this.guide?.deferStrike(attack,origin,damageType))return;
    this.stopElectricChain();
    p.lastAttackAt=hitTime;p.nextPoseRegenAt=hitTime+POSE_STATS.regenDelay;
    if((attack.impactLevel??1)>0)this.cancelCounterCharge();
    const poseDamage=Math.max(0,Number(attack.poseDamage)||0);
    const poseCost=roundDamage(poseDamage*(tier?.poseMultiplier??POSE_STATS.unblockedMultiplier)*(1-.08*(this.passives?.poise??0))*(guarding?this.talent('guard'):1));
    const poseFloor=this.isRaging(hitTime)?1:0;
    // The hit uses the pose value before it deals its own pose damage.
    // This per-character ratio can be changed by future buffs, independently of tiers.
    const lateRatio=Number.isFinite(p.lateGuardDamageRatio)?clamp(p.lateGuardDamageRatio,0,1):GUARD_STATS.lateDamageRatio;
    const attacker=Number.isFinite(origin.attackPower)?origin:e;
    const attackDamage=motionDamage(attacker,attack.motionMultiplier);
    const rain=this.rainAt(pose,hitTime),status=attack.statusOnHit;
    const statusOnHit=rain&&status?.type==='burn'?null:status;
    const damageTaken=this.playerHitResistance(damageType,hitTime)*rainDamageMultiplier(rain,damageType.element);
    if(!guarding&&!this.breakLaugh)p.pose=roundDamage(Math.max(poseFloor,p.pose-poseCost));
    const chipDamage=tier?.name==='late'?roundDamage(attackDamage*lateRatio*damageTaken):0;
    if(guarding) {
      p.lastGuardHit=hitTime;
      if(poseFloor || tier.minimumGuard || p.guard>=poseCost) {
        const before=p.guard;
        const returnPose=tier.name==='perfect'?5*(this.runTalents?.dodgePose??0):0;
        p.guard=roundDamage(returnPose?Math.min(this.maxPose,before+returnPose):Math.max(poseFloor,tier.minimumGuard??0,before-poseCost));
        this.absorbPlayerDamage(chipDamage,true,damageType.element);if(chipDamage>0)this.applyPlayerStatus(statusOnHit);
        const perfect=tier.name==='perfect';
        if(perfect&&attack.poolId&&e.surge)e.surge.ground(this,e,attack.poolId,pose);
        if(perfect&&attack.serial&&e.surge)e.surge.parry(this,e,attack.serial,pose);
        if(perfect&&this.passives?.mirrorReturn&&p.health>0)p.shield+=GEAR.mirrorShield*this.passives.mirrorReturn;
        if(perfect&&this.runTalents?.parryStrike)this.talentParryUntil=hitTime+5;
        const counterReady=damageType.delivery==='melee'&&(perfect||(this.ascension<2&&tier.name!=='late'));
        if(counterReady){p.counterReady=true;p.counterUntil=hitTime+GUARD_STATS.counterDuration+(this.passives?.goldDuration??0);if(perfect){this.coop?.notify('parry',e);this.impactEnemy(1,pose,'parry');}}
        const pushX=pose.x-origin.x,pushZ=pose.z-origin.z;
        const heading=Math.hypot(pushX,pushZ)>1e-6?Math.atan2(pushX,pushZ):origin.heading;
        this.emit('blocked',{...damageType,damage:chipDamage,grade:tier.name,label:tier.label,counterReady,guardToken,guardCost:returnPose?0:poseCost,poseDamage,poseMultiplier:tier.poseMultiplier,guardSpent:roundDamage(Math.max(0,before-p.guard)),x:pose.x,z:pose.z,impactLevel:attack.impactLevel??0,heading});
        if(!p.health){p.deadTime=0;p.energy=0;p.rageUntil=0;this.cancelAbsorption();this.clearCounter();this.cancelAttack();this.emit('playerDefeated');}
        return;
      }
      p.guard=0;
    }
    const damage=roundDamage((guarding?motionDamage(attacker,GUARD_STATS.breakMultiplier)*damageTaken+chipDamage:attackDamage*damageTaken)*(this.breakLaugh?LAUGH_STATS.damageMultiplier:1));
    this.absorbPlayerDamage(damage,true,damageType.element);if(damage>0)this.applyPlayerStatus(statusOnHit);
    // Residual fire must not grant immunity to the following enemy attack.
    if(!attack.ember)p.invulnerableUntil=hitTime+PLAYER_STATS.hitInvulnerability;
    this.cancelAbsorption();
    if(!p.health){this.cancelPotion('hit');p.energy=0;p.rageUntil=0;}
    if(!p.health)this.clearCounter();
    const armored=!attack.stunDuration&&(this.hasSuperArmor(hitTime)||(attack.impactLevel??1)<=(this.passives?.impactImmunity??0))&&p.health>0&&!this.breakLaugh;
    const reaction=attack.stunDuration?{impactLevel:1,stun:attack.stunDuration,knockback:0,dodgeAfter:Infinity,stunned:true}:playerImpactReaction(attack.impactLevel);
    if(!armored&&(guarding||reaction.impactLevel>0)){this.cancelAttack();this.cancelPotion('hit');}
    this.emit(guarding?'guardBroken':'playerHit',{...damageType,damage,armored,...reaction,stun:guarding?Math.max(GUARD_STATS.breakStun,reaction.stun):reaction.stun,x:pose.x,z:pose.z,heading:origin.heading});
    if(!p.health){p.deadTime=0;this.emit('playerDefeated');}
    else if(p.pose<=0&&!this.breakLaugh)this.beginBreakLaugh();
  }
  update(dt,pose,externalTimeScale=1) {
    if(this.drinking&&this.time-this.drinking.start>=2-1e-9){
      const p=this.player,before=p.health;
      const heal=this.maxHealth*this.potionHealRatio;
      p.health=roundDamage(Math.min(this.maxHealth,before+heal));
      const overflow=Math.max(0,before+heal-this.maxHealth);
      p.shield=roundDamage(p.shield+overflow*(1-this.talent('overheal')));
      this.drinking=null;this.emit('potionUsed',{healed:p.health-before,remaining:p.potions});
    }
    if(!this.enabled)return;
    dt=clamp(dt,0,.05);
    if(this.player.health>0){
     const skill=this.skillStatsFor('drain');while(this.player.nextDrainTick<=Math.min(this.time+dt,this.player.drainUntil)+1e-9){const gain=skill.energyPerSecond*skill.tick*this.energyGainMultiplier;this.player.energy=Math.min(ENERGY_STATS.max,this.player.energy+gain);if(this.absorption)this.absorption.baseEnergy+=gain;this.player.nextDrainTick+=skill.tick;}
     const due=this.windQueue.filter(w=>w.at<=this.time+dt);this.windQueue=this.windQueue.filter(w=>w.at>this.time+dt);for(const wind of due)this.applyFistWind(wind);
    }else{this.windQueue=[];this.player.fistwindUntil=0;}this.worldTimeScale=clamp(externalTimeScale,0,1);const worldDt=dt*this.worldTimeScale;this.time+=dt;this.enemyTime+=worldDt;
    this.healSpring();
    // Paired animations may suspend AI updates; timed effects still use world time.
    for(const actor of this.enemies){
      actor.effects.update(this.enemyTime);
      if(this.ascension===5&&(!actor.surge||actor.id===0)&&(this.coop?this.coop.host:this.player.health>0))regenerateEnemy(actor,this.enemyTime,worldDt);
    }
    this.quenchRain(pose);
    updateCooling(this,pose);
    this.player.effects.tick(this.time,(effect,raw)=>{
      if(effect.type!=='burn'||this.player.health<=0)return;
      const elemental=this.activeElementalUltimate(effect.nextTick-effect.tickInterval)?.id;
      if(elemental==='water'||elemental==='earth')return;
      const damageType=COMBAT_DAMAGE_TYPES.burn;
      const damage=roundDamage(raw*this.playerHitResistance(damageType,effect.nextTick-effect.tickInterval)*(this.breakLaugh?LAUGH_STATS.damageMultiplier:1));
      if(damage>0)this.stopElectricChain();
      this.absorbPlayerDamage(damage,false,damageType.element);this.emit('statusDamage',{...damageType,status:'burn',damage});
      if(this.player.health<=0){this.cancelPotion('hit');this.player.effects.clear();this.player.energy=0;this.player.rageUntil=0;this.clearCounter();this.cancelAttack();this.emit('playerDefeated');}
    });
    this.expireRage();
    this.readyLaughTalent();
    this.expireCounter();
    const p=this.player,e=this.enemy;
    if(p.health>0&&p.pose<=0&&!this.breakLaugh)this.beginBreakLaugh();
    if(!p.health&&this.coop){
      this.waves=[];this.clearUltimates();this.breakLaugh=null;this.cancelAbsorption();this.clearCounter();
    }else if(!p.health) {
      this.waves=[];this.enemyProjectiles=[];
      p.energy=0;p.rageUntil=0;this.breakLaugh=null;this.elementalUltimate=null;this.earthExit=null;this.cancelAbsorption();this.clearCounter();
      p.deadTime+=dt;
      e.elapsed+=worldDt;e.flash=Math.max(0,e.flash-worldDt);
      if(p.deadTime>=PLAYER_STATS.respawn){this.reset();this.emit('playerRespawned');}
      return;
    }
    this.updateWaves(dt);if(!this.coop||this.coop.host)updateEnemyProjectiles(this,worldDt,pose);
    this.creditAbsorption();
    if(this.absorption&&this.time>=this.absorption.start+ENERGY_STATS.duration-1e-9) {
      const before=p.health;
      const healRatio=this.absorption.fullEnergy?ENERGY_STATS.fullHealRatio:ENERGY_STATS.healRatio;
      p.health=roundDamage(Math.min(this.maxHealth,p.health+this.maxHealth*healRatio));
      this.absorption=null;this.clearCounter();
      this.emit('energyGained',{energy:p.energy,healed:roundDamage(p.health-before)});
    }
    if(this.breakLaugh){
      const progress=clamp((this.time-this.breakLaugh.start)/this.breakLaugh.duration,0,1);
      p.pose=Math.min(this.maxPose,(this.breakLaugh.initialPose??0)+this.maxPose*progress);
      if(!this.breakLaugh.active&&progress>=1-1e-9){p.pose=this.maxPose;this.breakLaugh=null;p.nextPoseRegenAt=Infinity;this.emit('breakLaughEnded');}
    }else if(this.time>=p.nextPoseRegenAt-1e-9){
      const ticks=Math.floor((this.time-p.nextPoseRegenAt+1e-9)/POSE_STATS.regenTick)+1;
      const rate=Number.isFinite(p.poseRegenRate)?Math.max(0,p.poseRegenRate):this.basePoseRegenRate;
      p.pose=roundDamage(Math.min(this.maxPose,p.pose+rate*POSE_STATS.regenTick*ticks));
      p.nextPoseRegenAt+=ticks*POSE_STATS.regenTick;
    }
    const lightningPending=this.elementalUltimate?.id==='thunder';
    if(lightningPending)this.updateElementalUltimate(pose);
    const paired=this.backThrow;this.updateBackThrow(dt);
    if(this.coop&&!this.coop.host){
      if(!lightningPending)this.updateElementalUltimate(pose);
      updateEnemyAuras(this,pose);
      return;
    }
    this.surge?.tick(this,worldDt,pose);
    if(this.surge?.scene)return;
    if(this.guide?.waitingForAttack)return;
    this.updateGroupAggro(this.coop&&!p.health?this.coop.peer??pose:pose);
    for(const enemy of this.enemies){
      if(paired?.target===enemy&&this.backThrow&&!this.backThrow.recoveryStarted)continue;
      if(this.enemies.length===1)this.updateEnemy(worldDt,pose);
      else this.withEnemy(enemy,()=>this.updateEnemy(worldDt,pose));
    }
    this.quenchRain(pose);
    updateEnemyAuras(this,pose);
    // Separate live enemies without moving a target out of its paired throw.
    const live=this.enemies.filter(e=>e.health>0&&!['thrown','down','rising'].includes(e.state));
    for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
      const a=live[i],b=live[j],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),overlap=a.radius+b.radius-d;
      if(overlap<=0)continue;const nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0;
      const rootedA=this.rootedEnemy(a),rootedB=this.rootedEnemy(b);
      const shareA=rootedA?0:rootedB?1:.5,shareB=1-shareA;
      a.x-=nx*overlap*shareA;a.z-=nz*overlap*shareA;b.x+=nx*overlap*shareB;b.z+=nz*overlap*shareB;
    }
    if(!lightningPending)this.updateElementalUltimate(pose);
  }
  updateGroupAggro(pose){
    const live=this.enemies.filter(e=>e.health>0);
    if(live.length<2){this.groupAggressor=live[0]??null;return;}
    const peer=this.coop?.peer;
    const distance=e=>Math.min(Math.hypot(e.x-pose.x,e.z-pose.z),peer?.hp>0?Math.hypot(e.x-peer.x,e.z-peer.z):Infinity);
    const nearest=live.reduce((a,b)=>distance(a)<distance(b)?a:b);
    if(!live.includes(this.groupAggressor)){this.groupAggressor=nearest;this.groupAggroChangedAt=this.enemyTime;return;}
    const current=distance(this.groupAggressor),next=distance(nearest);
    if(nearest!==this.groupAggressor&&this.enemyTime-this.groupAggroChangedAt>=1&&current-next>=1.5&&next<current*.65){this.groupAggressor=nearest;this.groupAggroChangedAt=this.enemyTime;}
  }
  get mirrorMoveScale(){return this.enemy?.field?2:1;}
  get movementObstacles(){
    if(this.surge?.scene)return [];
    if(this.enemy?.field)return this.enemy.field.brokenAt==null&&this.enemy.elapsed>.68?this.enemy.field.mirrors:[];
    return this.enemies.concat(this.sceneryColliders??[]);
  }
  isGroupAggressor(enemy){return !this.groupAggressor?.alive||enemy===this.groupAggressor;}
  canEnemyChase(enemy,distance){
    return this.isGroupAggressor(enemy)||(enemy.stats.combatRole==='ranged'?distance>10:distance<=MOB_RULES.groupMeleeChaseRange);
  }
  canEnemyAttack(enemy,move,distance){
    if(this.isGroupAggressor(enemy)||!isDamagingMove(move))return true;
    const sample=enemy.playerSample;
    const range=distance??(sample?Math.hypot(enemy.x-sample.x,enemy.z-sample.z):Infinity);
    const reach=(move.reach??0)+PLAYER_STATS.radius+(move.lunge??0);
    const ranged=move.kind==='projectile'||move.kind==='channel';
    // A committed volley can finish even if the nearest aggressor changed.
    if(move.kind==='projectile'&&enemy.stats.combatRole==='ranged'){
      if(enemy.state==='windup'&&enemy.move===move)return true;
      if(range>MOB_RULES.groupRangedRange)return range<=Math.min(12,reach)&&this.enemyTime>=(this.nextSupportShot??3);
    }
    return range<=(ranged?Math.min(reach,MOB_RULES.groupRangedRange):reach);
  }
  updateEnemy(worldDt,pose){
    const origin={x:this.enemy.x,z:this.enemy.z};
    const movementRate=walkingEnemyStates.has(this.enemy.state)?this.enemyMovementRate(this.enemy):1;
    const local=pose;
    if(this.coop){
      if(this.enemy.remoteThrow)return;
      if(this.enemy.state!=='windup')this.enemy.coopBlade=null;
      pose=this.coop.target(this.enemy,worldDt);
      if(!pose)return;
      this.coop.local=local;this.coop.ai=true;
    }
    try{this.enemy.update(this,worldDt,pose);}
    finally{if(this.coop)this.coop.ai=false;}
    if(this.enemy.groundPulses||this.enemy.move?.motion==='fold')updateGroundPulses(this,this.enemy,local);
    if(this.enemy.field)return;
    if(this.rootedEnemy(this.enemy)){this.enemy.x=origin.x;this.enemy.z=origin.z;this.enemy.moving=false;return;}
    if(movementRate!==1){
      this.enemy.x=origin.x+(this.enemy.x-origin.x)*movementRate;
      this.enemy.z=origin.z+(this.enemy.z-origin.z)*movementRate;
    }
    const scenery=this.sceneryColliders??[];
    const obstacles=pose.rolling&&this.elementalUltimate?.id==='earth'
      ? [...scenery,{x:pose.x,z:pose.z,radius:this.elementalUltimate.stats.radius,health:1}]
      : scenery;
    const resolved=moveActorMotion(origin,this.enemy,obstacles,this.enemy.radius);
    this.enemy.x=resolved.x;this.enemy.z=resolved.z;
  }
  separation(pose) {
    if(this.surge?.scene||!this.enabled || this.backThrow || this.earthRoll || pose.rolling || pose.height>.8)return {x:0,z:0};
    let x=pose.x,z=pose.z;
    const bodies=this.enemy?.field?this.movementObstacles:this.enemies;
    for(let pass=0;pass<3;pass++)for(const enemy of bodies){
      if(enemy.health<=0||['thrown','down'].includes(enemy.state))continue;
      const dx=x-enemy.x,dz=z-enemy.z,d=Math.hypot(dx,dz),radius=PLAYER_STATS.radius+enemy.radius;
      if(d>=radius)continue;const yaw=d>1e-7?Math.atan2(dx,dz):(enemy.heading??0);
      x+=Math.sin(yaw)*(radius-d);z+=Math.cos(yaw)*(radius-d);
    }
    return {x:x-pose.x,z:z-pose.z};
  }
}
