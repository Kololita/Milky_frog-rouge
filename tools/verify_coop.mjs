import assert from 'node:assert/strict';
import {duration} from '../src/surge-stage.js';
import {RunProgress} from '../src/run-map.js';
import {ENCOUNTERS} from '../src/encounters.js';
import {Battle} from '../src/battle.js';
import {createCoopBattle,chooseTarget,scaleCoopEnemies} from '../src/coop-battle.js';
import {damageCoolingValve} from '../src/cooling.js';
import {shuffled} from '../src/mirror-circuit.js';

function pair(mode='stonekeeper',delay=0){
 const poses=[-1,1].map(x=>({x,z:0,heading:0,height:0,hp:100,invulnerable:true}));
 const queue=[];let frame=0,bytes=0;
 const duo=poses.map((pose,i)=>{
  const b=new Battle();b.reset(mode,{ascension:4});
  b.coop=createCoopBattle(b,i===0,m=>{
   const payload=JSON.stringify(m);bytes+=payload.length;
   queue.push({at:frame+delay,to:1-i,m:JSON.parse(payload)});
  },()=>({...pose}));
  const base=b.enemy.maxHealth,power=b.enemy.attackPower;
  scaleCoopEnemies(b.enemies);
  assert.equal(b.enemy.maxHealth,Math.round(base*250)/100);assert.equal(b.enemy.attackPower,power);
  b.coop.setPeer(poses[1-i]);
  return b;
 });
 function receive(){
  while(queue.length&&queue[0].at<=frame){
   const {to,m}=queue.shift();duo[to].coop.receive(m);
  }
 }
 return {duo,poses,receive,get bytes(){return bytes;},tick(n=1){
  for(let k=0;k<n;k++){
   frame++;receive();
   for(let i=0;i<2;i++){
    const b=duo[i];if(b.coop.finished)continue;
    poses[i].hp=b.player.health;b.update(1/60,poses[i]);
    b.coop.step(b.takeEvents());receive();
   }
  }
 }};
}
{
 const p=[{x:0,z:1,hp:10},{x:0,z:3,hp:10}],e={id:0,state:'idle',x:0,z:0};
 assert.equal(chooseTarget(e,p,0),p[0]);
 e.state='windup';p[0].z=6;p[1].z=1;
 for(const stage of ['windup','recover','transition','evade']){
  e.state=stage;assert.equal(chooseTarget(e,p,3),p[0]);
 }
 e.state='chase';assert.equal(chooseTarget(e,p,4),p[0]);assert.equal(chooseTarget(e,p,4.5),p[1]);
 p[1].hp=0;assert.equal(chooseTarget(e,p,4.6),p[0]);
}
// The first accepted grab owns this enemy through the landing. Both clients
// can be behind it while the guest is still looking at an earlier frame.
for(const first of ['simultaneous','guest']){
 const {duo:[h,g],poses,tick}=pair('stonekeeper',3);
 for(const b of [h,g])Object.assign(b.enemy,{x:0,z:1,heading:0,state:'idle'});
 for(const pose of poses)Object.assign(pose,{x:0,z:0});
 let starts=0;
 assert(g.beginBackThrow(poses[1],()=>{starts++;}));
 assert(!g.backThrow);
 if(first==='simultaneous')assert(h.beginBackThrow(poses[0],()=>{starts++;}));
 else{
  tick(3);assert(h.enemy.remoteThrow);
  assert(!h.beginBackThrow(poses[0],()=>{starts++;}));
 }
 tick(8);
 assert.equal(starts,1);
 assert.equal(Boolean(h.backThrow),first==='simultaneous');
 assert.equal(Boolean(g.backThrow),first==='guest');
 const before=h.enemy.health;
 tick(100);
 assert(h.enemy.health<before);
 const landed=h.enemy.health;
 tick(80);
 assert.equal(h.enemy.health,landed);
 assert(!h.backThrow&&!g.backThrow&&!h.enemy.remoteThrow);
}
console.log('Exclusive back throw OK: simultaneous inputs, guest reservation, single hit and release');
for(const lag of [0,1,3,5]){
 const test=pair('stonekeeper',lag),[h,g]=test.duo;
 for(const b of test.duo)Object.assign(b.enemy,{x:0,z:1,heading:Math.PI});
 for(const p of test.poses){p.x=0;p.invulnerable=false;}
 Object.assign(test.poses[1],{guarding:true,guardElapsed:.045,guardPerfectScale:1,guardToken:18});
 h.coop.ai=true;h.coop.local=test.poses[0];h.strikePlayer(test.poses[1],h.enemy.stats.moves[0]);h.coop.ai=false;
 assert(h.player.health<100);test.receive();test.tick(lag);
 assert.equal(g.player.health,100);assert(g.player.counterReady,'guest perfect block');
 assert(!h.player.counterReady);assert.equal(g.player.pose,46.04);
}
// An incoming burst on the guest is guarded there. Its recoil must also
// cancel the host's active attack, without giving the host counter energy.
{
 const t=pair('surge',2),[h,g]=t.duo;
 h.surge.enter(h,3);h.enemy.z=2;h.surge.forced='burst';h.surge.next=0;
 Object.assign(t.poses[1],{x:0,invulnerable:false,guarding:true,guardElapsed:.055,guardPerfectScale:1});
 t.poses[0].z=-8;
 t.tick(108);
 assert.ok(g.player.counterReady&&!h.player.counterReady,'guest-only gold');
 assert.equal(h.enemy.state,'dazed');assert.equal(g.enemy.state,'dazed');
 assert.equal(h.surge.active,null);
}
for(const mode of [...ENCOUNTERS.keys()].filter(id=>id!=='practice')){
 const t=pair(mode,2),[h,g]=t.duo;
 for(let step=0;step<1800;step++){
  if(mode==='surge'&&(step===180||step===860)){
    // Force each threshold through the real damage path. The shared pool clamps overkill.
    h.damageEnemy(h.enemy,1e6,{origin:t.poses[0],impactLevel:1});
  }else if(step===180)h.enemy.health*=.7;
  else if(step===860)h.enemy.health*=.35;
  t.poses[0].x=Math.sin(step*.012)*3;t.poses[1].x=-t.poses[0].x;
  t.poses[0].z=Math.cos(step*.012)*3;t.poses[1].z=-t.poses[0].z;
  const before=h.enemies.map(e=>({state:e.state,aim:e.aggro?.id}));
  t.tick();
  if(mode==='surge'){
   const relay=180+60*duration.relay,union=860+60*duration.union;
   const phaseAt=f=>f<relay?1:f<union?2:3;
   if(Math.abs(step-relay)<=5||Math.abs(step-union)<=5)continue;
   assert.equal(h.surge.phase,phaseAt(step));assert.equal(g.surge.phase,h.surge.phase);
   assert.equal(g.enemies.length,h.enemies.length);
  }
  for(const e of h.enemies){
   if(['windup','transition','recover'].includes(before[e.id].state))assert.equal(e.aggro?.id,before[e.id].aim);
   assert(Number.isFinite(e.x+e.z+e.heading+e.health),mode);
   const replica=g.enemies[e.id];
   if(replica.state==='transition'&&mode==='samurai')assert(Number.isFinite(replica.transitionDuration+replica.transitionStrikeAt)&&replica.transitionDuration>0);
   if(mode==='cinderWarden'&&step>4)assert.equal(replica.waterZones,g.coolingValves);
   if(step>4)assert(Math.hypot(e.x-replica.x,e.z-replica.z)<2.5,mode+' drift');
  }
 }
 for(const e of g.enemies){e.field=null;h.enemies[e.id].field=null;g.damageEnemy(e,1e6,{origin:t.poses[1],impactLevel:0});}
 t.tick(15);assert(h.allDefeated&&g.allDefeated&&h.coop.finished&&g.coop.finished,mode+' clear');
 console.log(mode,'30s, 2 frames latency',Math.round(t.bytes/30000),'KB/s');
}
{
 // Backpressure may discard any number of world packets. A fresh, complete
 // sample must clear attacks, optional fields and effects even after a gap.
 const [h,g]=pair('scythemoth').duo;
 const packets=[];
 h.coop=createCoopBattle(h,true,m=>packets.push(JSON.stringify(m)),()=>({x:0,z:0}));
 h.coop.setPeer({x:1,z:1,hp:100});
 h.enemy.field=shuffled(()=>.12);
 h.enemy.move={motion:'test-swing',prepare:.3,swing:.2};
 h.coop.step([]);
 const receive=i=>g.coop.receive(JSON.parse(packets[i]));
 receive(0);
 assert(g.enemy.field&&g.enemy.move);
 for(let i=1;i<=12;i++){
  h.enemyTime+=.05;
  h.enemy.x=i*.2;
  h.enemy.field=h.enemy.move=null;
  h.coop.step([]);
 }
 assert.equal(packets.length,13);
 receive(12);receive(10);
 assert.equal(g.enemy.x,h.enemy.x);
 assert.equal(g.enemy.move,null);assert.equal(g.enemy.field,null);
 h.enemy.health=0;h.enemy.state='dead';h.coop.step([]);receive(13);
 assert(g.coop.finished&&g.allDefeated);
 console.log('World snapshots OK: burst loss, stale packet, cleared attack, final settlement');
}
{
 const t=pair('cinderWarden'),[h,g]=t.duo;
 damageCoolingValve(g,g.coolingValves[0],5000);t.receive();t.tick(2);assert.equal(h.coolingValves[0].health,0);assert.equal(g.coolingValves[0].health,0);
}
{
 const t=pair('scythemoth'),[h,g]=t.duo;
 h.enemy.field=shuffled(()=>.12);h.coop.step([]);t.receive();
 const m=h.enemy.field.mirrors[0],angle=m.turn;
 g.coop.mirror(g.enemy,g.enemy.field.mirrors[0]);h.coop.mirror(h.enemy,m);t.receive();assert.equal(m.turn,(angle+1)%4);
}
{
 const t=pair(),[h,g]=t.duo;
 h.player.health=0;t.tick(240);assert(!h.coop.finished&&!h.player.health);g.player.health=0;t.tick(3);
 assert(h.coop.finished&&g.coop.finished);
}
{
 const foes=[{maxHealth:120,attackPower:11}];
 scaleCoopEnemies(foes,[80]);
 assert.equal(foes[0].maxHealth,250);
 assert.equal(foes[0].attackPower,11);
 const e={id:0,x:0,z:0,state:'idle'};
 const players=[{x:-1,z:0,hp:5},{x:2,z:0,hp:5}];
 chooseTarget(e,players,0);
 Object.assign(e.aggro,{lastAttacker:1,hitAt:4.9});
 e.plannedMove={combo:true};
 assert.equal(chooseTarget(e,players,5.5),players[0]);
 e.plannedMove=null;
 assert.equal(chooseTarget(e,players,5.6),players[1]);
}
for(const who of [0,1]){
 const t=pair('raider',3),[h,g]=t.duo;
 t.duo[who].player.health=0;t.tick(15);
 const b=t.duo[1-who];
 b.damageEnemy(b.enemy,1e6,{impactLevel:0,origin:t.poses[1-who]});t.tick(12);
 assert(h.coop.finished&&g.coop.finished);
 assert.equal(t.duo[who].player.health,Math.round(t.duo[who].maxHealth*.25));
}
{
 const t=pair('stonekeeper',3),[h,g]=t.duo;
 const move=Object.assign(Object.create(h.enemy.stats.moves[0]),{groundTarget:{x:1,z:0},reach:4,halfAngle:Math.PI});
 h.coop.strike(h.enemy,move,{x:1,z:0,heading:0});t.tick(3);
 assert.equal(g.player.health,100,'guest dodge on displayed frame');
 t.poses[1].invulnerable=false;
 h.coop.strike(h.enemy,move,{x:1,z:0,heading:0});t.tick(3);
 assert(g.player.health<100&&Number.isFinite(g.player.health),'inherited damage reached guest');
}
// Drive each pair through complete maps with different inventories and wallets.
// The host publishes the event id, while the room outcomes stay local.
let rooms=0,events=0,ambushes=0;
for(let i=0;i<60;i++){
 const runs=['metal','wood'].map(ultimate=>new RunProgress(String(280000000+i),{ultimate,ascension:i%6}));
 const [h,g]=runs;
 g.gold=0;h.gold=500;
 while(h.status!=='won'){
  const doors=h.available().map(n=>n.id);
  assert.deepEqual(g.available().map(n=>n.id),doors);
  const id=doors[(i+h.layer)%doors.length];
  for(const r of runs)assert(r.select(id));
  rooms++;
  if(h.selected.type==='event'){
   events++;
   for(const r of runs)assert(r.beginEvent({canHinge:r===h,canTrim:r===h}));
   g.selected.eventId=h.selected.eventId;
   if(h.selected.eventId==='ambush'){
    ambushes++;
    for(const r of runs)r.replaceRoom(r.selected,{type:'monster'});
   }else{for(const r of runs)assert(r.finishEvent());continue;}
  }
  if(h.selected.type==='rest'){for(const r of runs)assert(r.beginRest()&&r.finishRest());continue;}
  if(h.selected.type==='shop'){for(const r of runs)assert(r.beginShop()&&r.finishShop());continue;}
  assert.equal(h.selected.encounter,g.selected.encounter);
  for(const r of runs){
   assert(r.begin());
   assert(r.finish(true,1,{healthDamaged:r===h,aftermath:true}));
   if(r.aftermath.kind==='trophy')assert(r.openAftermath()&&r.finishAftermath());
   else{
    if(r===g)assert(r.openAftermath());
    assert(r.leaveAftermath());
   }
  }
  assert.deepEqual(h.path,g.path);
 }
 assert.equal(g.status,'won');
}
console.log('COOP OK',rooms,'rooms',events,'events',ambushes,'ambushes');
