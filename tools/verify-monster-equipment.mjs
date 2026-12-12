import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {NO_RESISTANCES} from '../src/combat-damage.js';

const init=(e,health)=>{
 e.maxHealth=e.health=health;
 Object.defineProperty(e,'resistances',{value:{...NO_RESISTANCES}});
 return e;
};
const battle=new Battle(),enemy=init(battle.enemy,10000);
battle.passives={raiderReprisal:1};
const hit={impactLevel:0,source:'melee',punch:true};
assert.equal(battle.damageEnemy(enemy,100,hit),100);
assert.equal(battle.damageEnemy(enemy,100,hit),101);
for(let i=0;i<100;i++)battle.damageEnemy(enemy,10,hit);
assert.equal(battle.raiderReprisal,1.3);
battle.absorbPlayerDamage(1,false);assert.equal(battle.raiderReprisal,1.3);
battle.absorbPlayerDamage(1,true);assert.equal(battle.raiderReprisal,1);

battle.passives={fireSpecialist:1,cinderFeed:1};battle.player.energy=0;
assert.equal(battle.damageEnemy(enemy,100,{impactLevel:0}),100);
assert.equal(battle.player.energy,1.5);
const targets=[1,2,4].map(x=>{
 const target=init(battle.createEnemy(battle.encounter),100);
 target.x=enemy.x+x;target.z=enemy.z;return target;
});
battle.enemies.push(...targets);battle.passives={spitterSplash:1};
battle.damageEnemy(enemy,100,{impactLevel:0,delivery:'ranged',element:'electric'});
assert.deepEqual(targets.map(e=>e.health),[60,60,100]);
console.log('MONSTER_EQUIPMENT_EFFECTS_VERIFIED');
