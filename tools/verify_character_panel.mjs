import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {characterPanelRows} from '../src/character-panel.js';
import {PLAYER_STATS,POSE_STATS,POTION_STATS} from '../src/battle-values.js';
import {PROFESSIONS} from '../src/professions.js';

for(const [profession,stats] of Object.entries(PROFESSIONS)){
 const battle=new Battle();
 battle.reset('practice',{profession,runPoseBonus:15,runHealthBonus:20,runTalents:{health:1,pose:1,recovery:1}});
 const baseline=stats.pose*POSE_STATS.regenFraction;
 assert.equal(battle.basePoseRegenRate,baseline);
 assert.equal(battle.maxPose,(stats.pose+15)*1.12);
 assert.equal(battle.maxHealth,(stats.health+20)*1.1);
 battle.player.health=battle.maxHealth*.5;
 battle.applyEquipment({installed:['armor-light','fist-oath'],ultimate:profession});
 assert(Math.abs(battle.player.health/battle.maxHealth-.5)<.0001);
 assert.equal(battle.player.poseRegenRate,(baseline+battle.gear.regen)*1.15);
 assert.equal(battle.player.attackPower,PLAYER_STATS.attackPower+battle.gear.attack);
 const rows=characterPanelRows(battle);
 assert(rows.some(row=>row.key==='talent-health'));
 assert(!rows.some(row=>['attackInterval','ultimate','element'].includes(row.key)));
}
const battle=new Battle(),enemy=battle.enemy;
battle.applyRunTalents({damage:2,firstDamage:1,goldShield:1});
battle.runGold=100;battle.startTalentEncounter();
assert.equal(battle.player.shield,10);
const health=battle.player.health;
battle.absorbPlayerDamage(5);assert.equal(battle.player.health,health);
battle.absorbPlayerDamage(15);assert.equal(battle.player.health,health-1);
battle.absorbPlayerDamage(10);assert.equal(battle.player.health,health-11);
assert.equal(battle.talent('damage'),1.05**2);
assert.equal(battle.player.potions,POTION_STATS.capacity);
assert.equal(battle.restPotionGain,Math.floor(POTION_STATS.capacity*POTION_STATS.restFraction));
battle.player.health=battle.maxHealth/4;
assert(battle.usePotion());
battle.time=2;
battle.update(0,{x:0,z:-8,height:0,heading:0});
assert.equal(battle.player.health,battle.maxHealth*(.25+POTION_STATS.healRatio));

const back={x:enemy.x-Math.sin(enemy.heading),z:enemy.z-Math.cos(enemy.heading),height:0};
assert.equal(battle.backThrowTarget(back),enemy);
battle.elementalUltimate={id:'wood',target:enemy,until:battle.time+1};
assert(!battle.beginBackThrow(back));
battle.time+=2;
assert(battle.beginBackThrow(back));
