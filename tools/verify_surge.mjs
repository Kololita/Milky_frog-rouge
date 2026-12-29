import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {createCoopBattle,scaleCoopEnemies} from '../src/coop-battle.js';
import {TidalWater,CELL,GRID,SPAN} from '../src/surge-water.js';
import {jumpClearance} from '../src/combat.js';
import {DODGE_TUNING,dodgeProgress} from '../src/dodge.js';
import {sample,tunes,dist} from '../src/surge-shape.js';
import {stagePose,shelves} from '../src/surge-stage.js';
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
{
 const b=start(),r=e=>[e.resistances.fire,e.resistances.water,e.resistances.electric];
 assert.deepEqual(r(b.enemy),[32,20,10]);
 b.surge.enter(b,2);
 assert.deepEqual(b.enemies.map(r),[[20,10,32],[10,32,20]]);
 b.surge.enter(b,3);assert.deepEqual(r(b.enemy),[32,32,32]);
}
function frames(b,n,p=hero,fps=60){
 const events=[];for(let i=0;i<n;i++){b.update(1/fps,p);events.push(...b.takeEvents());}return events;
}
{
 const w=new TidalWater();
 for(let x=0;x<7;x++)w.stamp('water',{x,z:0},1.25,0);
 assert.ok(w.wet(hero,0));w.stamp('arc',hero,0,1);
 assert.ok(!w.pulse({x:3,z:0},w.hot[0],1.9));
 assert.ok(!w.pulse({x:5,z:0},w.hot[0],1.9));
 w.stamp('dry',{x:5,z:0},.56,1.62);
 assert.ok(w.wet({x:6,z:0},1.64));assert.ok(!w.wet({x:5,z:0},1.64));
 const wire=new TidalWater();wire.restore(w.history,w.serial);
 assert.deepEqual(w.end,wire.end);assert.ok(w.wet(hero,1.86)&&!w.wet(hero,4.86));
}
{
 const b=start(),s=b.surge;
 s.begin(b,'arrival');frames(b,51);
 assert.ok(stagePose(s,'water').y>shelves.water.y);
 assert.equal(b.damageEnemy(b.enemy,123,{origin:hero,impactLevel:1}),0);
 frames(b,70);
 assert.equal(s.scene,null);
 assert.ok(stagePose(s,'fire')&&stagePose(s,'electric'));
 assert.equal(stagePose(s,'water'),null);
 const hit={origin:hero,impactLevel:1};
 b.damageEnemy(b.enemy,99999,hit);frames(b,87);
 assert.ok(stagePose(s,'fire').y>shelves.fire.y);
 assert.ok(stagePose(s,'electric').y>shelves.electric.y);
 frames(b,82);assert.equal(s.phase,2);
 assert.equal(stagePose(s,'water').z,shelves.water.z);
 b.damageEnemy(b.enemy,99999,hit);frames(b,110);
 for(const k of ['fire','electric','water'])assert.ok(dist(stagePose(s,k),s.scene.goal)<.07,k);
 frames(b,52);assert.equal(s.phase,3);assert.ok(s.spray);
 assert.ok(dist(b.enemy,hero)>2.7);
 frames(b,43);assert.ok(s.water.area(s.clock)>35);
}
{
 const b=start(3,'rail',8.7);
 frames(b,2);const e=b.enemy,m=e.move;
 const loaded=sample(e,e.hitAt-.22),extended=sample(e,e.hitAt+m.span*.5);
 assert.ok(loaded.stretchZ<.6&&extended.stretchZ>5);
 for(const c of extended.contacts){
   assert.ok(c.z+c.r<=m.plan.start.z+e.massRadius&&c.z-c.r>=m.plan.tip.z-e.massRadius);
 }
 assert.ok(Math.abs(sample(e,e.hitAt+m.span+.47).stretchZ-1)<1e-8);
}
{
 const b=start(),s=b.surge;const p={...hero,invulnerable:true};
 let hops=0,sites=0;
 for(let i=0;i<3600;i++){
   frames(b,1,p);
   if(b.enemy.leap?.at===s.clock){hops++;sites+=s.spray.sites.length;}
 }
 assert.ok(hops>=1&&sites>=3);
 assert.ok(s.water.area(s.clock)>33);
}
for(const fps of [30,60,120]){
 // Leave the landing disk after seeing the locked warning. No invincibility.
 const b=start(1,'drop',6.5),p={...hero};
 frames(b,fps,p,fps);const target={...b.enemy.move.plan.tip};
 for(let j=0;j<1.4*fps;j++){
   p.x=DODGE_TUNING.rollDistance*dodgeProgress(j/fps-.22,.69);
   frames(b,1,p,fps);
   assert.deepEqual(b.enemy.move.plan.tip,target);
 }
 assert.equal(b.player.health,b.maxHealth,'one roll must clear the landing');
 assert.ok(b.surge.water.wet(target,b.enemyTime));
}
// The same authored jump as in main.js, with no guard or roll immunity.
for(const fps of [30,60,120]){
 for(const leg of ['out','back','both']){
   const b=start(1,'divide',7),p={...hero};
   frames(b,fps,p,fps);
   const e=b.enemy,{flight}=e.move.plan;
   const out=e.hitAt+flight*.62,back=e.hitAt+flight*1.38+.34;
   let hits=0;
   for(let i=0;i<fps*2.6;i++){
     const at=e.elapsed+1/fps;
     p.height=Math.max(leg==='back'?0:jumpClearance('Jump',at-out+.485,1.5),
       leg==='out'?0:jumpClearance('Jump',at-back+.485,1.5));
     hits+=frames(b,1,p,fps).filter(v=>v.type==='playerHit').length;
   }
   assert.equal(hits,leg==='both'?0:1,leg+' '+fps+' Hz');
 }
}
for(const [distance,length] of [[2,6.5],[9,11.65],[12.5,13]]){
 const b=start(1,'divide',Math.min(distance,8));
 const p={...hero,z:Math.min(distance,8)-distance};
 frames(b,58,p);
 const e=b.enemy,plan=e.move.plan;
 assert.equal(plan.sites.length,3);
 const center=plan.sites[1];
 for(const q of [plan.sites[0],plan.sites[2]]){
   assert.ok(dist(q,center)>length*.65,'adjacent lanes open to about 40 degrees');
 }
 const s=sample(e,e.hitAt+plan.flight);
 for(const [i,q] of s.orbs.entries()){
   assert.ok(Math.abs(dist(q,plan.start)-length)<.001);
   assert.ok(dist(q,plan.sites[i])<.001);
   assert.equal(q.thread,undefined);
 }
 assert.equal(sample(e,e.hitAt+e.move.span+.12).orbs.some(v=>v.r>.001),false);
}
{
 const b=start(),s=b.surge;
 s.pool(hero,2);assert.ok(s.water.wet(hero,0));
 s.enter(b,2);s.pool(hero,2);
 assert.equal(s.water.area(s.clock),0);
 let rains=0,previous;
 let last,attacks=0,shots=0;
 for(let i=0;i<3600;i++){
   frames(b,1,{...hero,invulnerable:true});
   const active=b.enemies.filter(e=>e.state==='windup'||(e.state==='recover'&&e.elapsed<e.recovery));
   assert.ok(active.length<=1);
   if(s.active?.elapsed===0&&s.active&&!s.active.move.echo){
     assert.notEqual(s.active.id,last);last=s.active.id;attacks++;if(s.active.move.key==='seed')shots++;
   }
   if(s.spray?.perch&&previous!==s.spray){
     if(previous)assert.ok(s.spray.land-previous.land>=6&&s.spray.land-previous.land<16.1);
     previous=s.spray;rains++;
   }
   if(i%60===0)assert.ok(s.water.area(b.enemyTime)<86);
 }
 assert.ok(rains>=6&&rains<=10);
 assert.ok(shots>=2);
 assert.ok(attacks>=17&&attacks<=25);
}
for(const fps of [30,60,120]){
 const b=start(2),s=b.surge;s.next=Infinity;
 frames(b,3*fps,hero,fps);
 const spray=s.spray;
 assert.ok(spray.perch&&spray.from===shelves.water);
 assert.equal(s.water.area(s.clock),0);
 assert.equal(spray.sites.length,4);
 frames(b,Math.ceil(1.2*fps),hero,fps);
 assert.equal(b.player.health,b.maxHealth);
 assert.equal(s.water.hot.length,0);assert.ok(s.water.wet(hero,s.clock));
 for(const q of spray.sites)assert.ok(s.water.wet(q,s.clock));
 assert.ok(s.water.area(s.clock)>39);
 const times=s.water.history.filter(v=>v[0]==='water').map(v=>v[4]);
 assert.equal(new Set(times).size,4);
 s.next=0;s.forced='burst';b.enemy.x=0;b.enemy.z=2;
 frames(b,Math.ceil(1.85*fps),hero,fps);
 assert.equal(b.player.health,b.maxHealth);
 assert.ok(!s.water.wet(hero,s.clock));
}
{
 const b=start(2),s=b.surge;s.next=Infinity;
 frames(b,255);assert.ok(s.water.wet(hero,s.clock));
 s.turn=1;s.next=0;s.forced='cleave';Object.assign(b.enemies[1],{x:0,z:2});
 for(let i=0;i<130&&!s.water.hot.length;i++)frames(b,1,{...hero,invulnerable:true});
 assert.equal(s.water.hot.length,1);
 const hp=b.player.health;
 frames(b,23);assert.equal(b.player.health,hp,'electric warning gives time to leave');
 frames(b,33);assert.ok(b.player.health<hp,'water conducts after the warning');
}
{
 const b=start(2),s=b.surge;s.next=Infinity;
 s.water.stamp('water',hero,4.5,s.clock,13);
 frames(b,330);assert.equal(s.spray,null);assert.equal(s.water.serial,1);
}
{
 const b=start(2),s=b.surge;s.next=Infinity;
 frames(b,189);assert.ok(s.spray?.perch);
 b.damageEnemy(b.enemy,99999,{impactLevel:2,origin:hero});
 assert.equal(s.spray,null);frames(b,75);
 assert.equal(s.water.area(s.clock),0);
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
 p.z=-2.68;frames(b,82,p);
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
 frames(b,169);assert.equal(b.enemies.length,2);assert.equal(phaseMask('surge',b.enemy),1);
 assert.ok(b.damageEnemy(b.enemy,17,hit)>0);assert.equal(b.damageEnemy(b.enemies[1],17,hit),0);
 frames(b,1);b.damageEnemy(b.enemies[1],9999,hit);frames(b,169);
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
   if(j===242)host.surge.pool(hero,1.4);
   if(j===250||j===670)peer.damageEnemy(peer.enemy,10000,{origin:poses[1],impactLevel:1});
   duo.forEach((b,i)=>{b.update(1/60,poses[i]);b.coop.step(b.takeEvents());});
   while(queue.length){const [i,m]=queue.shift();duo[i].coop.receive(m);}
   if(j===610){
     assert.ok(host.surge.spray?.perch);
     assert.deepEqual(peer.surge.spray,host.surge.spray);
   }
   if(j===660){
     assert.ok(host.surge.water.area(host.enemyTime)>0);
     assert.deepEqual(host.surge.water.end,peer.surge.water.end);
   }
   if(j===480||j===970){
     assert.equal(host.surge.phase,j===480?2:3);assert.equal(peer.surge.phase,host.surge.phase);
     assert.equal(host.enemy.health,peer.enemy.health);assert.equal(host.enemies.length,peer.enemies.length);
     assert.deepEqual(host.surge.water.end,peer.surge.water.end);
     if(j===480)assert.equal(peer.surge.water.area(peer.enemyTime),0);
     for(const e of peer.enemies)assert.ok(Number.isFinite(sample(e).r));
   }
 }
}
const cellPos=k=>({x:(k%GRID+.5)*CELL-SPAN/2,z:(Math.floor(k/GRID)+.5)*CELL-SPAN/2});
{
 const w=new TidalWater();
 w.stamp('water',hero,5.7,0);w.stamp('arc',hero,0,0);
 const zone=w.hot[0];
 assert(zone.cells.length*CELL*CELL<=12&&zone.cells.every(k=>dist(hero,cellPos(k))<=2.2));
 assert(zone.paths.length>=2&&zone.paths.length<=4);
 assert(zone.paths.every(p=>p.length>=2&&p.length<=3.5));
 assert(zone.branches.size>60);
 let safe=0,total=0;
 for(let k=0;k<w.end.length;k++){
   const p=cellPos(k);
   if(dist(hero,p)>2.8&&dist(hero,p)<4.8){
     total++;if(!zone.branches.has(k)&&!zone.mask.has(k))safe++;
   }
   if(!zone.branches.has(k))continue;
   assert(w.wet(p,1.2)&&!w.charged(p,zone,1.2)&&!zone.mask.has(k));
   assert(Math.abs(w.forks[k*2]-zone.fireAt)<.001);
 }
 assert(safe/total>.72);
 const copy=new TidalWater();copy.restore(JSON.parse(JSON.stringify(w.history)),w.serial);
 assert.deepEqual(copy.forks,w.forks);
 const path=zone.paths[0].route;
 w.stamp('dry',cellPos(path[2]),.35,.36);
 assert(!zone.branches.has(path.at(-1)));
 const split=new TidalWater();
 for(const x of [0,4.7])split.stamp('water',{x,z:0},2,0);
 split.stamp('arc',hero,0,0);
 assert([...split.hot[0].branches].every(k=>cellPos(k).x<2.4));
 console.log('Flood: core area',zone.cells.length*CELL*CELL,'paths',zone.paths.length,'safe annulus %',Math.round(100*safe/total));
}
for(const fps of [30,60,120]){
 function checkFork(mode){
   const b=start(3),s=b.surge;
   s.next=s.nextHop=Infinity;b.enemy.cores=1;
   s.pool(hero,5.6);s.water.stamp('arc',hero,0,0);
   const z=s.water.hot[0],p={...hero,...cellPos(z.paths[0].route.at(-2))};
   assert(s.water.branchAt(p,z));
   const pose=mode==='core'?hero:mode==='jump'?{...p,height:1}:mode==='roll'?{...p,dodgeName:'DodgeRoll',dodgeElapsed:.08}:p;
   frames(b,Math.floor(1.15*fps),pose,fps);
   if(mode!=='core')assert.equal(b.player.health,b.maxHealth);
   frames(b,Math.ceil(.08*fps),pose,fps);
   const damage=b.maxHealth-b.player.health;
   assert(z.hits.has(0));
   frames(b,fps,hero,fps);
   assert.equal(b.maxHealth-b.player.health,damage);
   return damage;
 }
 const full=checkFork('core'),reduced=checkFork('fork');
 assert(full>0&&Math.abs(reduced-.65*full)<.025);
 assert.equal(checkFork('jump'),0);assert.equal(checkFork('roll'),0);
}
// Conductive film, dry fringe, local extinction and late-join reconstruction.
{
 const w=new TidalWater(),edge={x:1.3,z:0};
 w.stamp('water',hero,1,0);w.stamp('arc',hero,0,0);
 const z=w.hot[0];
 assert(!w.pulse(edge,z,.84));assert(w.pulse(edge,z,.86));assert(!w.charged(edge,z,1));
 assert(!w.pulse({x:2.6,z:0},z,1));assert(!w.pulse(edge,z,3.86));
 w.stamp('absorb',hero,0,1,0,z.id);assert(!w.wet(hero,1));assert.equal(w.hot.length,0);
 w.stamp('water',hero,.7,2);w.stamp('ember',hero,2.1,2,2.5,23);
 assert(!w.burning(hero,3));assert(w.burning(edge,3));
 w.stamp('water',edge,.8,3.1);assert(!w.burning(edge,3.2));
 const copy=new TidalWater();copy.restore(JSON.parse(JSON.stringify(w.history)),w.serial);
 for(const k of ['end','zap','heat','fringe','forks'])assert.deepEqual(copy[k],w[k]);
}
for(const fps of [30,60,120]){
 const p={...hero,invulnerable:true};
 for(const phase of [2,3]){
  const b=start(phase),s=b.surge,e=b.enemies.at(-1);
  s.next=s.nextRain=s.nextHop=Infinity;
  s.water.stamp('water',e,2.6,0);s.water.stamp('arc',e,0,0);
  frames(b,Math.floor(.8*fps),p,fps);assert.equal(e.cores,0);
  frames(b,Math.ceil(.15*fps),p,fps);assert.equal(e.cores,0);
  frames(b,Math.ceil(.45*fps),p,fps);assert.equal(e.cores,2);assert.equal(s.water.hot.length,0);
  if(phase===2)assert.equal(b.enemy.cores,0);
  for(const [key,left] of [['cleave',1],[phase===3?'burst':'ram',1],['rail',0]]){
   const from={x:e.x,z:e.z},turn=s.turn;
   s.start(b,e,p,key);
   let echo=false;
   for(let n=0;n<5*fps&&s.active;n++){
    frames(b,1,p,fps);
    assert(b.enemies.filter(a=>a.state==='windup').length<=1);
    if(e.move.echo&&s.active){echo=true;assert.equal(e.cores,left+1);}
   }
   assert.equal(echo,key==='cleave'||key==='rail');
   assert.equal(s.turn,turn+1);assert.equal(e.cores,left);
   if(key==='rail')assert(dist(e,from)<.01);
  }
 }
 for(const k of ['rail','cleave']){
  const b=start(3,k,k==='rail'?7:2);b.enemy.cores=2;
  frames(b,Math.floor(1.85*fps),{...hero,guarding:true,guardElapsed:.03},fps);
  assert.equal(b.enemy.cores,0);assert.equal(b.enemy.state,'dazed');assert(!b.surge.active);
 }
 const fire=start(3,'burst',3.65);
 frames(fire,Math.floor(2.2*fps),{...hero,guarding:true,guardElapsed:.04},fps);
 assert(!fire.surge.water.burning(hero,fire.enemyTime));
 const burn=start(3,'burst',3.65);
 frames(burn,Math.floor(2.12*fps),p,fps);
 assert(burn.surge.water.burning(hero,burn.enemyTime));
 frames(burn,Math.ceil(.68*fps),hero,fps);assert(burn.player.health<burn.maxHealth);
}
// Either number of cores grants the full benefit, including non-electric moves.
for(const phase of [2,3]){
 const damage=(cores,key,fire=false)=>{
   const b=start(phase),s=b.surge,e=fire?b.enemy:b.enemies.at(-1);
   b.enemies.at(-1).cores=cores;
   s.start(b,e,hero,key);
   s.contact(b,e,hero,0,e.move,e);
   return b.maxHealth-b.player.health;
 };
 for(const key of phase===2?['ram','cleave']:['ram','tide','burst','rail']){
   const n=damage(0,key);
   assert(n>0);
   for(const count of [1,2])assert(Math.abs(damage(count,key)-n*(phase===2?1.15:1.10))<.02);
 }
 if(phase===2)assert.equal(damage(2,'burst',true),damage(0,'burst',true));
}
{
 const b=start(3),s=b.surge;
 s.next=s.nextHop=Infinity;
 s.pool(hero,1.1);s.water.stamp('arc',hero,0,0);
 frames(b,58,{...hero,height:.92});frames(b,17);
 assert.equal(b.player.health,b.maxHealth);assert.equal(b.enemy.cores,0);
}
{
 const b=start(3,'rail',7),e=b.enemy,s=b.surge;
 e.cores=1;s.pool(hero,3);
 frames(b,198,{...hero,invulnerable:true});
 assert.equal(e.cores,0);assert(s.water.hot.length>0);
 const z=s.water.hot[0];Object.assign(e,{x:z.x,z:z.z});s.next=Infinity;
 frames(b,30,{...hero,invulnerable:true});assert.equal(e.cores,0);
}
for(const phase of [2,3])for(const fps of [30,60,120]){
 const b=start(phase),s=b.surge,e=b.enemies.at(-1);
 s.next=s.nextHop=Infinity;
 Object.assign(e,{x:0,z:1});
 s.water.stamp('water',hero,2.8,0);s.water.stamp('arc',hero,0,0);
 frames(b,fps,{...hero,guarding:true,guardElapsed:.02},fps);
 assert.equal(e.cores,0);assert.equal(s.water.hot.length,0);assert(s.water.wet(hero,s.clock));
}
// A parry near discharge grounds the pool even if the other slime attacked.
for(const offset of [-.15,.15,.35]){
 const b=start(2),s=b.surge;
 s.water.stamp('water',hero,1.2,0);s.water.stamp('arc',hero,0,0);
 s.start(b,b.enemy,hero,'ram');s.clock=.85+offset;
 s.parry(b,b.enemy,b.enemy.move.serial,hero);
 assert.equal(s.water.hot.length,offset>.2?1:0);
}
// Only burst and enhanced electric attacks lose half their recovery.
for(const phase of [2,3])for(const key of ['burst','rail','cleave','drop','ram']){
 if(key==='ram'&&phase===2)continue;
 const b=start(phase),s=b.surge;
 const charged=key==='rail'||key==='cleave';
 const e=charged?b.enemies.at(-1):b.enemy;
 e.cores=charged?2:0;s.nextHop=s.nextRain=Infinity;
 s.start(b,e,hero,key);
 s.second=phase===3;
 for(let i=0;i<330&&e.state==='windup';i++)frames(b,1,{...hero,invulnerable:true});
 assert.equal(e.state,'recover',key);
 assert.equal(e.recovery,(phase===2?1.47:1.55)*(charged||key==='burst'?.5:1),key);
}
// Drink after the slam, allowing 0.4s reaction time before a fast follow-up.
for(const phase of [2,3]){
 const b=start(phase,'drop'),s=b.surge;
 s.nextHop=s.nextRain=Infinity;
 const p={...hero,invulnerable:true};
 for(let n=0;n<200&&b.enemy.state!=='recover';n++)frames(b,1,p);
 assert.equal(b.enemy.state,'recover');
 s.forced='ram';frames(b,24);b.player.health=b.maxHealth*.4;
 assert(b.usePotion());assert(frames(b,121).some(x=>x.type==='potionUsed'));
}
// Split a single discharge between two independently simulated players.
{
 const host=start(3),guest=start(3),duo=[host,guest],queue=[];
 const s=host.surge;s.next=s.nextHop=Infinity;
 s.pool(hero,5.6);s.water.stamp('arc',hero,0,0);
 const z=s.water.hot[0],poses=[{...hero},{...hero,...cellPos(z.paths[0].route.at(-2))}];
 Object.assign(host.enemy,{x:8,z:0});
 for(const [i,b] of duo.entries()){
   b.coop=createCoopBattle(b,i===0,m=>queue.push([1-i,JSON.parse(JSON.stringify(m))]),()=>poses[i]);
   b.coop.setPeer(poses[1-i]);
 }
 for(let j=0;j<90;j++){
   duo.forEach((b,i)=>{b.update(1/60,poses[i]);b.coop.step(b.takeEvents())});
   while(queue.length){const [i,m]=queue.shift();duo[i].coop.receive(m);}
   if(j===60){
     assert(host.player.health<host.maxHealth);assert.equal(guest.player.health,guest.maxHealth);
     assert.deepEqual(guest.surge.water.forks,s.water.forks);
   }
 }
 const damage=duo.map(b=>b.maxHealth-b.player.health);
 assert(Math.abs(damage[0]*.65-damage[1])<.025,JSON.stringify(damage));
 assert.equal(z.hits.size,2);
}
// Exercise the actual host/guest packet path (not shared Surge objects).
{
 const host=start(3),peer=start(3),queue=[],duo=[host,peer];
 const poses=[{...hero,x:6,invulnerable:true},{...hero,guarding:true,guardElapsed:.02}];
 for(const [i,b] of duo.entries()){
   b.coop=createCoopBattle(b,i===0,m=>queue.push([1-i,JSON.parse(JSON.stringify(m))]),()=>poses[i]);
   b.coop.setPeer(poses[1-i]);
 }
 const step=n=>{for(let j=0;j<n;j++){
   duo.forEach((b,i)=>{b.update(1/60,poses[i]);b.coop.step(b.takeEvents());});
   while(queue.length){const [i,m]=queue.shift();duo[i].coop.receive(m);}
 }};
 const s=host.surge,e=host.enemy;s.next=s.nextHop=Infinity;
 Object.assign(poses[1],{x:e.x,z:e.z-1.4});
 s.pool(e,4.65);s.water.stamp('arc',e,0,0);
 assert(s.water.forks.some(x=>x>0));
 s.water.stamp('ember',{x:4,z:1},1.5,0,2.5,13);
 step(20);
 assert.deepEqual(peer.surge.water.forks,s.water.forks);assert.deepEqual(peer.surge.water.fringe,s.water.fringe);assert.deepEqual(peer.surge.water.heat,s.water.heat);
 step(45);
 assert.equal(e.cores,0);assert.equal(peer.enemy.cores,0);
 assert.equal(s.water.hot.length,0);assert.equal(peer.surge.water.hot.length,0);
 assert(s.water.wet(e,s.clock));assert.deepEqual(peer.surge.water.fringe,s.water.fringe);
 poses[1].guarding=false;poses[1].invulnerable=true;
 s.water.stamp('arc',e,0,s.clock);step(87);
 assert.equal(e.cores,2);assert.equal(peer.enemy.cores,2);
 assert.equal(peer.surge.water.hot.length,0);assert.deepEqual(peer.surge.water.end,s.water.end);
 poses[1].guarding=false;poses[1].invulnerable=true;
 s.start(host,e,poses[1],'cleave');step(110);
 assert(peer.enemy.move.echo);assert.equal(peer.enemy.cores,2);
 step(57);assert.equal(peer.enemy.cores,1);
 poses[1].guarding=true;poses[1].invulnerable=false;
 s.start(host,e,poses[1],'rail');step(103);
 assert.equal(e.cores,0);assert.equal(peer.enemy.cores,0);assert.equal(e.state,'dazed');
}
console.log('Surge OK: staged jumps, fusion, ranged turns, retreat and rail stretching, 9 attacks at 30/60/120 Hz, parry and gold, jumping, perch rain, water/steam, bounded conduction, shared HP, co-op split and fusion.');
