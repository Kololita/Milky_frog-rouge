import assert from 'node:assert/strict';
import {EQUIPMENT} from '../src/equipment-catalog.js';
import {RunProgress,shopOffers} from '../src/run-map.js';
import {RUN_EVENTS,eventForNode,resolveRunEvent,rollWorkshopOffers} from '../src/run-events.js';
import {resolveEquipment,rollEquipment} from '../src/equipment-rolls.js';
import {createLootProtection,rollBattleLoot,rollLoot} from '../src/loot.js';

const player={gold:200,health:70,maxHealth:120,attack:20,potions:3,capacity:6};
function scenario(event,types=['monster','elite','rest','monster','rest','boss']){
 const run=new RunProgress('082412765');
 const nodes=['event',...types].map((type,layer)=>({
  id:`${layer}-0`,type,layer,eventSeed:31227+layer,encounterRoll:792+layer,
  next:layer<types.length?[`${layer+1}-0`]:[],
 }));
 nodes[0].eventId=event;
 run.map={...run.map,nodes,rows:nodes.map(node=>[node])};
 run.gold=player.gold;
 assert(run.select(nodes[0].id)&&run.beginEvent(player));
 return run;
}
const choice=(run,index,state={})=>resolveRunEvent(run.selected,index,{...player,gold:run.gold,...state},run.inventory,run);
function take(run,index){
 const effect=choice(run,index);assert(effect);
 run.gold=effect.gold;
 if(effect.plan)run.setEventPlan(effect.plan);
 assert(run.finishEvent());return effect;
}
function enter(run,type){
 const node=run.available().find(room=>room.type===type);
 assert(node,`next ${type}`);return run.select(node.id);
}
function win(run,data){
 assert(run.begin()&&run.finish(true,1,data));
 while(run.lootChoices.length)assert(run.claimReward(run.lootChoices[0]));
 while(run.talentChoices.length)assert(run.claimTalent(run.talentChoices[0]));
 assert(run.advance());
}
function rest(run){enter(run,'rest');assert(run.beginRest()&&run.finishRest());}
{
 const run=scenario('spring');
 const effect=take(run,0);assert.equal(effect.health,120);
 enter(run,'monster');assert.equal(effect.talent,'spring');assert.equal(run.battleStart().shield,0);win(run);
 enter(run,'elite');assert.equal(run.battleStart().shield,0);
}
{
 const run=scenario('traveler'),deal=choice(run,0);
 assert.equal(deal.potions,1);
 const {item,roll,upgrade}=deal.rewards[0];
 assert.equal(resolveEquipment(item,roll).rarity,'blue');
 assert.equal(resolveEquipment(item,roll,upgrade).rarity,'purple');
 assert.deepEqual(choice(run,0),deal);
 assert.equal(choice(run,0,{potions:1}),null);assert.equal(choice(run,1,{potions:1}).potions,0);assert.equal(choice(run,1).gold,300);
}
{
 const toll=scenario('toll'),effect=choice(toll,0);
 assert.equal(effect.capacity,1);assert.equal(effect.potions,4);assert.equal(effect.gold,160);
 assert.equal(choice(toll,1).gold,240);
}
{
 const run=scenario('cache',['elite','boss']);
 take(run,1);enter(run,'elite');assert.equal(run.battleStart().enemyHealthFactor,1.5);
 assert(run.begin()&&run.finish(true));
 const extra=run.extraLoot;
 assert(['purple','gold'].includes(resolveEquipment(extra.id,extra.roll).rarity));
 assert(run.claimReward(run.lootChoices[0]));assert.deepEqual(run.lootChoices,[extra.id]);
 assert(run.claimReward(extra.id));assert(!run.plans.cache);
}
{
 const run=scenario('shrine',['monster','elite','monster','monster','boss']);
 take(run,1);
 for(const type of ['monster','elite','monster']){
  enter(run,type);assert.equal(run.battleStart().energy,80);assert.equal(run.battleStart().damage,1.2);win(run);
 }
 enter(run,'monster');assert.equal(run.battleStart().energy,0);assert.equal(run.battleStart().damage,1);
 const elite=scenario('shrine',['monster','elite','boss']);
 take(elite,0);enter(elite,'monster');assert.equal(elite.battleStart().energy,0);win(elite);
 enter(elite,'elite');assert.equal(elite.battleStart().energy,100);
}
{
 const run=scenario('survey',['rest','rest','rest','rest','boss']);
 const first=run.map.rows[1][0],fork={...first,id:'1-1'};
 run.map.nodes.push(fork);run.map.rows[1].push(fork);run.selected.next.push(fork.id);
 const route=run.surveyRoute(run.selected);assert.equal(route.length,4);
 take(run,0);
 const restored=RunProgress.restore(JSON.parse(JSON.stringify(run.snapshot())));
 for(const id of route){assert(restored.select(id));assert(restored.beginRest()&&restored.finishRest());}
 assert.equal(restored.gold,150);assert(restored.pendingTalentChoice&&!restored.plans.guide);
 restored.offerGuideTalent();assert.equal(restored.talentChoices.length,2);
 assert(restored.claimTalent(restored.talentChoices[0]));assert.equal(restored.status,'map');
 const other=run.available().find(node=>node.id!==route[0]);
 assert(run.select(other.id)&&run.beginRest()&&run.finishRest());assert(!run.pendingTalentChoice&&!run.plans.guide);
}
{
 const contract=scenario('devil');
 assert.equal(choice(contract,0).talent,'devil');assert.equal(choice(contract,1).lostHealth,15);
 const oath=scenario('hunt');
 assert.equal(choice(oath,1,{potions:0}),null);assert.equal(choice(oath,1).potions,2);
 assert.equal(choice(oath,0).talent,'oath');
}
{
 const run=scenario('apprentice',['monster','monster','monster','boss']);
 take(run,1);
 for(let i=0;i<2;i++){enter(run,'monster');win(run);}
 enter(run,'monster');assert(run.begin()&&run.finish(true));
 assert.equal(run.talentChoices.length,1);
}
{
 const owned=EQUIPMENT.filter(item=>item.slot!=='ultimate'&&item.droppable!==false).map(item=>item.id);
 const gear=rollBattleLoot('elite',()=>.5,()=>0,owned,createLootProtection());
 assert.equal(gear.choices.length,3);assert(!gear.guaranteedSkill);
 for(const id of gear.choices){assert(id.includes('~'));assert(resolveEquipment(id,rollEquipment(id)).shape);}
 assert.equal(rollLoot('elite',()=>0,owned,undefined,{slot:'skill'}).length,0);
 assert(shopOffers({encounterRoll:5},owned).every(i=>i.id.includes('~')));
 const run=scenario('commission'),before={...run.lootProtection};
 const offers=rollWorkshopOffers(run.selected,owned,run.lootProtection);
 assert.deepEqual(offers.map(group=>group.offers.length),[3,3,3]);
 assert.deepEqual(run.lootProtection,before);
 run.inventory=owned;
 for(let seed=0;seed<200;seed++)assert.notEqual(eventForNode({eventSeed:seed,layer:5,next:[]},null,{state:player,run}).id,'master');
 const master=scenario('master');master.inventory=owned;assert.equal(choice(master,0),null);
}
assert.equal(RUN_EVENTS.length,15);
{
 let offers=0;
 const run=new RunProgress('100000001'),node=run.map.nodes.find(n=>n.type==='event');
 for(let i=0;i<10000;i++){
  run.map.seed=String(100000000+i);
  if(eventForNode(node,null,{run,state:player}).id==='hiddenPool')offers++;
 }
 assert(offers>425&&offers<575);
 run.revealSurge();
 assert.equal(RunProgress.restore(JSON.parse(JSON.stringify(run.snapshot()))).map.rows.at(-1)[0].encounter,'surge');
 assert.equal(new RunProgress('100000001').map.rows.at(-1)[0].encounter,'samurai');
}
console.log('RUN_EVENTS_VERIFIED');
