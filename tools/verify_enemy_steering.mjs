import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {steerEnemy} from '../src/enemy-steering.js';
import {canBackThrow} from '../src/back-throw.js';
import {beginBossSequence} from '../src/samurai.js';
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
for(const fps of [30,60,144])for(const mode of ['practice','samurai']){
 const b=new Battle();b.reset(mode);const e=b.enemy,dt=1/fps;
 e.x=0;e.z=0;e.heading=0;const behind={x:0,z:-1.2,height:0,heading:0,invulnerable:true};
 steerEnemy(e,behind,dt);assert(Math.abs(e.heading)<e.turnRate*dt*.25);
 for(let i=0;i<fps*4;i++){
  const previous=e.heading;steerEnemy(e,behind,dt);
  assert(Math.abs(e.heading-previous)<=e.turnRate*dt+1e-9);
 }
 assert(Math.abs(delta(e.heading,Math.PI))<.01);
 e.heading=179*Math.PI/180;e.turnVelocity=0;steerEnemy(e,{x:Math.sin(-179*Math.PI/180),z:Math.cos(-179*Math.PI/180)},dt);
 assert(e.heading>179*Math.PI/180,'Yaw seam follows the long arc');
 e.heading=0;e.turnVelocity=0;e.state=mode==='samurai'?'circle':'recover';e.elapsed=mode==='samurai'?0:.4;e.circleDuration=10;
 for(let i=0;i<Math.floor(fps*.4);i++)b.update(dt,behind);
 assert(Math.abs(e.heading)<=e.turnRate*.4+1e-7);assert(canBackThrow(behind,e),'Turning removes the back-throw opening');
 if(mode==='practice'){e.state='windup';e.elapsed=.3;}
 else{beginBossSequence(b,'delay');e.elapsed=e.telegraph+.01;}
 e.heading=0;b.update(dt,behind);assert(Math.abs(delta(e.heading,0))<1e-9,'Committed swings keep their heading');
 if(mode==='samurai'){
  for(const pattern of ['thrust','double']){
   beginBossSequence(b,pattern);e.heading=0;e.turnVelocity=0;
   while(e.state==='windup'){
    const prior=e.heading,committed=e.elapsed>=e.telegraph;
    b.update(dt,behind);
    assert(Math.abs(delta(e.heading,prior))<=(committed?0:dt*Math.PI*1.6)+1e-8);
   }
  }
 }
}
// Cross behind the enemy on the exact tick its forward movement starts.
for(const fps of [30,60,144])for(const id of ['shellbug','mirrorGuard','stonekeeper','scythemoth','cinderWarden']){
 const b=new Battle();b.reset(id);
 const e=b.enemy,dt=1/fps;
 const m=e.stats.moves.find(m=>m.lunge>0);
 Object.assign(e,{x:0,z:0,heading:0,turnVelocity:0,state:'windup',move:m,moveIndex:e.stats.moves.indexOf(m),
   telegraph:.65,elapsed:.65-dt*.4,hitAt:.8,swingDuration:.25,windup:.9,hitResolved:false,lungeDone:0});
 b.update(dt,{x:0,z:-2,height:0,heading:0,invulnerable:true});
 assert.equal(e.heading,0,id+' turned on the launch frame at '+fps+' fps');
 assert(e.z>0,id+' must travel on the telegraphed axis');
}
console.log('ENEMY_STEERING_VERIFIED: smooth speed limits, shortest arc, back-throw opening and locked swings at 30/60/144FPS');
