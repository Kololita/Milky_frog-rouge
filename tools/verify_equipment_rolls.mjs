import assert from 'node:assert/strict';
import {EQUIPMENT} from '../src/equipment.js';
import {shapeCells,shapePoolFor,shapeForRoll} from '../src/equipment-shapes.js';
import {rollEquipment,rollSeededEquipment,resolveEquipment,validEquipmentRoll,roundEquipmentDisplay} from '../src/equipment-rolls.js';
import {AssemblyLoadout} from '../src/assembly-board.js';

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
  assert(Number.isFinite(shape.multiplier)&&shape.multiplier>0,shape.id);
  const roll=rollEquipment(item.id,()=>(index+.5)/pool.length,()=>.5);
  assert.equal(roll.shapeId,shape.id);
  assert(validEquipmentRoll(item,roll),`${item.id} / ${shape.id}`);
  const resolved=resolveEquipment(item.id,roll);
  assert.deepEqual(resolved.shape,shape.shape);
  assert.equal(resolved.shapeMultiplier,shape.multiplier);
  const model=new AssemblyLoadout({rolls:{[item.id]:roll}},new Set(['rage',item.id]));
  while(model.upgrade('rage')){}
  const fit=model.firstFit(item.id);
  if(fit)assert(model.place(item.id,fit.x,fit.y,fit.rotation).ok);
  const saved=model.snapshot();
  assert.deepEqual(new AssemblyLoadout(saved,new Set(['rage',item.id])).snapshot(),saved);
 }
}
for(const slot of ['armor','gloves','charm']){
 const item={slot,rarity:'green'};
 assert(!shapePoolFor(item).some(shape=>shape.id==='green-diagonal-blank'));
 assert.deepEqual(shapeForRoll(item,'green-diagonal-blank')?.shape,['##.##','..#..']);
}
for(const [value,expected] of [[2.24,2],[2.25,2.5],[2.75,3],[-2.25,-2.5],[-.24,0]])
 assert.equal(roundEquipmentDisplay(value),expected);
