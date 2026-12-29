import assert from 'node:assert/strict';
import {EQUIPMENT,equipmentBonuses} from '../src/equipment.js';
import {shapeCells,shapePoolFor,shapeForRoll} from '../src/equipment-shapes.js';
import {rollEquipment,rollSeededEquipment,resolveEquipment,validEquipmentRoll,roundEquipmentDisplay} from '../src/equipment-rolls.js';
import {AssemblyLoadout,ASSEMBLY_BOARDS} from '../src/assembly-board.js';

for(const item of EQUIPMENT.filter(item=>item.slot!=='ultimate')){
 const pool=shapePoolFor(item);
 assert(pool.length>0,item.id);
 const seed=123456789;
 assert.deepEqual(rollSeededEquipment(item.id,seed),rollSeededEquipment(item.id,seed));
 for(const [index,shape] of pool.entries()){
  const cells=shapeCells(shape.shape),visited=new Set([String(cells[0])]);
  for(let previous=-1;previous!==visited.size;){
   previous=visited.size;
   for(const [x,y] of cells){
    if(cells.some(([a,b])=>visited.has(String([a,b]))&&Math.max(Math.abs(x-a),Math.abs(y-b))===1))visited.add(String([x,y]));
   }
  }
  assert(cells.length>0&&visited.size===cells.length,shape.id);
  if(item.passives?.emptyForge)assert.deepEqual(shape.shape,['##','##']);
  else assert({white:[1],green:[2],blue:[3],purple:[4,5],gold:[6,7]}[item.rarity].includes(cells.length),shape.id);
  let first=true;
  const roll=rollEquipment(item.id,()=>first?(first=false,(index+.5)/pool.length):.8,()=>.5);
  assert.equal(roll.shapeId,shape.id);
  assert(validEquipmentRoll(item,roll),`${item.id} / ${shape.id}`);
  const resolved=resolveEquipment(item.id,roll);
  assert.deepEqual(resolved.shape,shape.shape);
  assert.equal(resolved.description,resolveEquipment(item.id,{...roll,shapeId:pool[0].id}).description);
  if(shape.hinges.length){
   assert(['purple','gold'].includes(item.rarity)&&Math.max(shape.shape.length,shape.shape[0].length)>=4);
   first=true;
   const hinged=rollEquipment(item.id,()=>first?(first=false,(index+.5)/pool.length):0,()=>.5);
   assert(resolveEquipment(item.id,hinged).shape.join('').includes('*'));
  }
  const model=new AssemblyLoadout({rolls:{[item.id]:roll}},new Set(['rage',item.id]));
  while(model.upgrade('rage')){}
  const fit=model.firstFit(item.id);
  if(fit)assert(model.place(item.id,fit.x,fit.y,fit.rotation).ok);
  const saved=model.snapshot();
  assert.deepEqual(new AssemblyLoadout(saved,new Set(['rage',item.id])).snapshot(),saved);
 }
}
for(const {levels} of ASSEMBLY_BOARDS.values()){
 assert.deepEqual(levels.map(mask=>shapeCells(mask).length),[16,20,25,30]);
}
for(const item of EQUIPMENT.filter(i=>i.rarity&&i.slot!=='skill'&&i.id!=='charm-empty-forge')){
 const units={health:5,attack:1,pose:3,regen:1,physicalResistance:.03,attackSpeed:.05,potionHeal:.1};
 const score=Object.entries(units).reduce((n,[k,u])=>n+(item[k]??0)/u,0)+Object.values(item.resistances??{}).reduce((n,v)=>n+v/4,0);
 assert(Math.abs(score-({white:1,green:2,blue:3.5,purple:5,gold:7.5})[item.rarity])<1e-6,item.id);
}
const bonus=equipmentBonuses({installed:['armor-soft','armor-soft~1','armor-linen','armor-linen~1','fist-wrap','fist-wrap~1']});
assert.equal(bonus.resistances.normal,6);
for(const type of ['water','fire','electric'])assert.equal(bonus.resistances[type],8);
for(const id of ['armor-linen','charm-copper','charm-sap']){
 const res=equipmentBonuses({installed:[id]}).resistances;
 assert.deepEqual([res.water,res.fire,res.electric,res.normal],[4,4,4,0]);
}
assert.equal(bonus.attackSpeed,.1);
for(const [value,expected] of [[2.24,2],[2.25,2.5],[2.75,3],[-2.25,-2.5],[-.24,0]])
 assert.equal(roundEquipmentDisplay(value),expected);

const forgeId='charm-empty-forge';
const forgeModel=new AssemblyLoadout({ultimate:'metal',rolls:{[forgeId]:{shapeId:'compact-rail:1'}},boards:{metal:{placements:[{id:forgeId,x:1,y:1}]}}});
assert.deepEqual(forgeModel.item(forgeId).shape,['##','##']);
const forge=equipmentBonuses({...forgeModel.loadout,attribute:null});
assert.equal(forge.health,36);
assert.equal(forge.attack,8.4);
assert.equal(forge.resistances.normal,12);
