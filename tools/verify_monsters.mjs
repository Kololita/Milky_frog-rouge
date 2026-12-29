import assert from 'node:assert/strict';
import * as THREE from 'three';
import {Battle} from '../src/battle.js';
import {canBackThrow} from '../src/back-throw.js';
import {ENCOUNTER_POOLS,chooseElite} from '../src/encounter-formations.js';
import {generateRunMap,NODE_LABELS} from '../src/run-map.js';
import {createEnemyView} from '../src/enemy-view.js';
const pose={x:0,z:0,heading:0,height:0,invulnerable:true};
for(const fps of [30,60,144])for(const id of ['shellbug','lantern','stonekeeper','scythemoth']){
 const b=new Battle();b.reset(id);const e=b.enemy;e.x=0;e.z=b.enemyStats.stopDistance;e.heading=Math.PI;
 const camera=new THREE.PerspectiveCamera(),view=createEnemyView(new THREE.Scene());
 let swings=0,windups=0;
 for(let i=0;i<fps*14;i++){
  b.update(1/fps,pose);view.update(b,camera,1/fps);swings+=b.takeEvents().filter(event=>event.type==='monsterSwing').length;
  assert(Number.isFinite(e.x+e.z+e.heading));assert(Math.hypot(e.x,e.z)>=e.radius+.4-1e-6,'Lunge tunnels through player');
  if(e.state==='windup'){
   windups++;
   assert.equal(e.superArmor,id==='stonekeeper'||e.move.startupResilience>=3,id+' '+e.move.label+' startup armor');
  }
  assert.equal(view.body.visible,false);assert(view.monsterVisuals.entries[id].root.visible);
  if(e.state==='recover')assert.equal(e.superArmor,id==='stonekeeper',id+' recovery armor');
 }
 assert(swings>=2,`${id} never attacks`);assert.equal(b.player.health,100);
 assert(windups>0,id+' missing windup');
 // Lantern is the non-humanoid exception. Check gameplay from both sides at rest.
 const target=new Battle();target.reset(id);const enemy=target.enemy;
 const allowed=id==='lantern'||id==='stonekeeper';
 assert.equal(enemy.backThrowable,allowed,id);
 const point=d=>({...pose,x:enemy.x+d*Math.sin(enemy.heading),z:enemy.z+d*Math.cos(enemy.heading)});
 assert.equal(canBackThrow(point(-.9),enemy),allowed,id+' rear throw');
 assert.equal(canBackThrow(point(.9),enemy),false,id+' front throw');
}
for(const id of ['shellbug','lantern','stonekeeper','scythemoth']){
 const b=new Battle();b.reset(id);const e=b.enemy;e.z=b.enemyStats.stopDistance;e.heading=Math.PI;
 for(let i=0;i<600&&e.state!=='windup';i++)b.update(1/60,pose);
 assert.equal(e.state,'windup');const threshold=e.move.startupResilience;
 assert(!b.impactEnemy(threshold,pose),id+' interrupted at resistance');
 assert.equal(b.impactEnemy(threshold+1,pose),id!=='stonekeeper',id+' interruption above resistance');
 assert.equal(e.state,id==='stonekeeper'?'windup':'hurt',id);
 const before=e.health;e.z=1;b.beginAttack('AirAttack');b.resolveAttack(.5,{...pose,invulnerable:false,landed:true});assert(e.health<before);
}
const seenElites=new Set();
for(let seed=0;seed<100;seed++){
 const map=generateRunMap(seed);
 assert(map.rows[0].every(node=>node.encounter===null));
 // Elite encounters are rolled on entry and exclude the previous elite.
 const elites=map.nodes.filter(node=>node.type==='elite');
 assert(elites.length>0);
 for(const node of elites){
  assert.equal(node.encounter,null);
  const id=chooseElite(node);seenElites.add(id);
  assert(ENCOUNTER_POOLS.elite.includes(id));assert.equal(chooseElite(node),id);
  const next=chooseElite(node,id);
  assert(ENCOUNTER_POOLS.elite.includes(next));assert.notEqual(next,id);
 }
 assert.equal(map.rows.at(-1)[0].encounter,'samurai');
 for(const node of map.nodes)assert.equal(node.name,NODE_LABELS[node.type]);
}
assert.deepEqual(seenElites,new Set(ENCOUNTER_POOLS.elite));
console.log('MONSTERS_VERIFIED: 4 distinctive models/controllers at 30/60/144FPS, attacks, no tunneling, armor openings, impact/backthrow rules and diverse seeded maps');

for(const mode of ['mirror-spitter','mirror-lantern','spitter-raider','spitter-shellbug','raider-lantern']){
 const b=new Battle();b.reset(mode);
 const support=b.enemies.find(e=>e.stats.combatRole==='ranged');
 for(const e of b.enemies)Object.assign(e,{x:e.id*.9,z:e===support?9:e.stats.combatRole==='ranged'?8:1.5});
 let shots=0;
 for(let i=0;i<1800;i++){
  b.update(1/60,pose);
  shots+=b.takeEvents().filter(ev=>ev.type==='enemyProjectileReleased'&&ev.enemy.stats.combatRole==='ranged').length;
  assert(Math.hypot(support.x,support.z)<13,mode+' retreated beyond support range');
 }
 assert(shots>=3&&shots<=6,mode+' support volleys: '+shots);
}
