import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {Battle} from '../src/battle.js';
import {ATTACK_STATS,ENEMY_STATS} from '../src/battle-values.js';
import {SAMURAI_MOVES,SAMURAI_STATS,beginBossSequence} from '../src/samurai.js';
// Real arena switching and lightning hit reactions run in verify_samurai_edge.mjs.
const neutral={x:0,z:0,heading:0,height:0,guarding:false,guardElapsed:0,invulnerable:false};
const originals=[.96,1.04,1.02,1.17];
for(let i=0;i<4;i++){
 const name=`Attack${i+1}`,stats=ATTACK_STATS[name];assert(Math.abs(stats.range/originals[i]-1.2)<1e-9);
 const b=new Battle();b.enemy.z=originals[i]*1.1+ENEMY_STATS.radius;b.beginAttack(name);b.resolveAttack(stats.times.at(-1),neutral);assert(b.enemy.health<b.enemy.maxHealth,'Extended front range did not hit');
 b.spawnEnemy();b.enemy.z=stats.range+ENEMY_STATS.radius+.01;b.beginAttack(name);b.resolveAttack(stats.times.at(-1),neutral);assert.equal(b.enemy.health,b.enemy.maxHealth,'Attack extends beyond new boundary');
}
assert.equal(ATTACK_STATS.RunAttack.range,1.2);assert.equal(ATTACK_STATS.AirAttack.range,1.665);
const report=[];
// Documented interruption thresholds, independent of localized attack names.
const baseResistance={double:[1,1],quick:[1,1],delay:[3,1],mixed:[3,1,3],thrust:[3],sweep:[3],heavy:[3],counter:[2]};
assert.deepEqual(new Set(Object.keys(SAMURAI_MOVES)),new Set(Object.keys(baseResistance)));
for(const phase of [1,2,3])for(const [pattern,base] of Object.entries(baseResistance)){
 const expected=[...base];
 if(pattern==='double'){
  if(phase>=2)expected.push(1,1,1);
  if(phase===3)expected.push(3);
 }else if(pattern!=='counter')for(let n=1;n<phase;n++)expected.push(1);
 for(const [index,resistance] of expected.entries()){
  const b=new Battle();b.reset('samurai');const e=b.enemy;
  Object.assign(e,{phase,x:0,z:1.5});beginBossSequence(b,pattern);
  const label=pattern+' phase '+phase+' hit '+(index+1);
  assert.equal(e.sequence.length,expected.length,label);
  for(let frame=0;frame<600&&!(e.moveIndex===index&&e.state==='windup');frame++)b.update(1/60,{...neutral,invulnerable:true});
  assert.equal(e.state,'windup',label);assert.equal(e.moveIndex,index,label);
  assert.equal(e.move.startupResilience,resistance,label);
  assert.equal(e.superArmor,resistance>=3,label);
  e.elapsed=e.hitAt-.01;
  assert.equal(b.impactEnemy(resistance,neutral),false,label);
  assert.equal(e.state,'windup',label);
  if(resistance<3){
   assert.equal(b.impactEnemy(resistance+1,neutral),true,label);
   assert.equal(e.state,'hurt',label);
   b.takeEvents();b.update(.05,{...neutral,invulnerable:true});
   assert(!b.takeEvents().some(event=>event.type==='bossSwing'),'Interrupted attack still lands: '+label);
  }
 }
}
for(const fps of [30,60,144]){
 for(const [name,moves] of Object.entries(SAMURAI_MOVES)){
  const b=new Battle();b.reset('samurai');b.enemy.x=0;b.enemy.z=1.7;b.enemy.heading=Math.PI;
  beginBossSequence(b,name);let elapsed=0;const swings=[];
  while(elapsed<8){
   const pose={...neutral,x:b.enemy.x+Math.sin(b.enemy.heading)*1.4,z:b.enemy.z+Math.cos(b.enemy.heading)*1.4,invulnerable:true};
   b.update(1/fps,pose);elapsed+=1/fps;
   for(const event of b.takeEvents())if(event.type==='bossSwing')swings.push({time:elapsed,label:event.label});
   if(swings.length===moves.length&&b.enemy.state==='recover')break;
  }
  assert.equal(swings.length,moves.length,`${fps}FPS ${name}: missing or repeated swing`);
  assert(Math.abs(swings[0].time-Math.max(1,name==='double'?1*.35/.45:moves[0].windup))<=1/fps+1e-8,name+' first hit at '+swings[0].time+'s ('+fps+'fps)');
  assert.equal(b.player.health,100,'Dodge immunity ignored by boss');report.push({fps,name,swings});
 }
 const b=new Battle();b.reset('samurai');b.enemy.z=1.5;b.enemy.heading=Math.PI;beginBossSequence(b,'delay');
 b.impactEnemy(3,neutral);assert.equal(b.enemy.state,'windup','Ordinary impact cancels armored attack');
 for(let n=0;n<6;n++)b.impactEnemy(1,neutral,'parry');
 assert.equal(b.enemy.state,'windup');assert(!('parryPoise' in b.enemy));
 b.enemy.health=b.enemy.maxHealth*.5;b.update(1/fps,{...neutral,invulnerable:true});assert.equal(b.enemy.pendingPhase,2);
 b.enemy.state='dead';b.enemy.health=0;b.enemy.elapsed=5;b.update(1/fps,neutral);assert.equal(b.enemy.maxHealth,SAMURAI_STATS.health);
 b.player.health=0;b.player.deadTime=3;b.update(1/fps,neutral);assert.equal(b.mode,'samurai');assert.equal(b.enemy.health,SAMURAI_STATS.health);
}
await fs.writeFile(new URL('../output/samurai-verification.json',import.meta.url),JSON.stringify({extendedFourAttackRanges:true,report},null,2));
console.log('SAMURAI_VERIFIED: range boundaries, eight sequences at 30/60/144FPS, armor/parry, second phase, respawn');
