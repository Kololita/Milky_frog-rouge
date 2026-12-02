import assert from 'node:assert/strict';
import {RunProgress,generateRunMap,MAP_LAYOUT} from '../src/run-map.js';
import {runClasses,rollRunBoons} from '../src/run-start.js';
import {createRunSaveStore} from '../src/run-save.js';

const orientation=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
for(let seed=0;seed<50;seed++){
 const map=generateRunMap(seed);
 assert.equal(map.rows.length,MAP_LAYOUT.layers);
 assert(map.rows[0].every(node=>node.type==='monster'));
 assert.equal(map.rows.at(-1).length,1);
 assert.equal(map.rows.at(-1)[0].type,'boss');
 const nodes=new Map(map.nodes.map(node=>[node.id,node])),incoming=new Map(),edges=[];
 for(const [layer,row] of map.rows.entries()){
  assert(row.length>0&&row.length<=6);
  for(const node of row){
   assert(Number.isFinite(node.x)&&Number.isFinite(node.y)&&node.y>=0&&node.y<=map.height);
   if(layer<3)assert(!['shop','rest','elite'].includes(node.type));
   if(layer<4)assert.notEqual(node.type,'elite');
   assert(node.next.length<=3);
   if(layer===map.rows.length-1)assert.equal(node.next.length,0);
   else assert(node.next.length>0);
   for(const id of node.next){
    const target=nodes.get(id);
    assert.equal(target.layer,layer+1);
    if(target.type==='boss')assert.equal(node.type,'rest');
    if(['elite','shop','rest'].includes(node.type))assert.notEqual(target.type,node.type);
    edges.push([node,target]);
    incoming.set(id,(incoming.get(id)??0)+1);
   }
  }
 }
 for(const node of map.nodes.filter(node=>node.layer>0))assert(incoming.get(node.id)>=1&&incoming.get(node.id)<=3);
 for(const [index,a] of map.nodes.entries())for(const b of map.nodes.slice(index+1))
  assert(Math.hypot(a.x-b.x,a.y-b.y)>=MAP_LAYOUT.minNodeDistance-1e-6,`Seed ${seed}: ${a.id} / ${b.id}`);
 for(const [index,[a,b]] of edges.entries())for(const [c,d] of edges.slice(index+1))
  assert(!(orientation(a,b,c)*orientation(a,b,d)<0&&orientation(c,d,a)*orientation(c,d,b)<0),`Seed ${seed}: crossing edges`);
 const count=type=>map.nodes.filter(node=>node.type===type).length;
 assert(count('elite')>=6&&count('elite')<=10);
 const routeRests=count('rest')-map.rows.at(-2).length;
 assert(routeRests>=5&&routeRests<=8);
}
const seed=Array.from({length:100},(_,i)=>String(100000000+i)).find(value=>rollRunBoons(value)[1].id==='talent-gift');
assert(seed);
const setup={ultimate:runClasses()[0].id,boon:'talent-gift'};
const run=new RunProgress(seed,setup);
assert.equal(run.status,'startingReward');
assert.deepEqual(run.talentChoices,new RunProgress(seed,setup).talentChoices);
const storage=new Map(),save=createRunSaveStore({getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)});
assert(save.save({run:run.snapshot(),assembly:run.startingAssembly,player:{health:100,potions:4}}));
const resumed=RunProgress.restore(save.read().run),[opening]=resumed.talentChoices;
assert(resumed.claimTalent(opening));
assert(!resumed.claimTalent(opening));
assert.equal(resumed.status,'map');
resumed.selected=resumed.map.nodes.find(node=>node.type==='elite');resumed.status='battle';
assert(resumed.finish(true));
const [first,second]=resumed.talentChoices;
assert(first&&second&&first!==second);
assert(!resumed.claimTalent(first));
assert(resumed.claimReward(resumed.lootChoices[0]));
assert.equal(resumed.status,'reward');
const afterLoot=RunProgress.restore(resumed.snapshot());
assert.deepEqual(afterLoot.talentChoices,[first,second]);
assert(afterLoot.claimTalent(first));
assert(afterLoot.advance());
