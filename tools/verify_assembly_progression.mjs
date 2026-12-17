import assert from 'node:assert/strict';
import {ASSEMBLY_BOARDS,ASSEMBLY_BOARD_REVISION,AssemblyLoadout} from '../src/assembly-board.js';
import {EQUIPMENT,equipmentEffectSummary} from '../src/equipment.js';
import {equipmentDescription,resolveEquipment,validEquipmentRoll} from '../src/equipment-rolls.js';
import {shapePoolFor} from '../src/equipment-shapes.js';

assert.equal(equipmentDescription({id:'test',physicalResistance:.07}),'物理抗性+7%');
assert.equal(equipmentDescription({id:'test',physicalResistance:-.07}),'物理抗性-7%');
assert.equal(equipmentEffectSummary({installed:['armor-scale']}).find(row=>row.key==='normal').value,'-1.5%');

const sword=EQUIPMENT.find(item=>item.slot==='gloves'&&item.rarity==='gold');
const oldRoll={shapeId:'gold-sword'};
assert(validEquipmentRoll(sword,oldRoll));
assert.equal(resolveEquipment(sword.id,oldRoll).shape.join('').split('#').length-1,6);
for(const [id,{levels}] of ASSEMBLY_BOARDS){
 assert.deepEqual(levels.map(mask=>mask.join('').match(/#/g).length),[16,20,25,30]);
 const model=new AssemblyLoadout({ultimate:id});
 for(let level=1;level<=3;level++){
  assert(model.upgrade(id));
  assert.equal(model.board(id).level,level);
  assert.equal(new AssemblyLoadout(model.snapshot()).board(id).level,level);
 }
 assert(!model.upgrade(id));
 for(const oldLevel of [1,2])assert.equal(new AssemblyLoadout({boards:{[id]:{level:oldLevel}}}).board(id).level,oldLevel+Number(['rage','fistwind'].includes(id)));
}
const oldLayout=new AssemblyLoadout({rolls:{'armor-light':{shapeId:'armor-white-domino'}},boards:{rage:{level:1,placements:[{id:'armor-light',x:0,y:1,rotation:0}]}}});
assert.equal(oldLayout.placements.length,1);
assert.equal(oldLayout.snapshot().boardRevision,ASSEMBLY_BOARD_REVISION);
assert.deepEqual(oldLayout.item('armor-light').shape,['#']);
assert.equal(oldLayout.item('armor-light').health,5);
const previousPinwheel=new AssemblyLoadout({boardRevision:1,rolls:{'armor-light':{shapeId:'armor-white-domino'}},boards:{rage:{level:2,placements:[{id:'armor-light',x:0,y:0,rotation:0}]}}});
assert.equal(previousPinwheel.board().level,2);
assert.equal(previousPinwheel.placements.length,1);
assert.notDeepEqual(previousPinwheel.placements[0],{id:'armor-light',x:0,y:0,rotation:0});
const elbow=EQUIPMENT.find(item=>item.id==='armor-light');
const elementalIds=['metal','wood','water','earth','rain','thunder','electric'];
for(let level=0;level<=3;level++){
 const masks=elementalIds.map(id=>ASSEMBLY_BOARDS.get(id).levels[level].join(''));
 assert.equal(new Set(masks).size,elementalIds.length);
 for(const mask of masks)assert.equal(mask.split('#').length-1,[16,20,25,30][level]);
}
for(const id of elementalIds){
 const previousRevision=['rain','thunder','electric'].includes(id)?3:2;
 const saves={boardRevision:previousRevision,ultimate:id,rolls:{'armor-light':{shapeId:'armor-white-domino'}},
  boards:{[id]:{level:0,placements:[{id:'armor-light',x:2,y:2,rotation:0}]}}};
 const model=new AssemblyLoadout(saves);
 const empty=new AssemblyLoadout({ultimate:id});
 for(const skill of ['shield','longarm','drain','focus'])assert(empty.firstFit(skill),id+' can fit '+skill);
 assert.equal(model.placements.length,1);
 assert.deepEqual(new AssemblyLoadout(model.snapshot()).placements,model.placements);
}
const relocated=new AssemblyLoadout({boardRevision:2,ultimate:'water',rolls:{'armor-light':{shapeId:'armor-white-domino'}},
 boards:{water:{level:0,placements:[{id:'armor-light',x:1,y:1,rotation:0}]}}});
assert.equal(relocated.placements.length,1);
assert(relocated.check('armor-light',relocated.placements[0].x,relocated.placements[0].y,relocated.placements[0].rotation).ok);
assert.equal(shapePoolFor(elbow).length,1);
console.log('ASSEMBLY_PROGRESSION_VERIFIED');
