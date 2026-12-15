import {jumpClearance} from '../src/combat.js';
import assert from 'node:assert/strict';
import {MONSTER_STATS} from '../src/monster-catalog.js';
import {launchEnemyProjectiles} from '../src/enemy-projectiles.js';
import {Battle} from '../src/battle.js';
for(const stats of Object.values(MONSTER_STATS)){
 for(const move of stats.moves.filter(m=>m.kind==='projectile')){
  const heading=.35;
  const enemy={heading,x:0,z:0,radius:.4,attackPower:7,damageMultiplier:1};
  const b={enemy,enemyProjectiles:[],nextEnemyProjectileId:0,emit(){}};
  launchEnemyProjectiles(b,move,{x:-3,z:-1});
  assert.equal(enemy.heading,heading);
  assert.equal(b.enemyProjectiles.length,move.projectile.count);
  for(const [i,shot] of b.enemyProjectiles.entries())
   assert.equal(shot.heading,heading+(i-(move.projectile.count-1)/2)*move.projectile.spread);
 }
}
const pose={x:0,z:0,height:0,heading:0,invulnerable:true};
for(const fps of [30,60,144]){
 const b=new Battle();b.reset('scythemoth');
 const e=b.enemy;
 Object.assign(e,{x:0,z:9.35,heading:Math.PI});
 for(let i=0;i<fps*1.55;i++)b.update(1/fps,{...pose,z:3});
 assert.equal(e.state,'dazed');assert(e.plateReady[0]>14);assert.equal(e.move,null);
 assert(!b.takeEvents().some(ev=>ev.type==='monsterSwing'));
 b.reset('scythemoth');
 Object.assign(b.enemy,{x:0,z:1.5,heading:Math.PI});
 const seen=new Set();
 for(let i=0;i<fps*26;i++){
  b.update(1/fps,pose);
  for(const event of b.takeEvents())if(event.type==='monsterSwing')seen.add(event.label);
 }
 assert.deepEqual(seen,new Set(['探枝','剪草','合电','翻钩','落霆']));
}
for(const fps of [30,60,144]){
 for(const distance of [1.5,3.25,12]){
  const b=new Battle();b.reset('scythemoth');
  Object.assign(b.enemy,{x:0,z:distance,heading:Math.PI});
  const hits=[];
  b.strikePlayer=(_,m)=>hits.push(m.label);
  for(let j=0;j<fps*(distance===1.5?6:distance===12?4:3);j++)b.update(1/fps,pose);
  if(distance===1.5)assert.deepEqual(hits,['探枝','剪草','合电','翻钩','落霆']);
  if(distance===3.25)assert.equal(hits.filter(n=>n==='闪隙').length,1);
  if(distance===12){
   assert.deepEqual(b.takeEvents().filter(e=>e.type==='enemyProjectileReleased').map(e=>e.label),['离羽']);
   assert.equal(hits.filter(label=>label==='落雷').length,1);
  }
 }
 for(const offset of [0,3]){
  const b=new Battle();b.reset('scythemoth');
  Object.assign(b.enemy,{x:0,z:10,nextVolley:99,heading:Math.PI});
  const target={...pose,x:1,z:-1,invulnerable:false,guarding:true,guardElapsed:.04};
  b.update(1/fps,target);
  assert.equal(b.enemy.move.label,'落雷');
  assert.equal(b.enemy.hitAt,1);
  const hp=b.player.health;
  target.x+=offset;
  for(let i=0;i<fps;i++)b.update(1/fps,target);
  assert.equal(b.enemy.groundLightning.x,1);
  assert.equal(b.enemy.groundLightning.z,-1);
  assert.equal(b.player.health<hp,offset===0);
  assert.equal(b.enemyProjectiles.length,0);
 }
 for(const lead of [0,.22,.48,.74]){
  const b=new Battle();b.reset('scythemoth');
  Object.assign(b.enemy,{x:0,z:5,heading:Math.PI,plannedMove:{index:5,priority:true}});
  const target={...pose,invulnerable:false,guarding:true,guardElapsed:.04};
  const hp=b.player.health;
  for(let j=0;j<fps*5.1;j++){
   const waves=b.enemy.groundPulses;
   if(lead&&waves)target.height=Math.max(...waves.map(w=>jumpClearance('Jump',b.enemyTime-w.at-w.z/6.5+lead,1.5)));
   b.update(1/fps,target);
  }
  assert.equal(b.enemy.groundPulses.filter(w=>w.spent).length,lead?0:3);
  assert.equal(b.player.health===hp,!!lead);
 }
 const b=new Battle();b.reset('stonekeeper');
 const smash=b.enemy.stats.moves.find(m=>m.motion==='smash');
 Object.assign(b.enemy,{state:'recover',move:smash,elapsed:0,recovery:2.8,heading:0,x:0,z:1});
 for(let j=0;j<fps*2;j++)b.update(1/fps,pose);
 const events=b.takeEvents().filter(e=>e.type==='stoneUpheaval');
 assert.equal(events.length,1);assert.equal(events[0].radius,3.2);
}
for(const guarding of [false,true]){
 const b=new Battle();b.reset('scythemoth');
 const attack=b.enemy.stats.moves[0];
 Object.assign(b.enemy,{x:0,z:1,heading:Math.PI});
 Object.assign(b.player,{pose:2,rageUntil:2});
 const target={...pose,guarding,guardElapsed:.4,invulnerable:false};
 b.strikePlayer(target,attack,0,b.enemy,true);
 assert.equal(b.player.pose,1);assert(!b.breakLaugh);
 b.time=3;b.strikePlayer(target,attack,0,b.enemy,true);
 assert(b.breakLaugh);
}
console.log('induction, rage and hammer extraction OK');
