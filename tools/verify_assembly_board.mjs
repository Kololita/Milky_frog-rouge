import assert from 'node:assert/strict';
import {AssemblyLoadout,ASSEMBLY_BOARD_REVISION,ASSEMBLY_BOARDS,assemblyBoardOffset,registerAssemblyBoard,shapeCells} from '../src/assembly-board.js';
import {EQUIPMENT} from '../src/equipment.js';
const size=m=>m.join('').split('#').length-1;
const placeFirst=(model,id)=>{
 const fit=model.firstFit(id);
 assert(fit,id);
 assert(model.place(id,fit.x,fit.y,fit.rotation).ok);
};
for(const [id,{levels}] of ASSEMBLY_BOARDS){
 assert.deepEqual(levels.map(size),[16,20,25,30],id);
 const previous=new AssemblyLoadout({boardRevision:7,ultimate:id,boards:{[id]:{level:6}}});
 assert.equal(previous.board().level,3);
 assert.deepEqual(previous.mask(),levels[3]);
 const model=new AssemblyLoadout({boardRevision:ASSEMBLY_BOARD_REVISION,ultimate:id});
 assert.equal(model.mask().length,id==='metal'?6:7);
 placeFirst(model,'armor-light');
 for(let level=1;level<=3;level++){
  const [before]=model.placements,{x,y}=assemblyBoardOffset(levels[level-1],levels[level]);
  assert(model.upgrade(id));
  assert.deepEqual(model.placements,[{...before,x:before.x+x,y:before.y+y}]);
  assert.deepEqual(new AssemblyLoadout(model.snapshot()).snapshot(),model.snapshot());
 }
 assert(!model.upgrade(id));
}
const m=new AssemblyLoadout();
assert(!m.place('armor-light',0,0).ok);
placeFirst(m,'armor-light');
const [placement]=m.placements;
assert(!m.place('fist-iron',placement.x,placement.y).ok);
while(m.upgrade('rage')){}
m.clear();placeFirst(m,'longarm');
assert.equal(m.check('drain',4,4).reason,'装配台最多安装一个技能');
m.remove('longarm');placeFirst(m,'drain');m.clear();
assert.equal(m.loadout.ultimate,'rage');assert.equal(m.loadout.emptyCells,30);assert.equal(m.loadout.basicCells,0);assert(!m.loadout.installed);
for(const item of EQUIPMENT.filter(i=>i.slot!=='ultimate')){assert(item.shape);const model=new AssemblyLoadout();while(model.upgrade('rage')){}const fit=model.firstFit(item.id);assert(fit,item.id);assert(model.place(item.id,fit.x,fit.y,fit.rotation).ok);assert.equal(new Set(shapeCells(item.shape).map(String)).size,shapeCells(item.shape).length);}
const owned=new Set(['rage']);assert(!new AssemblyLoadout({},owned).place('armor-light',placement.x,placement.y).ok);
const damaged=new AssemblyLoadout({boardRevision:7,boards:{rage:{placements:[placement,placement,null,{id:'bad',x:1,y:1}]}}});assert.equal(damaged.placements.length,1);new AssemblyLoadout({boards:{rage:null}});
EQUIPMENT.push({id:'test-ultimate',slot:'ultimate',name:'测试'});registerAssemblyBoard('test-ultimate',{levels:[['##....','##....','......','......','......','......']]});assert(m.selectUltimate('test-ultimate'));assert.equal(size(m.mask()),4);assert.equal(m.board().level,0);assert(m.selectUltimate('rage'));assert.equal(m.board().level,3);EQUIPMENT.pop();ASSEMBLY_BOARDS.delete('test-ultimate');
