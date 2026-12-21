import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ATTACK_STATS} from '../src/battle-values.js';
import {BACK_THROW} from '../src/back-throw.js';
import {Battle} from '../src/battle.js';
import {ENCOUNTERS} from '../src/encounters.js';
import {createMixer} from '../src/audio-mixer.js';
import {createGameAudio,phaseMask,sceneMusic,stoneSounds} from '../src/game-audio.js';
import {DEFAULT_SETTINGS} from '../src/settings.js';

const file=path=>readFileSync(new URL('../public/audio/'+path,import.meta.url));
const cues=JSON.parse(file('effects.json'));
assert.equal(Object.keys(cues).length,66);
let end=0;
for(const [start,duration] of Object.values(cues)){
  assert(start>=end&&duration>0);
  end=start+duration;
}
const battle=new Battle(),safe={x:0,z:0,heading:0,height:0,guarding:false,invulnerable:true};
const trackNames=new Set(['journey','home','shop','event','rest','victory','defeat']);
for(const {id,kind} of ENCOUNTERS.values()){
  battle.reset(id);
  const name=sceneMusic(battle,true);
  assert.equal(name,kind==='monster'?'combat':id);
  trackNames.add(name);
}
for(const name of trackNames)assert(file('music/'+name+'.ogg').length>1000);
assert.equal(trackNames.size,14);
assert.equal(sceneMusic(battle,false),'home');
assert.equal(sceneMusic(battle,false,{status:'map'}),'journey');
for(const room of ['rest','event','shop'])assert.equal(sceneMusic(battle,false,{},room),room);
assert.equal(sceneMusic(battle,true,{aftermath:{}}),'victory');
assert.equal(sceneMusic(battle,true,{status:'lost'}),'defeat');

for(const key of ['roll','hammer','surge','bodyHit','palmHit','fistAir','dive'])assert(!(key in cues));
const history=[],effects=[],voices=[],levels=[];
const hammerEvents=[],beds=[];
const stub={
  hammer:action=>{if(action!=='cancel')hammerEvents.push(action);},
  sustainSkill:(...args)=>beds.push(args),
  pause(){},score:(...state)=>history.push(state),sound:(key,level)=>{effects.push(key);levels.push(level);},
  say(id){voices.push(id);stub.voiceKey=id;},silence(){stub.voiceKey=0;},
};
const doc={addEventListener(){}};
stub.playerSound=stub.sound;
const audio=createGameAudio({},doc,stub);
audio.combat([{type:'playerHit',damage:10},{type:'enemyHit'},{type:'blocked',grade:'normal'}]);
assert.deepEqual(effects,['hurt','punch','guard']);
assert.deepEqual(levels,[.78,.25,.19]);
{
  const throwBattle=new Battle();
  Object.assign(throwBattle.enemy,{x:0,z:1,heading:0});
  assert(throwBattle.beginBackThrow({x:0,z:0,heading:0,height:0}));
  audio.combat(throwBattle.takeEvents());
  throwBattle.updateBackThrow(BACK_THROW.impact-.01);
  assert.equal(throwBattle.takeEvents().length,0);
  throwBattle.updateBackThrow(.01);
  const impact=throwBattle.takeEvents();
  assert.equal(impact.find(e=>e.type==='enemyHit')?.attackName,'BackThrow');
  audio.combat(impact);
  assert.equal(effects.at(-1),'heavy');
  assert.equal(levels.at(-1),.57);
  throwBattle.updateBackThrow(BACK_THROW.duration);
  audio.combat(throwBattle.takeEvents());
  assert.equal(effects.at(-1),'land');
  assert.equal(levels.at(-1),.73);
}
assert(cues.coins&&cues.restore[1]<.35&&cues.focus[1]<.2);
audio.combat([{type:'energyAbsorbing'},{type:'energyGained'}]);
assert.deepEqual(effects.slice(-2),['focus','restore']);
for(const name of ['Attack1','Attack2','Attack3','Attack4','AirAttack','RunAttack']){
  const strike=near=>{
    const t=new Battle();t.reset('practice');t.enemy.z=near?1:15;
    t.beginAttack(name);t.resolveAttack(ATTACK_STATS[name].times[0],{...safe,landed:true});
    const events=t.takeEvents();
    const swing=events.find(e=>e.type==='playerSwing');
    assert.equal(swing.connected,near,name);
    if(near)assert.equal(events.find(e=>e.type==='enemyHit')?.attackName,name);
    levels.length=effects.length=0;audio.combat(events);
    return levels.slice();
  };
  const hit=strike(true),miss=strike(false);
  if(name.startsWith('Attack')){
    assert(miss[0]<hit[0]*.5);assert.equal(miss.length,1);
    assert.equal(hit[0],name==='Attack4' ? .25:.18);
  }else{
    assert(hit[0]>.25&&hit[1]>.32,name);
    assert.equal(miss[0],hit[0]);
  }
}
effects.length=0;
for(const motion of ['jab','hook','cut-left','cut-right','thrust','shield-thrust','tongs-thrust','shoot','unknown'])
  audio.combat([{type:'monsterSwing',motion}]);
