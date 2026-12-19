import assert from 'node:assert/strict';
import {RUN_TALENTS,rollTalentChoices,EVENT_TALENTS} from '../src/run-talents.js';
import {ELEMENTAL_ULTIMATES} from '../src/elemental-ultimates.js';
import {Battle} from '../src/battle.js';
import {AssemblyLoadout,ASSEMBLY_BOARDS} from '../src/assembly-board.js';
import {equipmentBonuses} from '../src/equipment.js';
import {seededRandom} from '../src/run-random.js';
import {RunProgress} from '../src/run-map.js';
import {eventForNode,resolveRunEvent,rollWorkshopOffers,workshopFee,RUN_EVENTS} from '../src/run-events.js';
import {EQUIPMENT} from '../src/equipment-catalog.js';
const near=(x,y)=>assert(Math.abs(x-y)<1e-5,x+' vs '+y);
const make=talents=>{
 const b=new Battle();b.reset('practice',{runTalents:talents,ascension:4});b.applyEquipment({ultimate:'metal'},false);return b;
};
const hit=(b,options={})=>b.damageEnemy(b.enemy,10,{impactLevel:0,origin:{x:0,z:0},source:'melee',punch:true,...options});
for(const [id,threshold] of [['workshop',60],['apprentice',30],['master',50]]){
 const {available}=RUN_EVENTS.find(event=>event.id===id);
 for(const ascension of [0,4])for(const gold of [threshold-1,threshold]){
  assert.equal(available({run:{ascension,inventory:[]},state:{gold,canHinge:true,canTrim:true}}),gold>=threshold);
 }
}
const random=seededRandom(744);
assert.equal(Object.keys(RUN_TALENTS).length,33);
for(let i=0;i<5000;i++){
 const [a,b]=rollTalentChoices(random);assert(a!==b&&RUN_TALENTS[a]&&RUN_TALENTS[b]&&!EVENT_TALENTS[a]&&!EVENT_TALENTS[b]);
}
{
 const b=make({skillCost:1,emptyBoard:1,kill:1,simpleBoard:1,guard:1,potion:1,goldShield:4});
 b.applyEquipment({ultimate:'metal',skill:'shield',openCells:20,emptyCells:10,basicCells:10},false);
 b.player.energy=45;assert(b.canUseSkill);b.beginSkill();near(b.player.energy,0);
 near(b.ultimateCost,72);b.player.energy=71.99;assert(!b.canUseUltimate);b.player.energy=72;assert(b.canUseUltimate);
 near(b.potionHealRatio,.6);b.defeated=2;near(hit(b),12.96);
 b.runGold=900;b.player.shield=0;b.startTalentEncounter();near(b.player.shield,100);
 b.applyEquipment({ultimate:'electric',emptyCells:10},false);
 b.player.energy=100;assert(b.beginUltimate());near(b.electricChain.stats.energyPerTick,ELEMENTAL_ULTIMATES.electric.energyPerTick*.72);
}
{
 const b=make({laughEnergy:2});
 assert(b.beginActiveLaugh());b.time=2.1;b.endActiveLaugh();
 hit(b,{punch:false});near(b.player.energy,2);
 hit(b);hit(b);hit(b);near(b.player.energy,48);
 assert(b.beginActiveLaugh());b.time+=2.1;b.endActiveLaugh();b.time+=8.01;hit(b);near(b.player.energy,50);
}
{
 const b=make({dodgePose:1,dodge:1});
 b.reset('stonekeeper',{runTalents:{dodgePose:1,dodge:1}});
 const e=b.enemy;Object.assign(e,{x:0,z:1,heading:Math.PI});
 b.player.pose=20;
 b.strikePlayer({x:0,z:0,height:0,heading:0,guarding:true,guardElapsed:.045,guardPerfectScale:1,guardToken:18},e.stats.moves[0]);
 near(b.player.pose,25);
 b.strikePlayer({x:0,z:0,height:0,heading:0,dodgeName:'DodgeRoll',dodgeElapsed:.15},e.stats.moves[0]);
 near(b.player.pose,30);near(b.talentDodgeUntil,8);
}
{
 const run=new RunProgress('123456789',{ultimate:'wood'});
 run.talents={oath:1,spring:1};
 const b=make({});b.reset('practice',run.playerModifiers);const before=b.player.attackPower;
 hit(b);near(b.player.attackPower,before+.3);
 b.absorbPlayerDamage(20,true);near(b.player.attackPower,before-.7);
 const hp=b.player.health;b.time+=10;b.healSpring();near(b.player.health,hp+10);
 b.absorbPlayerDamage(5,true);b.time+=20;b.healSpring();near(b.player.health,hp+10);
 const restored=RunProgress.restore(JSON.parse(JSON.stringify(run.snapshot())));
 b.reset('practice',restored.playerModifiers);near(b.player.attackPower,before-1.7);
 for(let i=0;i<50;i++)b.absorbPlayerDamage(.1,true);near(b.player.attackPower,1);
}
for(const ultimate of ASSEMBLY_BOARDS.keys()){
 const model=new AssemblyLoadout({ultimate}),old=model.loadout.openCells;
 assert(model.signContract(random));assert(!model.signContract(random));assert.equal(model.loadout.openCells,old-3);
 const item='charm-sparkcoil';let result;
 for(let y=0;y<model.mask().length;y++){
  for(let x=0;x<model.mask()[0].length;x++){
   const test=model.check(item,x,y);
   if(test.ok&&test.green>0&&test.scale<1){result=model.place(item,x,y);break;}
  }
  if(result)break;
 }
 assert(result);near(equipmentBonuses(model.loadout).attack,1.5*Math.sqrt(result.green/3));
 assert(!model.check(item,-1,0).ok);
 const copy=new AssemblyLoadout(model.snapshot());
 assert.deepEqual(copy.loadout,model.loadout);
 while(copy.upgrade(ultimate))for(const i of copy.sealed[ultimate])assert.equal(copy.mask().join('')[i],'.');
}
{
 const run=new RunProgress('127000000'),state={capacity:8,potions:7,gold:100,upgradeItems:['a','b']};
 const relay=RUN_EVENTS.find(e=>e.id==='relay');assert(relay.available({state}));assert(!relay.available({state:{...state,potions:8}}));
 const owned=EQUIPMENT.map(item=>item.id);
 const forge=level=>rollWorkshopOffers({eventSeed:56},owned,{},4,level);
 assert.deepEqual([0,1,2,3,4].map(workshopFee),[20,25,30,35,null]);
 for(const group of forge(3)){assert.equal(group.offers.length,3);assert(group.offers.every(o=>o.item.id.endsWith('~1')));}
 const grade=o=>['white','green','blue','purple','gold'].indexOf(o.item.rarity);
 assert(forge(4).flatMap(g=>g.offers).reduce((s,o)=>s+grade(o),0)>forge(0).flatMap(g=>g.offers).reduce((s,o)=>s+grade(o),0));
 let fights=0;
 for(let eventSeed=0;eventSeed<2000;eventSeed++){
  const node={eventSeed,eventId:'toll'};
  const outcome=resolveRunEvent(node,1,state,[],run);
  assert.deepEqual(outcome,resolveRunEvent(node,1,state,[],run));
  if(outcome.ambush)fights++;
 }
 assert(fights>900&&fights<1100);
 for(const id of ['cache','ambush']){
  const past=run.map.nodes[0];past.eventId=id;run.path=[past.id];
  for(let eventSeed=0;eventSeed<500;eventSeed++)assert.notEqual(eventForNode({eventSeed,layer:12},null,{run,state}).id,id);
 }
}
console.log('Event talents, nine contract boards, forge, repeat events and combat checks passed');
