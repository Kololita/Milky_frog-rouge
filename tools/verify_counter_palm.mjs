import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {ATTACK_STATS,WAVE_STATS} from '../src/battle-values.js';

assert.equal(ATTACK_STATS.Attack4.motionMultiplier,4);
assert.equal(ATTACK_STATS.CounterWave.motionMultiplier,2);
assert.equal(WAVE_STATS.motionMultiplier,3.6);
const pose={x:0,z:0,heading:0,height:0};
for(const fps of [30,60,144]){
  for(const z of [.9,3]){
    for(const multiplier of [1,1.2,1.4,1.8]){
      const b=new Battle();b.enemy.z=z;b.enemy.superArmor=true;
      b.pendingChargeMultiplier=multiplier;
      b.beginAttack('CounterWave');b.resolveAttack(.54,pose);
      const palm=z<1?20:0;
      assert.equal(b.enemy.maxHealth-b.enemy.health,palm);
      assert.equal(b.waves[0].damage,Math.round(360*multiplier)/10);
      for(let i=0;i<fps;i++){b.time+=1/fps;b.updateWaves(1/fps);}
      assert.equal(Math.round((b.enemy.maxHealth-b.enemy.health)*10),palm*10+Math.round(360*multiplier));
    }
  }
}
console.log('Counter palm OK: 3 frame rates, 2 ranges, 4 charge levels');