audio.combat([{type:'bossSwing',motion:'short-thrust'},{type:'playerHit',damage:0},{type:'roll'}]);
assert.deepEqual(effects,[]);
audio.combat([{type:'bossSwing',motion:'overhead'},{type:'monsterSwing',motion:'tongs-slam'},{type:'enemyProjectileReleased'}]);
assert.deepEqual(effects,['slash','bladeAir','projectile']);
effects.length=0;
audio.combat([{type:'blocked',grade:'perfect'}]);
assert.deepEqual(effects,['perfect',8]);
assert.deepEqual(levels.slice(-2),[.645,.71]);
for(let i=0;i<25;i++)audio.entrance();
assert(voices.every((id,i)=>id>=3&&id<=7&&id!==voices[i-1]));
voices.length=0;
battle.reset('stonekeeper');audio.frame(battle,true,null,null,false);
audio.combat([{type:'monsterSwing',motion:'smash'},{type:'stoneSurge'},{type:'fissureSpray'}]);
assert.deepEqual(effects.slice(-3),['stoneTap','stoneTide','stoneJet']);
assert(stoneSounds.stoneSurge[1]<.2);
assert(stoneSounds.terrainFissure[1]>2*stoneSounds.smash[1]);
for(const move of battle.enemyStats.moves){
  effects.length=0;
  audio.combat([{type:'monsterSwing',motion:move.motion}]);
  if(['shoulder-rush','uppercut','sweep'].includes(move.motion)){
    assert.deepEqual(effects,[],move.label);continue;
  }
  assert.equal(effects.length,1,move.label);
  assert(cues[effects[0]]&&effects[0].startsWith('stone'),move.label);
}
for(const fps of [30,60,144]){
  const trial=new Battle();
  hammerEvents.length=0;
  trial.reset('stonekeeper');trial.enemy.z=1.8;trial.enemy.health*=.7;
  effects.length=0;
  for(let i=0;i<fps*11;i++){
    trial.update(1/fps,safe);
    audio.combat(trial.takeEvents());
  }
  assert.deepEqual(hammerEvents,['lift','strike']);
  assert.deepEqual(effects.slice(0,6),['stoneDraw','stoneTap','stoneRift','stoneJet','stoneTap','stoneWave']);
}
for(const [name,stats] of Object.entries(ATTACK_STATS)){
  const trial=new Battle();
  trial.reset('practice');trial.enemy.z=16;trial.beginAttack(name);
  const pose={...safe,landed:true};
  effects.length=0;
  for(const time of stats.times){
    trial.resolveAttack(time,pose);
    trial.resolveAttack(time,pose);
  }
  const events=trial.takeEvents();
  assert.equal(events.filter(e=>e.type==='playerSwing').length,stats.times.length,name);
  audio.combat(events);
  assert.equal(effects.filter(key=>key==='swing').length,stats.times.length,name);
}
voices.length=0;stub.silence();
history.length=effects.length=0;
function tick(){
  battle.update(1/60,safe);
  audio.combat(battle.takeEvents());
  audio.frame(battle,true,null,null,false);
}
battle.reset('samurai');
const enemy=battle.enemy;
enemy.z=1.2;
tick();
for(const ratio of [.75,.4]){
  enemy.health=enemy.maxHealth*ratio;
  tick();
  assert.equal(enemy.state,'transition');
  for(let i=0;i<310&&enemy.state==='transition';i++)tick();
}
assert.deepEqual(history,[['samurai',0],['samurai',1],['samurai',3]]);
assert(effects.includes('phase')&&effects.includes('thunder'));
for(const mode of ['stonekeeper','cinderWarden','scythemoth']){
  battle.reset(mode);
  const e=battle.enemy;
  const masks=(key,values)=>values.map(value=>{e[key]=value;return phaseMask(mode,e);});
  if(mode==='stonekeeper')assert.deepEqual(masks('healthThresholdMoveCount',[0,1,2]),[0,1,3]);
  if(mode==='cinderWarden')assert.deepEqual(masks('activeAura',[null,{},null]),[0,1,0]);
  if(mode==='scythemoth'){
    assert.deepEqual(masks('circuit',[{phase:'powered'},{phase:'offline'},{phase:'charging'}]),[1,0,4]);
    e.health=1;e.circuit.phase='powered';assert.equal(phaseMask(mode,e),3);
    e.health=1;e.circuit.phase='offline';assert.equal(phaseMask(mode,e),2);
  }
}
battle.reset('practice');
battle.enemy.z=30;
assert(battle.beginActiveLaugh());tick();tick();
assert.deepEqual(voices,[1]);
battle.endActiveLaugh();tick();
assert.equal(stub.voiceKey,0);
voices.length=0;
battle.player.pose=0;tick();
assert.deepEqual(voices,[1]);
for(let i=0;i<1200&&battle.breakLaugh;i++)tick();
assert.equal(stub.voiceKey,0);

