import {createMixer} from './audio-mixer.js';

// Bits correspond to independent percussion and counter-melody stems.
export function phaseMask(mode,e){
  switch(mode){
    case 'samurai':return e.phase>=3?3:e.phase===2?1:0;
    case 'stonekeeper':return e.healthThresholdMoveCount>=2?3:e.healthThresholdMoveCount===1?1:0;
    case 'cinderWarden':return e.activeAura?1:0;
    case 'scythemoth':{
      const charge=e.circuit?.phase;
      if(charge==='charging')return 3;
      const fast=e.health<=e.maxHealth*e.stats.lowHealthThreshold;
      return (charge==='powered'?1:0)|(fast?2:0);
    }
    default:return 0;
  }
}

export function sceneMusic(battle,inArena,run,room){
  if(run?.status==='lost')return 'defeat';
  if(run?.aftermath||run?.status==='won'||run?.status==='victory')return 'victory';
  if(inArena){
    if(battle.encounter.kind==='training')return 'practice';
    if(!run&&battle.player.health<=0)return 'defeat';
    if(!run&&battle.allDefeated)return 'victory';
    return battle.encounter.kind==='monster'?'combat':battle.mode;
  }
  const location=room??run?.status;
  if(['rest','shop','event'].includes(location))return location;
  return run||room?'journey':'home';
}

const elements={metal:'perfect',wood:'heal',water:'water',rage:'fire',earth:'rock',
  fistwind:'wind',rain:'water',thunder:'thunder',electric:'projectile'};

// Each contact has its own mix level. A hammer strike and the later
// displacement of the deck are two separate animation events.
export const stoneSounds={
  smash:['stoneTap',.31,.96], 'leaping-hammer':['stoneLeap',.39],
  earthsplit:['stoneTap',.32,.87], quake:['stoneKnuckle',.36],
  sweep:['stoneSweep',.32], 'shoulder-rush':['stoneShoulder',.3],
  stomp:['stoneStomp',.29], uppercut:['stoneUppercut',.3],
  stoneUpheaval:['stoneWave',.68,1,.25], terrainFissure:['stoneRift',.79,1,.3],
  stoneSurge:['stoneTide',.145,1,.95], fissureSpray:['stoneJet',.19,1,.48],
  draw:['stoneDraw',.22],
};
const playerSwings={
  Attack1:['fistAir',.14,1.12], Attack2:['fistAir',.16,.91],
  Attack3:['fistAir',.125,1.17], Attack4:['palmAir',.24,.86],
  RunAttack:['palmAir',.19,1.15], AirAttack:['dive',.31],
  CounterWave:['palmAir',.15,1],
};
const monsterSwings={
  jab:['fistAir',.17],hook:['palmAir',.21],charge:['palmAir',.26,.72],
  spikes:['bladeAir',.31,1.34],pulse:['fire',.25,1.66],
  'tail-sweep':['palmAir',.26,.81],'boiler-headbutt':['palmAir',.28,.68],
  'tongs-slam':['bladeAir',.34,.61], 'tongs-sweep':['bladeAir',.36,.78],
  'tongs-thrust':['bladeAir',.3,1.09], 'shield-thrust':['bladeAir',.26,.92],
  riposte:['slash',.34,1.22],lightning:['thunder',.43,1.24],
  fold:['staticArc',.32,.78], thrust:['staticArc',.29,1.25],
  'cut-left':['bladeAir',.29,1.22],'cut-right':['bladeAir',.3,1.1],
  lift:['bladeAir',.31,1.04],pounce:['bladeAir',.3,.95],
};

