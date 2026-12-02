import assert from 'node:assert/strict';
import {AssemblyLoadout,ASSEMBLY_BOARDS,registerAssemblyBoard,shapeCells} from '../src/assembly-board.js';
import {EQUIPMENT,equipmentBonuses} from '../src/equipment.js';
const size=m=>m.join('').split('#').length-1;
const m=new AssemblyLoadout();assert.equal(size(m.mask()),16);
assert(!m.place('armor-light',0,0).ok);assert(m.place('armor-light',1,1).ok);assert(!m.place('fist-iron',1,1).ok);
assert(m.place('armor-padded',3,1).ok);assert.equal(equipmentBonuses(m.loadout).health,5);
assert(m.place('armor-light',1,2,1).ok);assert.equal(m.placements.length,2);
const before=m.placements;
for(const cells of [22,28,36]){assert(m.upgrade('rage'));assert.equal(size(m.mask()),cells);assert.deepEqual(m.placements,before);}
assert(!m.upgrade('rage'));
m.clear();assert(m.place('longarm',0,0).ok);assert(!m.place('drain',0,3).ok,'Two skills allowed');m.remove('longarm');assert(m.place('drain',0,3).ok);m.clear();assert.equal(m.loadout.ultimate,'rage');assert.equal(m.loadout.emptyCells,36);assert.equal(m.loadout.basicCells,0);assert(!m.loadout.installed);
for(const item of EQUIPMENT.filter(i=>i.slot!=='ultimate')){assert(item.shape);const model=new AssemblyLoadout();while(model.upgrade('rage')){}const fit=model.firstFit(item.id);assert(fit,item.id);assert(model.place(item.id,fit.x,fit.y,fit.rotation).ok);assert.equal(new Set(shapeCells(item.shape).map(String)).size,shapeCells(item.shape).length);}
const owned=new Set(['rage']);assert(!new AssemblyLoadout({},owned).place('armor-light',1,1).ok);
const damaged=new AssemblyLoadout({boards:{rage:{placements:[{id:'armor-light',x:1,y:1},{id:'armor-light',x:2,y:2},null,{id:'bad',x:1,y:1}]}}});assert.equal(damaged.placements.length,1);new AssemblyLoadout({boards:{rage:null}});
EQUIPMENT.push({id:'test-ultimate',slot:'ultimate',name:'测试'});registerAssemblyBoard('test-ultimate',{levels:[['##....','##....','......','......','......','......']]});assert(m.selectUltimate('test-ultimate'));assert.equal(size(m.mask()),4);assert.equal(m.board().level,0);assert(m.selectUltimate('rage'));assert.equal(m.board().level,3);EQUIPMENT.pop();ASSEMBLY_BOARDS.delete('test-ultimate');