voices.length=effects.length=0;
const cast=(slot,id)=>{
  const b=new Battle();b.reset('practice');
  b.applyEquipment({[slot]:id});b.player.energy=100;
  assert(slot==='skill'?b.beginSkill():b.beginUltimate(safe),id);
  audio.combat(b.takeEvents());
  return b;
};
const expected={
  skill:{longarm:'armExtend',focus:'goldFocus',shield:'guardSeal',drain:'bloodDrain','relic-lantern':'lanternFlare'},
  ultimate:{rage:'rageIgnite',fistwind:'windGather',metal:'metalShock',wood:'vineBind',
    water:'tideWard',earth:'rockForm',rain:'rainOnset',thunder:'stormMark',electric:'arcSnap'}
};
for(const [slot,table] of Object.entries(expected))for(const [id,key] of Object.entries(table)){
  effects.length=0;
  const b=cast(slot,id);
  assert(cues[key]);assert.deepEqual(effects,id==='electric'?[]:[key],id);
  if(id==='earth'||id==='rage')assert.equal(levels.at(-1),id==='earth'?.98:.78);
  const advance=time=>{
    b.time=time;b.updateElementalUltimate(safe);
    audio.combat(b.takeEvents());audio.frame(b,true);
  };
  if(id==='electric'){
    advance(.01);assert.equal(beds.at(-1)[0],null);assert.deepEqual(effects,[]);
    advance(.11);assert.equal(beds.at(-1)[0],'arcLive');
    const first=beds.at(-1);advance(3.11);
    assert(beds.at(-1)[1]>first[1]&&beds.at(-1)[2]>first[2]);
    b.enemy.z=10;advance(3.21);assert.equal(beds.at(-1)[0],null);
    assert.deepEqual(effects,['arcSnap']);
    b.enemy.z=2;advance(3.31);assert.deepEqual(beds.at(-1),first);
    assert.deepEqual(effects,['arcSnap','arcSnap']);
    assert(b.beginUltimate(safe));audio.frame(b,true);assert.equal(beds.at(-1)[0],null);
  }else if(id==='thunder'){
    for(const t of [1,4,7])advance(t);
    assert.deepEqual(effects,['stormMark','skyStrike','skyStrike','skyStrike']);
    const [a,b,c]=levels.slice(-3);assert(a<b&&b<c);
  }else if(id==='earth'){
    advance(.01);assert.equal(beds.at(-1)[0],null);
    b.earthRoll.vx=4;advance(.02);assert.equal(beds.at(-1)[0],'rockRoll');
    const position={x:0,z:0};Object.assign(b.enemy,{x:3,z:0});
    b.moveEarthRoll(position,{x:1,z:0},.05);audio.combat(b.takeEvents());
    assert.deepEqual(effects,['rockForm']);
    for(let i=0;i<6;i++)b.moveEarthRoll(position,{x:1,z:0},.05);
    audio.combat(b.takeEvents());
    assert.deepEqual(effects,['rockForm','rockCrash']);assert.equal(levels.at(-1),.9);
  }else if(id==='rain'){
    advance(1);assert.equal(beds.at(-1)[0],'rainBed');
    audio.frame(b,true,null,null,true);assert.equal(beds.at(-1)[0],null);
    advance(8);assert.equal(beds.at(-1)[0],null);
    assert.deepEqual(effects,['rainOnset']);
  }
}
assert.deepEqual(voices,[]);
for(const hit of [false,true]){
  for(const id of ['rage','fistwind']){
    const b=cast('ultimate',id);effects.length=0;
    Object.assign(b.enemy,{x:0,z:hit?1:15,act(){}});
    b.beginAttack('Attack1');b.resolveAttack(ATTACK_STATS.Attack1.times[0],safe);
    audio.combat(b.takeEvents());
    assert.equal(effects.includes('emberFist'),hit&&id==='rage');
    assert(!effects.includes('windFist'));
    b.update(.05,safe);b.update(.05,safe);audio.combat(b.takeEvents());
    assert.equal(effects.includes('windFist'),id==='fistwind');
  }
  const group=new Battle();group.reset('lantern');effects.length=0;
  group.applyEquipment({ultimate:'metal'});group.player.energy=100;
  for(const enemy of group.enemies)enemy.z=hit?2:20;
  assert(group.beginUltimate(safe));audio.combat(group.takeEvents());
  assert.equal(effects.filter(n=>n==='metalShock').length,hit?1:0);
}
for(const [element,layer] of [['water','tideWard'],['electric','arcSnap'],['fire','emberFist']]){
  audio.combat([{type:'waveReleased',element}]);
  assert.deepEqual(effects.slice(-2),['projectile',layer]);
}
assert.deepEqual(voices,[]);

