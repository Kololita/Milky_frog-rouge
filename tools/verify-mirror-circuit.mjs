import assert from 'node:assert/strict';
import {TargetLock} from '../src/world-camera.js';
import {Battle} from '../src/battle.js';
import {routes,layout,shuffled,trace,nearestMirror,turnMirror} from '../src/mirror-circuit.js';
import {groundFold} from '../src/induction.js';
import {intersection,surgeContact} from '../src/stone-surge.js';
import {faultCenter} from '../src/stone-fissure-effects.js';

for(const hit of [{source:'melee'},{source:'wave',delivery:'ranged'},{source:'siphon',ignoreReduction:true},{source:'thorns',credited:false}]){
 const b=new Battle();b.reset('scythemoth');
 const e=b.enemy,strike=()=>b.damageEnemy(e,20,{impactLevel:0,...hit});
 const shielded=strike();
 e.circuit.onStun(b.enemyTime,e.health);
 const exposed=strike();
 assert(exposed>0&&Math.abs(shielded-exposed*.1)<.006);
 e.field={};assert.equal(strike(),0);e.field=null;
 e.circuit.phase='rebooting';assert.equal(strike(),exposed);
 e.circuit.onWake();assert.equal(strike(),shielded);
}

assert.equal(routes.length,25);
assert.equal(new Set(routes.map(JSON.stringify.bind(JSON))).size,25);
for(let i=0;i<25;i++){
 const solution=layout(i);
 assert.equal(solution.length,[4,5,6,5,6][i%5]);
 const beam=trace(solution);
 assert(beam.solved);
 assert.deepEqual(beam.points.slice(1),solution);
 const {x,z}=solution[0].source;
 assert(Math.abs(Math.hypot(x,z)-17.78)<1e-8);
 const tower=Math.atan2(x,z)*8/Math.PI;
 assert(Math.abs(tower-Math.round(tower))<1e-8);
 for(const m of solution){
  assert(m.turn>=0&&m.turn<4);
  assert(Math.hypot(m.x,m.z)<15);
  for(const n of solution)if(n!==m)assert(Math.hypot(m.x-n.x,m.z-n.z)>3.24);
 }
 for(let j=0;j<3;j++){
  const f=shuffled(()=> (i+(j+.5)/3)/25);
  assert.equal(f.index,i);assert(!f.solved);
  assert(f.mirrors.every((m,k)=>m.turn!==solution[k].turn));
  const e={field:f,elapsed:2};
  for(const [k,m] of f.mirrors.entries()){
   const turns=(solution[k].turn-m.turn+4)%4;
   for(let t=0;t<turns;t++)turnMirror(e,m);
  }
  assert.equal(f.brokenAt,2);
 }
}
const pose={x:0,z:0,height:0,heading:0,invulnerable:true};
for(const fps of [30,60,144]){
 const b=new Battle();b.reset('scythemoth');
 const e=b.enemy,lock=new TargetLock();
 assert.equal(b.mirrorMoveScale,1);
 assert(lock.toggle(e));
 Object.assign(e,{x:0,z:5.8,heading:0,move:e.stats.moves[5],state:'windup'});
 assert(groundFold(b,e));assert.equal(e.state,'dazed');
 const step=()=>b.update(1/fps,pose);
 step();assert.equal(e.powered,false);
 assert.equal(e.circuit.nextAttempt,30);
 assert.equal(e.circuit.dischargeHealth*.5,e.health/2);
 const threshold=e.circuit.dischargeHealth*.5;
 Object.assign(e,{state:'idle',decisionSeed:1,health:threshold+1});
 b.enemyTime=30;step();assert(!e.field);
 b.stunEnemy(e,1);assert.equal(e.circuit.dischargeHealth*.5,threshold);assert.equal(e.circuit.nextAttempt,30);
 b.enemyTime=29;e.health=threshold;e.state='idle';step();assert(!e.field);
 Object.assign(e,{state:'idle',decisionSeed:1,health:threshold});
 b.enemyTime=e.circuit.nextAttempt;step();
 assert(e.field);assert.equal(e.state,'charging');
 assert.equal(b.mirrorMoveScale,2);
 lock.update({},pose,1/fps);
 assert.equal(lock.target,null);
 assert.equal(lock.toggle(e),false);
 for(let k=0;k<2*fps;k++)step();
 assert(e.height>5&&Math.abs(e.health-threshold-e.maxHealth*.007*(2+1/fps))<1e-6);
 const push=b.separation(pose);assert(Number.isFinite(push.x)&&Math.hypot(push.x,push.z)>1);
 b.waves.push({x:0,z:-2,heading:0,range:8,travel:0});
 b.updateWaves(1/fps);
 assert.equal(b.waves.length,0);assert.equal(b.enemyProjectiles.length,1);
 assert.equal(b.enemyProjectiles[0].heading,Math.PI);
 b.stunEnemy(e,3);assert.equal(e.state,'charging');
 const solution=layout(e.field.index);
 for(const [i,m] of e.field.mirrors.entries()){
  assert.equal(nearestMirror(e,m),m);
  while(m.turn!==solution[i].turn)turnMirror(e,m);
 }
 assert(e.field.solved);
 assert.equal(b.mirrorMoveScale,2);
 assert.equal(lock.toggle(e),false);
 const health=e.health;
 b.takeEvents();
 for(let k=1;k<=2*fps+1;k++){
  step();
  if(k/fps<=1.1)assert.equal(e.height,5.8);
  if(k/fps>1.2&&k/fps<1.5)assert(e.height>5.8);
  if(k/fps>=1.8&&k/fps<1.82)assert(e.height>3.9&&e.height<4.4);
  if(k/fps<2)assert.equal(e.state,'charging');
  if(k/fps===2)assert.equal(e.height,0);
 }
 assert.equal(e.health,health);
 assert.deepEqual(b.takeEvents().map(e=>e.type).filter(type=>type.startsWith('mantis')),['mantisShock','mantisCrash']);
 assert.equal(b.mirrorMoveScale,1);
 assert(lock.toggle(e));
 assert.equal(e.state,'dazed');assert(!e.field);
 for(let k=0;k<6*fps;k++)step();
 assert(e.powered);
 e.health=312;
 const now=b.enemyTime;
 assert(b.impactEnemy(3,{x:0,z:0,ignoreImpactResistance:true}));
 assert.equal(e.state,'knockback');
 assert.equal(e.circuit.dischargeHealth,312);
 assert.equal(e.circuit.nextAttempt,now+30);
 e.health=250;
 for(let k=0;k<fps*3;k++)step();
 assert(!e.powered);
 assert.equal(e.circuit.dischargeHealth,312);
 assert.equal(e.circuit.nextAttempt,now+30);
}
const times=[true,false].map(powered=>{
 const b=new Battle();b.reset('scythemoth');
 if(!powered)b.enemy.circuit.onStun(0,b.enemy.health);
 Object.assign(b.enemy,{x:0,z:1.6,heading:Math.PI});
 b.update(1/60,pose);
 assert.equal(b.enemy.state,'windup');
 return b.enemy.hitAt;
});
assert(Math.abs(times[1]-1.5*times[0])<1e-8);
const f={x:0,y:0,z:0,w:1},wet=()=>true;
for(const event of [{x:0,z:0,radius:3.2,at:4},{x:0,z:0,length:20,impactOffset:0,heading:Math.PI/2,at:4}]){
 const hit=intersection(f,10,event,wet);
 assert(hit&&Math.abs(hit.origin)<1);
 assert(!intersection(f,10,event,()=>false));
 for(const z of [-4,4]){
  let hits=0;
  const battle={strikePlayer:(_,m)=>{assert.equal(m.element,'water');hits++;}};
  const pulse={x:hit.origin,y:hit.at};
  for(let t=4;t<=6;t+=1/60)surgeContact(f,10,pulse,t,{x:faultCenter(z,10),z},battle,wet);
  assert.equal(hits,1);
 }
}
assert(!intersection(f,10,{x:9,z:0,radius:3.2,at:0},wet));
console.log('25 mirror routes, reboot, grounding and surge tests passed');
