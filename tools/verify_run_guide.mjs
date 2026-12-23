import assert from 'node:assert/strict';
import {RunProgress} from '../src/run-map.js';
import {runClasses} from '../src/run-start.js';
import {AssemblyLoadout} from '../src/assembly-board.js';
import {EQUIPMENT} from '../src/equipment-catalog.js';
import {readFileSync} from 'node:fs';
import {prepareGuidedRun,prepareSecondBoard,scrap,spare,guideKey} from '../src/run-guide-kit.js';

for(const file of ['main','preload'])assert(readFileSync(new URL('../desktop/'+file+'.cjs',import.meta.url),'utf8').includes(guideKey));
assert(!EQUIPMENT.some(item=>item.id===scrap));
for(const {id:ultimate} of runClasses()){
 const setup={ultimate,ascension:0};
 const normal=new RunProgress(281,setup);
 for(const id of normal.map.rows[0].map(n=>n.id)){
  const run=new RunProgress(281,setup);
  const board=prepareGuidedRun(run);
  const first=new AssemblyLoadout(board,new Set(run.inventory));
  assert.equal(first.loadout.skill,'shield');
  assert.equal(first.loadout.scales?.shield??1,1);
  assert.equal(run.select(id).encounter,'raider');
  assert(run.map.rows[1].every(node=>node.type==='monster'));
  run.guide.done.jump=true;
  const restored=RunProgress.restore(JSON.parse(JSON.stringify(run.snapshot())));
  assert(restored.guide.done.jump);
  const next=prepareSecondBoard(restored,board);
  const model=new AssemblyLoadout(next,new Set(restored.inventory));
  assert.equal(model.loadout.emptyCells,0,ultimate);
  assert(model.remove(scrap));
  const {x,y}=restored.guide.socket;
  assert(model.place(spare,x,y).ok);
  assert.equal(model.loadout.skill,'shield');
  assert(!model.check('longarm',x,y).ok);
  model.remove('shield');
  assert(model.firstFit('longarm'),ultimate+' spare skill cannot replace shield');
 }
 assert.deepEqual(new RunProgress(281,setup).snapshot(),normal.snapshot());
 assert(!normal.guide&&!normal.inventory.includes(scrap));
}
console.log('RUN_GUIDE_VERIFIED: guided routes, skill, scrap replacement, save and isolation');