// Exercise scheduling without requiring a browser or an audio device.
const nodes=[],listeners={},requests=[];
let clock;
class Context {
  constructor(){clock=this;}
  currentTime=1;
  state='running';
  createDynamicsCompressor(){return {threshold:{},knee:{},ratio:{},attack:{},release:{},connect(){}};}
  createGain(){return {connect(n){this.output=n;},gain:{setTargetAtTime(v,at,speed){this.value=v;this.at=at;this.speed=speed;},cancelScheduledValues(){}}};}
  createBufferSource(){return {playbackRate:{},connect(n){this.output=n;},start(at,offset){this.at=at;this.offset=offset;nodes.push(this);},stop(){this.stopped=true;}};}
  async decodeAudioData(data){assert(data.length>500);return {duration:24};}
}
const timers=new Map();
let timerId=0;
const win={setTimeout(fn,ms){assert.equal(ms,1500);timers.set(++timerId,fn);return timerId;},
  clearTimeout(id){timers.delete(id);},AudioContext:Context,addEventListener(key,fn){listeners[key]=fn;},async fetch(url){
  requests.push(url);
  const data=file(url.slice('/audio/'.length));
  return {ok:true,arrayBuffer:()=>data,json:()=>JSON.parse(data)};
}};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const mix=createMixer(win,doc);
mix.configure(DEFAULT_SETTINGS);mix.score('samurai');
assert.equal(requests.length,0);
listeners.pointerdown();await flush();
assert.deepEqual(nodes.map(n=>n.at),[1.04,1.04,1.04]);
for(const [mask,volumes] of [[0,[1,0,0]],[1,[1,1,0]],[3,[1,1,1]]]){
  mix.score('samurai',mask);await flush();
  assert.deepEqual(nodes.map(n=>n.output.gain.value),volumes);
}
mix.score('home');mix.score('samurai',3);await flush();
assert.equal(nodes.length,3);
mix.score('stonekeeper');await flush();
assert(nodes.slice(0,3).every(n=>n.stopped));
assert.equal(nodes.length,7);
clock.currentTime=28.02;
mix.pause(true);mix.pause(true);
const duck=nodes[3].output.output.output.gain;
assert.equal(duck.value,.065);
assert(nodes.slice(3).every(n=>!n.stopped));
mix.configure({...DEFAULT_SETTINGS,musicVolume:.34});
mix.previewMusic();mix.pause(true);mix.previewMusic();
assert.equal(duck.value,1);assert.equal(timers.size,1);
assert.equal(nodes[3].output.output.output.output.gain.value,.34);
timers.get(timerId)();timers.clear();
assert.equal(duck.value,.065);
mix.previewMusic();mix.pause(false);
assert.equal(timers.size,0);assert.equal(duck.value,1);
clock.currentTime=56;
mix.score('stonekeeper',3);mix.pause(false);mix.pause(false);
assert.equal(duck.value,1);
assert.equal(nodes.length,7);
for(const n of nodes.slice(-4)){
  assert.equal(n.at,1.04);
  assert(!n.stopped);
  assert.equal(n.output.gain.value,1);
}
const waterfall=nodes[6];
const gains=group=>group.map(n=>n.output.gain.value);
const guardian=nodes.slice(-4);
mix.score('stonekeeper',0);
assert.deepEqual(gains(guardian),[1,0,0,1]);
mix.hammer('lift');mix.score('stonekeeper',1);
assert.deepEqual(gains(guardian),[0,0,0,1]);
mix.pause(true);clock.currentTime+=3;mix.pause(false);
assert.deepEqual(gains(guardian),[0,0,0,1]);
mix.hammer('strike');mix.hammer('strike');
assert.equal(nodes.length,11);
const drum=nodes.at(-4);
assert(!drum.loop&&drum.at===nodes.at(-1).at);
assert.equal(drum.output.output,waterfall.output.output);
assert(!waterfall.stopped&&guardian.slice(0,3).every(n=>n.stopped));
assert.deepEqual(gains(nodes.slice(-3)),[1,1,0]);
assert(nodes.slice(-3).every(n=>n.offset===6&&n.at===clock.currentTime+.012&&n.at===n.output.gain.at));
mix.hammer('lift');mix.hammer('cancel');
assert.equal(nodes.length,11);assert.deepEqual(gains(nodes.slice(-3)),[1,1,0]);
mix.hammer('lift');mix.score('stonekeeper',3);mix.hammer('strike');
assert.equal(nodes.length,15);
assert(nodes.slice(-3).every(n=>n.offset===18));
assert(!nodes.at(-4).loop&&nodes.at(-4).output.gain.value>drum.output.gain.value);
assert(!waterfall.stopped);
mix.score('scythemoth',2);await flush();
assert(waterfall.stopped);
const moth=nodes.slice(-4);
assert.deepEqual(gains(moth),[1,0,1,0]);
mix.score('scythemoth',4);
assert.deepEqual(gains(moth),[0,0,0,1]);
assert(moth.every(n=>n.output.gain.speed>=.45));
mix.score('scythemoth',3);
assert.deepEqual(gains(moth),[1,1,1,0]);
assert(moth.every(n=>n.output.gain.speed>=.45&&!n.stopped));
assert.equal(nodes.length,19);
mix.pause(true);mix.score('home');await flush();
assert.equal(nodes.length,20);
assert.equal(duck.value,.065);
mix.pause(false,true);assert.equal(duck.value,.48);
mix.pause(false);assert.equal(duck.value,1);
await mix.say(1);assert.equal(mix.voiceKey,1);
mix.pause(true);assert.equal(nodes.at(-1).output.gain.value,0);
mix.pause(false);assert(nodes.at(-2).output.gain.value>0);
mix.configure({...DEFAULT_SETTINGS,frogVoice:false});assert.equal(mix.voiceKey,0);
const count=nodes.length;
await mix.say(1);await mix.say(3,true);mix.playerSound(8,.71);mix.playerSound(9,.82);
assert.equal(nodes.length,count);
mix.playerSound('arcSnap',.43);mix.sound('stoneTap',.31);
const [playerCue,monsterCue]=nodes.slice(-2);
assert.equal(playerCue.output.output.gain.value,.8);
assert.equal(playerCue.output.output.output,monsterCue.output.output);
assert.equal(monsterCue.output.gain.value,.31);
mix.configure(DEFAULT_SETTINGS);await mix.say(1);
mix.configure({...DEFAULT_SETTINGS,muted:true});assert.equal(mix.voiceKey,0);
mix.configure(DEFAULT_SETTINGS);
for(let i=0;i<24;i++)mix.sound('stoneTap',.25,1,0);
const full=nodes.length;mix.playerSound(8,.71);
assert.equal(nodes.length,full+1,'Voice has its own slot');
assert.equal(nodes.at(-1).output.gain.value,.71);
mix.configure({...DEFAULT_SETTINGS,frogVoice:false});assert(nodes.at(-1).stopped);
mix.stopEffects();
// Same order as the live loop: sample the stage, simulate, dispatch contacts.
mix.configure(DEFAULT_SETTINGS);
const fight=new Battle();
fight.reset('stonekeeper');fight.enemy.z=1.8;
const liveAudio=createGameAudio(win,doc,mix);
const step=()=>{
  liveAudio.frame(fight,true);
  fight.update(1/60,safe);
  liveAudio.combat(fight.takeEvents());
  clock.currentTime+=1/60;
};
liveAudio.frame(fight,true);await flush();
let stems=nodes.slice(-4);
const falls=stems[3];
for(const [ratio,offset,levels] of [[.7,6,[1,1,0]],[.25,18,[1,1,1]]]){
  fight.enemy.health=fight.enemy.maxHealth*ratio;
  for(let i=0;i<900&&fight.enemy.move?.motion!=='earthsplit';i++)step();
  assert.equal(fight.enemy.move.motion,'earthsplit');
  assert.deepEqual(gains(stems.slice(0,3)),[0,0,0]);
  for(let i=0;i<180&&!fight.enemy.hitResolved;i++)step();
  assert(fight.enemy.hitResolved);
  stems=nodes.filter(n=>n.loop).slice(-3);
  assert(stems.every(n=>n.offset===offset&&n.at===stems[0].at));
  const hits=nodes.filter(n=>!n.loop&&n.at===stems[0].at);
  assert.equal(hits.length,2);
  const impact=hits.find(n=>n.offset===cues.stoneTap[0]);
  const downbeat=hits.find(n=>n.output.output===falls.output.output);
  assert(impact&&downbeat&&impact!==downbeat);
  assert.equal(impact.playbackRate.value,.8);
  assert.equal(downbeat.output.gain.value,ratio===.7?2.145:2.496);
  assert.equal(downbeat.at,impact.at);
  assert.equal(downbeat.at,stems[0].at);
  assert.deepEqual(gains(stems),levels);
  assert(!falls.stopped&&falls.output.gain.value===1);
  for(let i=0;i<300&&fight.enemy.move?.motion==='earthsplit';i++)step();
}
mix.sustainSkill('arcLive',.21,1);
const arc=nodes.at(-1);
assert(arc.loop&&arc.loopStart===cues.arcLive[0]&&arc.loopEnd===arc.loopStart+cues.arcLive[1]);
mix.sustainSkill('arcLive',.25,1);
assert.equal(nodes.at(-1),arc);
mix.pause(true);mix.sustainSkill('arcLive',.25,1);
assert(arc.stopped);
console.log('Audio OK: 14 themes, 66 cues, 9 ultimates, 5 skills, active laugh, swing timing, stone recovery events, continuous music ducking, stage changes, break laugh, synchronized hammer, drum and stems, and cancellation.');