export function createGameAudio(win,doc,mix=createMixer(win,doc)){
  const {sound,say}=mix;
  let scene,stage,stepDistance=0,foot=1;
  doc.addEventListener('click',event=>{
    if(event.target.closest?.('button:not(:disabled)'))sound('select',.21,1,.08);
  },true);

  function frame(battle,inArena,run,room,paused=false,equipment=false){
    const name=sceneMusic(battle,inArena,run,room);
    const mask=inArena&&name===battle.mode?phaseMask(name,battle.enemy):0;
    if(paused)mix.pause(true);
    if(inArena&&!paused&&!equipment&&name==='cinderWarden'){
      const e=battle.enemy;
      if(e.state==='windup'&&e.move?.kind==='channel'&&e.elapsed>=e.hitAt)sound('fire',.52,.92,.68);
    }
    if(name!==scene){
      if(name==='victory'){sound('win',.52);sound(12,.35);}
      if(name==='shop')sound('loot',.32);
      if(name==='rest')sound('heal',.31,.8);
      if(inArena&&scene!==undefined&&name===battle.mode&&name!=='practice'){
        if(name==='stonekeeper')sound(...stoneSounds.draw);
        else sound('phase',.26);
      }
      if(name==='home')mix.silence();
      stepDistance=0;
    }else if(stage!==mask){
      if(name==='scythemoth')sound(mask&1?'charge':'shatter',.48);
    }
    if(name!==scene||stage!==mask)mix.score(name,mask);
    if(!paused)mix.pause(false,equipment);
    scene=name;stage=mask;
    if(mix.voiceKey===1&&(!inArena||!battle.breakLaugh||battle.breakLaugh.active||run?.aftermath))mix.silence();
  }
  function walk(speed,dt,wading=false){
    if(speed<.25){stepDistance=0;return;}
    stepDistance+=speed*dt;
    if(stepDistance<Math.min(1.8,.67+.15*speed))return;
    stepDistance=0;foot*=-1;
    if(wading){
      const stone=scene==='stonekeeper';
      sound(stone?'stoneJet':'water',stone ? .09:.23,2,.22,foot*.16);
    }
    sound('step',Math.min(.31,.15+speed*.023),1+foot*.06,.14,foot*.13);
  }
  function combat(events){
    for(const e of events){
      switch(e.type){
        case 'breakLaughStarted':say(1);break;
        case 'breakLaughEnded':if(mix.voiceKey===1)mix.silence();break;
        case 'guardBroken':sound('shatter',.58);sound(10,.34);break;
        case 'blocked':
          if(e.grade==='perfect'){sound('perfect',.86);sound(8,.26);}
          break;
        case 'playerSwing':{
          const [key,level,rate=1]=playerSwings[e.name]??playerSwings.Attack1;
          sound(key,level,rate-(e.index??0)*.105,.045);
          break;
        }
        case 'enemyHit':
          if(e.damage<=0||e.source==='siphon')break;
          if(e.source==='ultimate'||e.source==='fistwind')sound('bodyHit',.105,1.18,.16);
          else if(e.strong||e.impactLevel>=2)sound('palmHit',.24,.96,.085);
          else sound('bodyHit',.18,.98+Math.random()*.12,.083);
          break;
        case 'playerHit':if(e.damage>0)sound('bodyHit',.19,.86,.12);break;
        case 'valveHit':sound('stoneTap',.18,1.57,.095);break;
        case 'enemyParry':sound('bladeAir',.29,1.3);break;
        case 'windReflect':sound('palmAir',.27,1.4);break;
        case 'inductionPulse':sound('staticArc',.2,.65);break;
        case 'backThrowStarted':sound('wind',.5,.83);break;
        case 'backThrowCompleted':sound('land',.73,.77);break;
        case 'enemyDefeated':sound('fall',.58);break;
        case 'playerDefeated':mix.silence();sound('fall',.78,.77);sound(11,.66);break;
        case 'playerRespawned':sound('heal',.4);break;
        case 'potionStarted':sound(9,.6);break;
        case 'potionUsed':sound('heal',.48);break;
        case 'skillStarted':sound('skill',.62);say(5);break;
        case 'energyAbsorbing':sound('charge',.45);break;
        case 'energyGained':sound('loot',.46);break;
        case 'waveReleased':sound('projectile',.67);say(6);break;
        case 'windShot':sound('wind',.36,1.55,.14);break;
        case 'rageStarted':case 'fistwindStarted':case 'elementalUltimateStarted':
          sound('ultimate',.64);
          sound(elements[e.id]??(e.type==='rageStarted'?'fire':'wind'),.52);
          say(7);break;
        case 'elementalLightning':sound('thunder',.38,1.48,.35);break;
        case 'earthRollEnded':sound('rock',.5,1.42);break;
        case 'bossTransitionStarted':sound('phase',.8);break;
        case 'bossLightning':sound('thunder',.85);break;
        case 'bossSwing':sound('slash',.66,.87+Math.random()*.23);break;
        case 'monsterMove':
          if(e.motion==='earthsplit')sound(...stoneSounds.draw);
          break;
        case 'monsterSwing':{
          // Recovery already emitted the exact ground event. Projectile volleys
          // likewise have a single release event even when firing three shots.
          if(e.recoveryStrike||['shoot','firebolt','volley','shield-throw'].includes(e.motion))break;
          const cue=stoneSounds[e.motion]??monsterSwings[e.motion];
          if(cue)sound(...cue);
          else sound('bladeAir',.26,.98,.12);
          break;
        }
        case 'enemyProjectileReleased':sound('projectile',.31,1.33,.15);break;
        case 'eliteBreakout':sound('wind',.43,.76);break;
        case 'stoneUpheaval':case 'terrainFissure':case 'stoneSurge':case 'fissureSpray':
          sound(...stoneSounds[e.type]);break;
        case 'mantisCrash':sound('shatter',.68);break;
        case 'enemyAuraStarted':sound('fire',.65);break;
        case 'coolingActivated':sound('water',.8);break;
      }
    }
  }
  let lastEntrance=0;
  function entrance(){
    const pool=[3,4,5,6,7].filter(id=>id!==lastEntrance);
    lastEntrance=pool[Math.floor(Math.random()*pool.length)];
    say(lastEntrance,true);
  }
  return {configure:mix.configure,frame,walk,combat,sound,say,entrance};
}
