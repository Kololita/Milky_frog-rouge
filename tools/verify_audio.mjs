import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ATTACK_STATS} from '../src/battle-values.js';
import {Battle} from '../src/battle.js';
import {ENCOUNTERS} from '../src/encounters.js';
import {createMixer} from '../src/audio-mixer.js';
import {createGameAudio,phaseMask,sceneMusic,stoneSounds} from '../src/game-audio.js';
import {DEFAULT_SETTINGS} from '../src/settings.js';

const file=path=>readFileSync(new URL('../public/audio/'+path,import.meta.url));
const cues=JSON.parse(file('effects.json'));
assert.equal(Object.keys(cues).length,40);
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
assert.equal(trackNames.size,13);
assert.equal(sceneMusic(battle,false),'home');
assert.equal(sceneMusic(battle,false,{status:'map'}),'journey');
for(const room of ['rest','event','shop'])assert.equal(sceneMusic(battle,false,{},room),room);
assert.equal(sceneMusic(battle,true,{aftermath:{}}),'victory');
assert.equal(sceneMusic(battle,true,{status:'lost'}),'defeat');

for(const key of ['roll','guard','hammer','surge'])assert(!(key in cues));
const history=[],effects=[],voices=[];
const stub={
  pause(){},score:(...state)=>history.push(state),sound:key=>effects.push(key),
  say(id){voices.push(id);stub.voiceKey=id;},silence(){stub.voiceKey=0;},
};
const doc={addEventListener(){}};
const audio=createGameAudio({},doc,stub);
audio.combat([{type:'playerHit',damage:10},{type:'enemyHit'},{type:'blocked',grade:'normal'}]);
assert.deepEqual(effects,['bodyHit','bodyHit']);
effects.length=0;
audio.combat([{type:'blocked',grade:'perfect'}]);
assert.deepEqual(effects,['perfect',8]);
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
  assert.equal(effects.length,1,move.label);
  assert(cues[effects[0]]&&effects[0].startsWith('stone'),move.label);
}
for(const fps of [30,60,144]){
  const trial=new Battle();
  trial.reset('stonekeeper');trial.enemy.z=1.8;trial.enemy.health*=.7;
  effects.length=0;
  for(let i=0;i<fps*11;i++){
    trial.update(1/fps,safe);
    audio.combat(trial.takeEvents());
  }
  assert.deepEqual(effects.slice(0,7),['stoneDraw','stoneTap','stoneRift','stoneJet','stoneSweep','stoneTap','stoneWave']);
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
  assert.equal(effects.filter(key=>['palmAir','fistAir','dive'].includes(key)).length,stats.times.length,name);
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
    assert.deepEqual(masks('circuit',[{phase:'powered'},{phase:'offline'},{phase:'charging'}]),[1,0,3]);
    e.health=1;e.circuit.phase='offline';assert.equal(phaseMask(mode,e),2);
  }
}
battle.reset('practice');
battle.enemy.z=30;
assert(battle.beginActiveLaugh());tick();battle.endActiveLaugh();
assert.deepEqual(voices,[]);
battle.player.pose=0;tick();
assert.deepEqual(voices,[1]);
for(let i=0;i<1200&&battle.breakLaugh;i++)tick();
assert.equal(stub.voiceKey,0);

// Exercise scheduling without requiring a browser or an audio device.
const nodes=[],listeners={},requests=[];
let clock;
class Context {
  constructor(){clock=this;}
  currentTime=1;
  state='running';
  createDynamicsCompressor(){return {threshold:{},knee:{},ratio:{},attack:{},release:{},connect(){}};}
  createGain(){return {connect(){},gain:{setTargetAtTime(v){this.value=v;},cancelScheduledValues(){}}};}
  createBufferSource(){return {connect(n){this.output=n;},start(at,offset){this.at=at;this.offset=offset;nodes.push(this);},stop(){this.stopped=true;}};}
  async decodeAudioData(data){assert(data.length>500);return {duration:24};}
}
const win={AudioContext:Context,addEventListener(key,fn){listeners[key]=fn;},async fetch(url){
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
assert.equal(nodes.length,6);
clock.currentTime=28.02;
mix.pause(true);mix.pause(true);
assert(nodes.slice(3).every(n=>n.stopped));
clock.currentTime=56;
mix.score('stonekeeper',3);mix.pause(false);mix.pause(false);
assert.equal(nodes.length,9);
for(const n of nodes.slice(-3)){
  assert.equal(n.at,56.02);
  assert(Math.abs(n.offset-3)<1e-6);
  assert.equal(n.output.gain.value,1);
}
mix.pause(true);mix.score('home');await flush();
assert.equal(nodes.length,9);
mix.pause(false);assert.equal(nodes.length,10);assert.equal(nodes.at(-1).offset,0);
await mix.say(1);assert.equal(mix.voiceKey,1);
mix.pause(true);assert.equal(nodes.at(-1).output.gain.value,0);
mix.pause(false);assert(nodes.at(-2).output.gain.value>0);
mix.configure({...DEFAULT_SETTINGS,muted:true});assert.equal(mix.voiceKey,0);
console.log('Audio OK: 13 themes, 40 cues, swing timing, stone recovery events, pause and resume, stage changes, break laugh, synchronized stems and cancellation.');
