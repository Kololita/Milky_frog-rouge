import './verify_assembly_progression.mjs';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {MONSTER_STATS} from '../src/monster-catalog.js';
import {motionDamage} from '../src/combat-damage.js';

const battle=new Battle();
assert.equal(battle.maxPose,50);
assert.equal(battle.player.pose,50);
assert.equal(battle.player.poseRegenRate,10);
assert.equal(battle.laughRecoveryDuration,1+50/10);
for(const floor of [0,1,8,16]){
 battle.reset('stonekeeper',{floor});
 const stone=MONSTER_STATS.stonekeeper;
 assert.equal(battle.enemy.maxHealth,stone.health*(1+floor*.02));
 assert.equal(battle.enemy.attackPower,11*(1+floor*.02));
 if(floor===0)assert.equal(motionDamage(battle.enemy,stone.moves[0].motionMultiplier),30.8);
}
battle.reset('practice',{floor:16});
assert.equal(battle.enemy.maxHealth,battle.enemy.stats.health);

const player={x:0,z:0,height:0,heading:0};
battle.reset('raider-lantern',{floor:0});
const [melee,leader]=battle.enemies;
Object.assign(leader,{x:-2,z:0});
battle.groupAggressor=leader;
battle.groupAggroChangedAt=battle.enemyTime;
for(const [distance,chases] of [[4,true],[4.01,false],[3.9,true],[6,false]]){
 Object.assign(melee,{x:0,z:distance,state:'idle'});
 battle.update(1/60,player);
 assert.equal(battle.groupAggressor,leader);
 assert.equal(melee.z<distance,chases);
}
battle.reset('spitter-raider',{floor:0});
const [ranged,primary]=battle.enemies;
battle.groupAggressor=primary;
assert.equal(battle.canEnemyChase(ranged,3),false);
assert.equal(battle.canEnemyChase(primary,8),true);
assert.equal(battle.canEnemyAttack(ranged,ranged.stats.moves[0],4),true);
assert.equal(battle.canEnemyAttack(ranged,ranged.stats.moves[0],4.01),false);
