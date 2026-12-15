import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {ENCOUNTERS} from '../src/encounters.js';
import {enemyAnimationSample} from '../src/enemy-models.js';
const pose={x:0,z:0,height:0,heading:0,invulnerable:true};
for(const fps of [30,60,144]){
 const moved=new Set();
 for(const [id] of ENCOUNTERS){
  const b=new Battle();b.reset(id);
  for(let i=0;i<fps*20;i++){
   b.update(1/fps,pose);
   for(const e of b.enemies){
    assert(Number.isFinite(e.x+e.z+e.heading));
    if(e.state!=='recover'&&e.state!=='circle')continue;
    if(e.extracting||e.move?.recoveryStrike&&!e.recoveryStrikeResolved)assert(!e.moving,id);
    if(!e.moving)continue;
    const model=e.stats.model;
    if(model)assert.equal(enemyAnimationSample(model,e,b.enemyTime).name,'Walk',id);
    moved.add(model??id);
   }
  }
 }
 console.log(fps,[...moved]);
 for(const id of ['raider','spitter','lantern','shellbug','mirrorGuard','stonekeeper','scythemoth','cinderWarden','samurai','practice'])assert(moved.has(id),id);
}
