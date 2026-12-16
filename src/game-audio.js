import {createMixer} from './audio-mixer.js';

// Bits correspond to independent percussion and counter-melody stems.
export function phaseMask(mode,e){
  switch(mode){
    case 'samurai':return e.phase>=3?3:e.phase===2?1:0;
    case 'stonekeeper':return e.healthThresholdMoveCount>=2?3:e.healthThresholdMoveCount===1?1:0;
    case 'cinderWarden':return e.activeAura?1:0;
    case 'scythemoth':{
      const charge=e.circuit?.phase;
      if(charge==='charging')return 4;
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
  earthsplit:['stoneTap',.51,.8], quake:['stoneKnuckle',.36],
  sweep:['stoneSweep',.32], 'shoulder-rush':['stoneShoulder',.3],
  stomp:['stoneStomp',.29], uppercut:['stoneUppercut',.3],
  stoneUpheaval:['stoneWave',.68,1,.25], terrainFissure:['stoneRift',.79,1,.3],
  stoneSurge:['stoneTide',.145,1,.95], fissureSpray:['stoneJet',.19,1,.48],
  draw:['stoneDraw',.22], lift:['stoneDraw',.39,.88],
};
// Ordinary swings are silent. Contacts arrive separately through playerHit
// and blocked. Only distinctive releases and large displacements play on miss.
const samuraiSwings=new Set(['overhead','buried-overhead','round-sweep','long-thrust','rising']);
export function hammerImpact(mix,action='strike'){
  const at=mix.hammer(action);
  const [key,level,speed]=stoneSounds.earthsplit;
  mix.sound(key,level,speed,undefined,0,at);
}

const monsterSwings=new Map([
  ...['smash','leaping-hammer','quake','stomp'].map(key=>[key,stoneSounds[key]]),
  ['charge',['palmAir',.26,.72]],['spikes',['bladeAir',.31,1.34]],
  ['pulse',['fire',.25,1.66]],['tongs-slam',['bladeAir',.34,.61]],
  ['tongs-sweep',['bladeAir',.36,.78]],['riposte',['slash',.34,1.22]],
  ['lightning',['thunder',.43,1.24]],['fold',['staticArc',.32,.78]],
  ['pounce',['staticArc',.26,1.17]],
]);

export function createGameAudio(win,doc,mix=createMixer(win,doc)){
  const {sound,say}=mix;
  let scene,stage,stepDistance=0,foot=1;
  doc.addEventListener('click',event=>{
    if(event.target.closest?.('button:not(:disabled)'))sound('select',.21,1,.08);
  },true);

  function frame(battle,inArena,run,room,paused=false,equipment=false){
    const name=sceneMusic(battle,inArena,run,room);
    const mask=inArena&&name===battle.mode?phaseMask(name,battle.enemy):0;
    mix.pause(paused,equipment);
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
      if(name==='scythemoth'&&mask!==4&&stage!==4&&((stage^mask)&1))sound(mask&1?'charge':'shatter',.48);
    }
    if(name!==scene||stage!==mask)mix.score(name,mask);
    // Release a cancelled lift without forcing a new downbeat.
    if(name==='stonekeeper'&&!(battle.enemy.state==='windup'&&battle.enemy.move?.motion==='earthsplit'&&!battle.enemy.hitResolved)){
      mix.hammer('cancel');
    }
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
        case 'playerSwing':{
          const whiff=e.connected===false&&/^Attack[1-4]$/.test(e.name);
          const base=e.heavy ? .25 : .18;
          const volume=e.name==='AirAttack' ? .39:e.name==='RunAttack' ? .36:whiff?base*.48:base;
          sound('swing',volume,e.heavy ? .78 : 1.1+Math.random()*.15,.045);
          if(e.name==='AirAttack'&&!e.connected)sound('heavy',.34,.8,.09);
          break;
        }
        case 'enemyHit':{
          if(e.damage<=0||e.source==='siphon')break;
          const slam=e.attackName==='BackThrow';
          const big=slam||e.strong||e.impactLevel>=2;
          const volume=slam ? .57:e.attackName==='AirAttack' ? .52:e.attackName==='RunAttack' ? .46:big ? .32 : .25;
          if(slam)sound('heavy',volume,.94);
          else sound(big?'heavy':'punch',volume,.91+Math.random()*.18,.074);
          if(e.dazed)sound('shatter',.32,1.22,.3);
          break;
        }
        case 'playerHit':if(e.damage>0)sound('hurt',.78,.94+Math.random()*.12);break;
        case 'guardBroken':sound('shatter',.74);sound('hurt',.62);sound(10,.34);break;
        case 'enemyParry':sound('guard',.7,.78);break;
        case 'blocked':
          if(e.grade==='perfect'){sound('perfect',.86);sound(8,.26);}
          else sound('guard',.19);
          break;
        case 'valveHit':sound('stoneTap',.18,1.57,.095);break;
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
        case 'energyAbsorbing':sound('focus',.23);break;
        case 'energyGained':sound('restore',.47);break;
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
        case 'bossSwing':if(samuraiSwings.has(e.motion))sound('slash',.66,.87+Math.random()*.23);break;
        case 'monsterMove':
          if(e.motion==='earthsplit'){mix.hammer('lift');sound(...stoneSounds.lift);}
          break;
        case 'monsterSwing':{
          if(e.recoveryStrike)break;
          if(e.motion==='earthsplit'){hammerImpact(mix);break;}
          const cue=monsterSwings.get(e.motion);
          if(cue)sound(...cue);
          break;
        }
        case 'enemyProjectileReleased':sound('projectile',.31,1.33,.15);break;
        case 'eliteBreakout':sound('wind',.43,.76);break;
        case 'stoneUpheaval':case 'terrainFissure':case 'stoneSurge':case 'fissureSpray':
          sound(...stoneSounds[e.type]);break;
        case 'groundDischarge':sound('staticArc',.52,.86);break;
        case 'mantisShock':sound('staticArc',.63,.94);sound('thunder',.32,1.47);break;
        case 'mantisCrash':sound('heavy',.64,.8);sound('shatter',.36,.91);break;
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
  return {configure:mix.configure,previewMusic:mix.previewMusic,frame,walk,combat,sound,say,entrance};
}
