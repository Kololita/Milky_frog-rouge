import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {createCoopBattle,scaleCoopEnemies} from '../src/coop-battle.js';
import {TidalWater} from '../src/surge-water.js';
import {sample,tunes} from '../src/surge-shape.js';
import {phaseMask} from '../src/game-audio.js';
const hero={x:0,z:0,height:0,heading:0,hp:100};
function start(phase=1,key,d=2){
 const b=new Battle();b.reset('surge',{ascension:4});
 const s=b.surge;s.seed=4920;
 if(phase>1)s.enter(b,phase);
 if(key){
   s.forced=key;s.next=0;const e=b.enemy;e.x=0;e.z=d;
 }
 return b;
}
function frames(b,n,p=hero,fps=60){
 const events=[];for(let i=0;i<n;i++){b.update(1/fps,p);events.push(...b.takeEvents());}return events;
}
{
 const w=new TidalWater();
 for(let x=0;x<7;x++)w.stamp('water',{x,z:0},1.25,0);
 assert.ok(w.wet(hero,0));w.stamp('arc',hero,0,1);
 assert.ok(w.pulse({x:3,z:0},w.hot[0],1.59));
 assert.ok(!w.pulse({x:5,z:0},w.hot[0],1.59));
 w.stamp('dry',{x:5,z:0},.56,1.62);
 assert.ok(w.wet({x:6,z:0},1.64));assert.ok(!w.wet({x:5,z:0},1.64));
 const wire=new TidalWater();wire.restore(w.history,w.serial);
 assert.deepEqual(w.end,wire.end);assert.ok(!w.wet(hero,1.86));
}
for(const fps of [30,60,120]){
 for(const k of Object.keys(tunes)){
   const far=['rail','seed','divide'].includes(k),b=start(3,k,far?7.4:2.12);
   const events=frames(b,Math.round(fps*2.7),{...hero,guarding:true,guardElapsed:.05},fps);
   if(k==='drop'){assert.ok(events.some(x=>x.type==='playerHit'));continue;}
   const block=events.find(x=>x.type==='blocked');
   assert.equal(block?.grade,'perfect',k+' '+fps);
   assert.equal(block.counterReady,!far,k);
   if(k!=='seed')assert.ok(b.surge.hint.includes('完美格挡'),k);
   if(k==='tide'||k==='divide')assert.equal(b.surge.water.area(b.enemyTime),0);
 }
}
{
 const b=start(3,'tide');frames(b,112,{...hero,height:1.25});
 assert.equal(b.player.health,b.maxHealth);assert.ok(b.surge.water.area(b.enemyTime)>5);
}
{
 const b=start(3,'burst',2.2),p={...hero};
 frames(b,15,p);
 b.damageEnemy(b.enemy,24,{origin:p,impactLevel:3,source:'slam'});
 frames(b,12,p);assert.equal(b.enemy.move.vents,1);
 p.z=-2.08;frames(b,82,p);
 assert.equal(b.player.health,b.maxHealth,'deformation moves the blast edge inside the player');
}
for(const k of ['seed','burst']){
 const b=start(3,k,k==='seed'?7:2);
 b.surge.pool(hero,1.5);b.surge.pool({x:7,z:2},1.3);
 frames(b,108);assert.equal(b.player.health,b.maxHealth);assert.ok(!b.surge.water.wet(hero,b.enemyTime));
 assert.ok(b.surge.water.wet({x:7,z:2},b.enemyTime));
}
{
 const b=start(3,'divide',7);const events=frames(b,170);
 assert.equal(events.filter(e=>e.type==='playerHit').length,2);
 assert.ok(b.surge.water.area(b.enemyTime)>9);
}
{
 const b=start(),s=b.surge;
 const hit={origin:hero,impactLevel:2,source:'slam'};
 b.damageEnemy(b.enemy,9999,hit);assert.equal(s.hp,s.floor);
 frames(b,106);assert.equal(b.enemies.length,2);assert.equal(phaseMask('surge',b.enemy),1);
 assert.ok(b.damageEnemy(b.enemy,17,hit)>0);assert.equal(b.damageEnemy(b.enemies[1],17,hit),0);
 frames(b,1);b.damageEnemy(b.enemies[1],9999,hit);frames(b,106);
 assert.equal(b.enemies.length,1);assert.equal(phaseMask('surge',b.enemy),3);
 b.damageEnemy(b.enemy,9999,hit);assert.ok(b.allDefeated);
}
{
 const duo=[start(),start()],queue=[],poses=[{...hero,x:1,invulnerable:true},{...hero,x:-1,invulnerable:true}];
 for(const [i,b] of duo.entries()){
   scaleCoopEnemies(b.enemies);
   b.coop=createCoopBattle(b,i===0,m=>queue.push([1-i,JSON.parse(JSON.stringify(m))]),()=>poses[i]);
   b.coop.setPeer(poses[1-i]);
 }
 const [host,peer]=duo;
 for(let j=0;j<1000;j++){
   if(j===250||j===670)peer.damageEnemy(peer.enemy,10000,{origin:poses[1],impactLevel:1});
   duo.forEach((b,i)=>{b.update(1/60,poses[i]);b.coop.step(b.takeEvents());});
   while(queue.length){const [i,m]=queue.shift();duo[i].coop.receive(m);}
   if(j===480||j===970){
     assert.equal(host.surge.phase,j===480?2:3);assert.equal(peer.surge.phase,host.surge.phase);
     assert.equal(host.enemy.health,peer.enemy.health);assert.equal(host.enemies.length,peer.enemies.length);
     assert.deepEqual(host.surge.water.end,peer.surge.water.end);
     for(const e of peer.enemies)assert.ok(Number.isFinite(sample(e).r));
   }
 }
}
console.log('Surge OK: 9 attacks at 30/60/120 Hz, parry and gold, jumping, water/steam, bounded conduction, shared HP, co-op split and fusion.');
