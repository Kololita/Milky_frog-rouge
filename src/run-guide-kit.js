import {AssemblyLoadout} from './assembly-board.js';
import {NODE_LABELS} from './run-rules.js';

export const scrap='guide-scrap';
export const spare='charm-thread';
export const guideKey='naiwa-first-expedition-v1';

// Operate on the new run's own map and inventory. Never modify a shared loot pool.
export function prepareGuidedRun(run){
 run.guide={done:{},enabled:true};
 for(const node of run.map.rows[1])Object.assign(node,{type:'monster',name:NODE_LABELS.monster,encounter:null});
 const board=run.startingAssembly;
 const model=new AssemblyLoadout(board,new Set([...run.inventory,'shield','armor-light']));
 for(const id of ['shield','armor-light']){
  const p=model.firstFit(id);
  if(p&&model.place(id,p.x,p.y,p.rotation).ok&&!run.inventory.includes(id))run.inventory.push(id);
 }
 return model.snapshot();
}

// Keep any player edits. Only use empty squares, and leave one matching replacement in the bag.
export function prepareSecondBoard(run,assembly){
 const ids=[scrap,'armor-heavy','fist-steel','charm-recovery','armor-padded','fist-wrap','charm-copper','armor-soft','fist-iron'];
 const model=new AssemblyLoadout(assembly,new Set([...run.inventory,...ids]));
 const add=id=>{if(!run.inventory.includes(id))run.inventory.push(id);};
 add('longarm');add(spare);
 for(const id of ids){
  if(run.inventory.includes(id))continue;
  const p=model.firstFit(id);
  if(p&&model.place(id,p.x,p.y,p.rotation).ok){
   add(id);
   if(id===scrap)run.guide.socket=p;
  }
 }
 run.guide.boardPrepared=true;
 run.guide.initial=model.placements.map(p=>p.id);
 return model.snapshot();
}
