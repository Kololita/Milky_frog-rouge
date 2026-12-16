import assert from 'node:assert/strict';
import {Scene} from 'three';
import {RunProgress} from '../src/run-map.js';
import {createVictoryScene} from '../src/victory-scene.js';
import {createCameraOcclusion} from '../src/camera-occlusion.js';

const seed='125705422';
function wonRoom(type='monster',artisan=false){
 const run=new RunProgress(seed);
 if(type==='boss'){
  const boss=run.map.rows.at(-1).find(node=>node.type==='boss');
  run.layer=boss.layer;
  run.replaceRoom(boss,{type:'boss',encounter:boss.encounter});
 }else if(type==='elite'){
  const elite=run.map.nodes.find(node=>node.type==='elite');
  run.layer=elite.layer;
  run.replaceRoom(elite,{type:'elite',encounter:elite.encounter});
 }else assert(run.select(run.available()[0].id));
 assert(run.begin());
 assert(run.finish(true,1,{aftermath:true,artisan}));
 return run;
}
const restore=run=>RunProgress.restore(structuredClone(run.snapshot()));
const chest=wonRoom();
const initialGold=chest.gold;
assert(chest.lastGoldReward>0);
assert.equal(chest.aftermath.stage,'unopened');
assert(chest.available().length>0);
assert(!chest.select(chest.available()[0].id));
assert(!chest.claimReward(chest.lootChoices[0]));
const reloaded=restore(chest);
assert(reloaded.openAftermath());
assert(reloaded.gold>initialGold);
assert(!reloaded.openAftermath());
assert(reloaded.claimReward(reloaded.lootChoices[0]));
assert(reloaded.finishAftermath());
assert.equal(reloaded.aftermath.stage,'claimed');
assert.equal(restore(reloaded).aftermath.stage,'claimed');
assert(reloaded.leaveAftermath());
assert.equal(reloaded.status,'map');
assert(reloaded.select(reloaded.available()[0].id));

const skipped=restore(chest);
assert(skipped.leaveAftermath());
assert.equal(skipped.gold,initialGold);
assert.equal(skipped.lootChoices.length,0);

const elite=wonRoom('elite',true);
assert(elite.openAftermath());
while(elite.lootChoices.length)assert(elite.claimReward(elite.lootChoices[0]));
assert.equal(elite.status,'reward');
assert(elite.talentChoices.length>0);
while(elite.talentChoices.length)assert(elite.claimTalent(elite.talentChoices[0]));
assert(elite.finishAftermath());
assert(elite.aftermath.artisan);

const final=restore(wonRoom('boss'));
assert.equal(final.aftermath.kind,'trophy');
assert.equal(final.status,'victory');
assert(!final.advance());
assert(!final.finishAftermath());
assert(!final.leaveAftermath());
assert(final.openAftermath());
assert(final.finishAftermath());
assert.equal(final.status,'won');
assert(!final.aftermath);

const prompt={hidden:true,lastElementChild:{}};
const hud={hidden:true,classList:{toggle(){}}};
let clinks=0;
const scene=new Scene(),view=createVictoryScene(scene,prompt,hud,()=>clinks++);
const branches=[{id:'a',type:'shop'},{id:'b',type:'elite'},{id:'c',type:'event'}];
view.show(chest.aftermath,0,9.75,Math.PI/2,branches,i=>({x:5*(i-1),z:9.75,scale:1.54}));
assert.equal(scene.getObjectByName('双凤星匣').rotation.y,Math.PI/2);
const portals=view.root.children.filter(o=>o.name==='路线传送门'&&o.visible);
assert.equal(portals.length,3);
const portal=portals[1];
assert.equal(new Set(portals.map(o=>o.children.find(child=>child.material?.uniforms?.routeTint).material.uniforms.routeTint.value.getHex())).size,3);
portals.forEach((gate,i)=>assert.equal(view.nearest(gate.position),branches[i]));
const occlusion=createCameraOcclusion(scene);
occlusion.prepare();
portal.traverse(mesh=>assert(!occlusion.states.has(mesh)));
assert.deepEqual(view.focusPosition.toArray(),[0,0,0]);
assert.equal(view.nearest({x:0,z:0}),'chest');
assert.equal(view.nearest({x:0,z:9.75}),branches[1]);
view.update({x:0,z:0});
assert.equal(prompt.lastElementChild.textContent,'开启宝箱');
const clock=performance.now;
try{
 let time=clock.call(performance);
 performance.now=()=>time;
 for(const gold of [0,12]){
  view.animate('opened',gold);
  time+=300;view.update({x:0,z:0});assert.equal(clinks,0);
  time+=60;view.update({x:0,z:0});view.update({x:0,z:0});
  assert.equal(clinks,Number(gold>0));
 }
}finally{performance.now=clock;}
assert.deepEqual(view.focusPosition.toArray(),[0,0,0]);
assert.equal(view.nearest({x:0,z:0}),null);
view.animate('claimed');
assert.deepEqual(view.focusPosition.toArray(),portal.position.toArray());
view.show({kind:'chest',stage:'claimed'},Math.PI/2,9,0,branches.slice(0,1),()=>({x:9,z:0}));
assert.equal(portals.filter(p=>p.visible).length,1);
assert.equal(view.focusPosition.x,9);
view.show({kind:'trophy',stage:'unopened'},0,9.75);
assert.deepEqual(view.focusPosition.toArray(),[0,0,0]);
assert.equal(view.nearest({x:0,z:0}),'trophy');
assert.equal(view.nearest({x:0,z:9.75}),null);
view.clear();
assert(hud.hidden&&!view.root.visible);
