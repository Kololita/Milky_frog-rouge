import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {AssemblyLoadout} from '../src/assembly-board.js';
import {equipmentBonuses} from '../src/equipment.js';
import {EQUIPMENT,equipmentDefinition} from '../src/equipment-catalog.js';
import {resolveEquipment,rollSeededEquipment} from '../src/equipment-rolls.js';
import {createLootProtection,rollLoot,rollBattleLoot} from '../src/loot.js';
import {SKILL_STATS} from '../src/skills.js';
import {shapePoolFor} from '../src/equipment-shapes.js';
import {seededRandom} from '../src/run-random.js';

const ids=EQUIPMENT.map(item=>item.id);
assert.equal(new Set(ids).size,ids.length);
for(const kind of ['monster','elite']){
 const random=seededRandom(8201),skillRandom=seededRandom(2483);
 let guarantee=false;
 for(let i=0;i<500;i++){
  const reward=rollBattleLoot(kind,random,skillRandom,[],createLootProtection(),{guaranteedSkill:guarantee});
  guarantee=reward.guaranteedSkill;
  assert.equal(reward.choices.length,3);
  assert.equal(new Set(reward.choices).size,3);
  const slots=reward.choices.map(id=>equipmentDefinition(id).slot);
  assert(slots.slice(0,2).every(slot=>slot!=='skill'&&slot!=='ultimate'));
  if(kind==='monster'){
   assert(slots.every(slot=>slot!=='skill'));
   assert(reward.choices.every(id=>equipmentDefinition(id).rarity!=='gold'));
  }
 }
}
const catalog=EQUIPMENT.filter(i=>i.slot!=='ultimate'&&i.slot!=='skill'&&i.droppable!==false);
const missing=catalog.at(-1),owned=catalog.filter(i=>i!==missing).map(i=>i.id);
assert(rollLoot('elite',()=>0,owned).every(id=>!id.includes('~')));
owned.push(missing.id);
for(const id of rollLoot('elite',()=>0,owned)){
 assert(id.endsWith('~1'));
 const roll=rollSeededEquipment(id,12);
 assert(resolveEquipment(id,roll).shape);
 const model=new AssemblyLoadout({},new Set(['rage',id]));
 assert(model.grant(id,roll)===false);
 const fit=model.firstFit(id);
 if(fit)assert(model.place(id,fit.x,fit.y,fit.rotation).ok);
}
const bonus=attribute=>equipmentBonuses({installed:[],attribute,occupiedCells:16});
assert.equal(bonus('health').health,16);
assert.equal(bonus('attack').attack,4);
assert.equal(bonus('pose').pose,16);
assert.equal(bonus('regen').regen,4);
assert.equal(bonus('resistance').resistances.normal,8);
for(const element of ['fire','water','electric'])assert.equal(bonus('resistance').resistances[element],12);
const model=new AssemblyLoadout();
model.board('rage').attribute='regen';model.board('metal').attribute='pose';
assert.equal(new AssemblyLoadout(model.snapshot()).board('metal').attribute,'pose');
assert.equal(new AssemblyLoadout(model.snapshot()).loadout.attribute,'regen');

for(const skill of EQUIPMENT.filter(i=>i.slot==='skill')){
 assert.equal(shapePoolFor(skill).length,1,skill.id);
 for(let seed=0;seed<10;seed++)assert.equal(rollSeededEquipment(skill.id,seed).shapeId,shapePoolFor(skill)[0].id);
 const battle=new Battle();battle.loadout={...battle.loadout,skill:skill.id};
 battle.player.energy=100;
 assert(battle.beginSkill(),skill.id);
 assert.equal(battle.skillCooldownRemaining,SKILL_STATS[skill.id].cooldown);
 assert(!battle.beginSkill());
 battle.time+=SKILL_STATS[skill.id].cooldown;assert.equal(battle.skillCooldownRemaining,0);
 battle.reset();assert.equal(battle.skillCooldownRemaining,0);
}
for(const [id,specialist] of [['relic-cinderWarden','fireSpecialist'],['relic-stonekeeper','waterSpecialist'],['relic-scythemoth','electricSpecialist']]){
 const item=resolveEquipment(id,rollSeededEquipment(id,123));
 assert.equal(item.passives[specialist],1);assert.equal(Object.keys(item.passives).length,2);
}
console.log('LOOT_EQUIPMENT_VERIFIED');
