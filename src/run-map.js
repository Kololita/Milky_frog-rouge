import {rankOf,flaskScale,priceScale,goldScale} from './ascension.js';
import {RUN_TALENTS,rollTalentChoices,talentMultiplier} from './run-talents.js';
import {rollMonsterEquipment} from './monster-equipment.js';
import {deriveSeed,formatMapSeed,newMapSeed,seededRandom} from './run-random.js';
import {arrangeRunMap} from './run-map-layout.js';
import {nextEquipmentUpgrade,rollSeededEquipment} from './equipment-rolls.js';
import {personalSeed,personalPool,rollLoot,rollBattleLoot,createLootProtection,hasLootAtLeast,gearCatalog} from './loot.js';
import {STARTING_ITEMS,EQUIPMENT} from './equipment-catalog.js';
import {chooseElite,chooseFormation} from './encounter-formations.js';
import {ENERGY_STATS,POTION_STATS} from './battle-values.js';
import {rollRunBoons,runBoon,runClasses} from './run-start.js';
import {ASSEMBLY_BOARD_REVISION,ASSEMBLY_ATTRIBUTES} from './assembly-board.js';
import {eventForNode} from './run-events.js';
import {MAP_LAYOUT,NODE_LABELS,SHOP_CATEGORIES,EXPEDITION_RULES} from './run-rules.js';
export {MAP_LAYOUT,NODE_LABELS,SHOP_CATEGORIES,EXPEDITION_RULES,WORKSHOP_VOUCHER_PRICE} from './run-rules.js';
const NODE_WEIGHTS=[['elite',2],['rest',2],['shop',1],['event',4],['monster',5]];
const MIN_ROW_WIDTH=3,MAX_ROW_WIDTH=6,MAX_NODE_DEGREE=3;
const corridorPatterns=new Map();
export const SHOP_SERVICE_PRICE=10;
const SHOP_UPGRADE_PRICES={hinge:[SHOP_SERVICE_PRICE,10],trim:[SHOP_SERVICE_PRICE,10],potion:[50,25]};
const STARTING_GOLD=50;
const SHOP_PRICES={white:24,green:38,blue:58,purple:82,gold:110};
const GOLD_DROPS={monster:[10,20],elite:[30,50]};
function shuffle(items,random){
 for(let i=items.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));
  [items[i],items[j]]=[items[j],items[i]];
 }
 return items;
}
function planarPatterns(fromWidth,toWidth){
 const key=`${fromWidth}:${toWidth}`;
 if(corridorPatterns.has(key))return corridorPatterns.get(key);
 const patterns=[],edges=[];
 const outgoing=Array(fromWidth).fill(0),incoming=Array(toWidth).fill(0);
 // Advancing monotonically across both rows covers every room and preserves lane order.
 function visit(from,to){
  if(outgoing[from]===MAX_NODE_DEGREE||incoming[to]===MAX_NODE_DEGREE)return;
  outgoing[from]++;incoming[to]++;edges.push([from,to]);
  if(from===fromWidth-1&&to===toWidth-1){
   const branches=outgoing.filter(degree=>degree>1).length;
   const drift=edges.reduce((sum,[a,b])=>sum+Math.abs((a+.5)/fromWidth-(b+.5)/toWidth),0);
   patterns.push({edges:[...edges],outgoing:[...outgoing],branches,drift:drift/edges.length});
  }
  if(from+1<fromWidth&&to+1<toWidth)visit(from+1,to+1);
  if(from+1<fromWidth)visit(from+1,to);
  if(to+1<toWidth)visit(from,to+1);
  edges.pop();outgoing[from]--;incoming[to]--;
 }
 visit(0,0);
 corridorPatterns.set(key,patterns);
 return patterns;
}
function connectRows(rows,parents,random){
 const forcedDepth=new Map();
 for(let layer=0;layer<rows.length-1;layer++){
  const from=rows[layer],to=rows[layer+1];
  const depth=from.map(node=>forcedDepth.get(node.id)??0);
  const desiredBranches=from.length*(.45+random()*.2);
  let chosen,best=Infinity;
  for(const pattern of planarPatterns(from.length,to.length)){
   const continuations=depth.reduce((sum,previous,index)=>
    sum+(pattern.outgoing[index]===1 ? .45*previous*previous : 0),0);
   const score=Math.abs(pattern.branches-desiredBranches)+continuations+2*pattern.drift+random();
   if(score<best){chosen=pattern;best=score;}
  }
  for(const [a,b] of chosen.edges){
   from[a].next.push(to[b].id);parents.get(to[b].id).push(from[a]);
   if(chosen.outgoing[a]===1){
    forcedDepth.set(to[b].id,Math.max(forcedDepth.get(to[b].id)??0,depth[a]+1));
   }
  }
 }
}
export function generateRunMap(seed){
 const root=formatMapSeed(seed),random=seededRandom(deriveSeed(root,'map')),last=MAP_LAYOUT.layers-1;
 const elite=6+Math.floor(random()*5),rest=5+Math.floor(random()*4),finalRests=3;
 const units=(elite+rest+finalRests)/4;
 const quotas=new Map(NODE_WEIGHTS.map(([type,weight])=>[type,Math.round(weight*units)]));
 quotas.set('elite',elite);
 quotas.set('rest',rest+finalRests);
 const widths=Array(last-1).fill(MIN_ROW_WIDTH);
 const safeLayers=shuffle(widths.map((_,layer)=>layer).filter(layer=>layer>=4&&layer<last-2&&layer%2===0),random);
 // Reserve enough capacity for both restricted types before distributing the remaining rooms.
 const reserved=Math.max(0,elite+rest-safeLayers.length*MIN_ROW_WIDTH);
 for(const layer of safeLayers.slice(0,reserved))widths[layer]++;
 const ordinaryCount=[...quotas.values()].reduce((sum,count)=>sum+count,0)-finalRests;
 for(let count=widths.reduce((sum,width)=>sum+width,0);count<ordinaryCount;count++){
  const expandable=widths.map((_,layer)=>layer).filter(layer=>widths[layer]<MAX_ROW_WIDTH);
  widths[expandable[Math.floor(random()*expandable.length)]]++;
 }
 widths.push(finalRests,1);
 const rows=Array.from({length:MAP_LAYOUT.layers},(_,layer)=>{
  const width=widths[layer];
  return Array.from({length:width},(_,lane)=>({
   id:`${layer}-${lane}`,layer,lane,encounterRoll:deriveSeed(root,`encounter:${layer}-${lane}`),
   eventSeed:deriveSeed(root,`event:${layer}-${lane}`),shopSeed:deriveSeed(root,`shop:${layer}-${lane}`),
   x:width===1?MAP_LAYOUT.width/2:45+lane*(MAP_LAYOUT.width-90)/(width-1)+(random()-.5)*12,
   y:MAP_LAYOUT.padding+(last-layer)*MAP_LAYOUT.rowGap,next:[],
  }));
 });
 const parents=new Map(rows.flat().map(node=>[node.id,[]]));
 connectRows(rows,parents,random);
 const nodes=rows.flat();
 function place(node,type){node.type=type;quotas.set(type,quotas.get(type)-1);}
 for(const node of rows[0])place(node,'monster');
 for(const node of rows[last-1])place(node,'rest');
 // Separate restricted nodes onto alternating rows before shuffling their positions.
 const safe=shuffle(safeLayers.flatMap(layer=>rows[layer]),random);
 for(const type of ['elite','rest'])while(quotas.get(type)>0)place(safe.pop(),type);
 const shopRows=shuffle(rows.slice(3,last-1).filter((_,i)=>i%2===0).flat(),random);
 while(quotas.get('shop')>0)place(shopRows.pop(),'shop');
 const early=shuffle(rows.slice(1,3).flat(),random);
 for(const node of early){
  const types=['event','monster'].filter(type=>quotas.get(type)>0);
  place(node,types[Math.floor(random()*types.length)]);
 }
 const free=shuffle(nodes.filter(node=>!node.type&&node.layer!==last),random);
 for(const [type,count] of quotas)for(let i=0;i<count;i++)place(free.pop(),type);
 rows[last][0].type='boss';

 // Trade positions while retaining the assigned counts and all edge constraints.
 const flexible=nodes.filter(node=>node.layer>0&&node.layer<last-1);
 const byId=new Map(nodes.map(node=>[node.id,node]));
 function fits(node){
  const {type,layer}=node;
  if((layer<4&&type==='elite')||(layer<3&&['rest','shop'].includes(type)))return false;
  if(!['elite','rest','shop'].includes(type))return true;
  return !parents.get(node.id).some(parent=>parent.type===type)&&!node.next.some(id=>byId.get(id).type===type);
 }
 for(const a of shuffle(flexible,random)){
  const b=flexible[Math.floor(random()*flexible.length)];
  if(a.type===b.type)continue;
  [a.type,b.type]=[b.type,a.type];
  if(!fits(a)||!fits(b))[a.type,b.type]=[b.type,a.type];
 }
 for(const node of nodes){
  const {type}=node;
  Object.assign(node,{type,name:NODE_LABELS[type],encounter:type==='boss'?'samurai':null});
 }
 arrangeRunMap(rows,MAP_LAYOUT,seededRandom(deriveSeed(root,'map-layout')));
 return {seed:root,rows,nodes,height:MAP_LAYOUT.height};
}
export function shopOffers(node,inventory,seat=0){
 const seed=node.shopSeed??deriveSeed(node.encounterRoll,'shop');
 const own=personalSeed(seed,seat);
 const pool=[...gearCatalog(inventory),...EQUIPMENT.filter(item=>item.slot==='skill'&&item.droppable!==false&&!inventory.includes(item.id))].filter(item=>SHOP_PRICES[item.rarity]!=null);
 return SHOP_CATEGORIES.flatMap(([slot])=>{
  const category=shuffle(personalPool(pool.filter(item=>item.slot===slot),seat,seed,slot==='skill'?1:2),seededRandom(deriveSeed(own,`stock:${slot}`)));
  return category.slice(0,slot==='skill'?1:2).map(item=>({
   id:item.id,price:SHOP_PRICES[item.rarity],roll:rollSeededEquipment(item.id,deriveSeed(own,`shape:${item.id}`)),
  }));
 });
}
export class RunProgress{
 static restore(data){
  const {map,selected,...state}=data;
  state.ascension=rankOf(state.ascension);
  const nodes=map.rows.flat(),byId=new Map(nodes.map(node=>[node.id,node]));
  if(state.layer<0||state.layer>map.rows.length||state.path.some(id=>!byId.has(id))||
     (!['map','startingReward'].includes(state.status)&&!byId.has(selected)))throw Error('无效的远征进度');
  const {ember,...plans}=state.plans??{};
  delete state.carryEnergy;
  if(state.status==='event'&&ember?.origin===selected)state.eventResult=null;
  if(state.status==='reward'){
   const ultimateIds=new Set(runClasses().map(item=>item.id));
   state.lootChoices=state.lootChoices.filter(id=>!ultimateIds.has(id));
   if(!state.lootChoices.length&&!state.talentChoices?.length)state.status='victory';
  }
  state.talents??={};state.eventStats??={};
  state.talentChoices??=[];
  state.lootUpgrades??={};
  state.shopPurchases??={};
  const run=Object.assign(Object.create(RunProgress.prototype),state,{plans,map:{...map,nodes},selected:byId.get(selected)??null});
  if(run.status==='event'&&!Object.hasOwn(run.selected,'eventId'))run.selected.eventId=eventForNode(run.selected).id;
  if(run.status==='preparing'&&run.selected.type==='elite'&&!run.selected.debugReplacement)run.assignElite(run.selected);
  return run;
 }
 snapshot(){
  const {map,selected,...state}=this;
  return {...state,map:{seed:map.seed,rows:map.rows,height:map.height},selected:selected?.id??null};
 }
 constructor(seed=newMapSeed(),setup=null,ascension=setup?.ascension){
  if(setup?.lootSeat)this.lootSeat=setup.lootSeat;
  this.ascension=rankOf(ascension);
  const mapSeed=formatMapSeed(seed);
  const boon=setup?rollRunBoons(mapSeed).find(option=>option.id===setup.boon):undefined;
  if(setup&&((setup.boon!=null&&!boon)||!runClasses().some(item=>item.id===setup.ultimate)))throw new Error('请选择可用的职业与开局增益');
  this.map=generateRunMap(mapSeed);this.status='map';this.layer=0;this.gold=boon?.loseGold?0:STARTING_GOLD+(boon?.gold??0);this.lastGoldReward=0;this.shopStock=[];this.shopPurchases={};this.path=[];this.selected=null;this.ordinaryBattles=0;this.lastOrdinary=null;
  this.eventStats={};this.talents={};this.talentChoices=[];
  this.inventory=setup?[setup.ultimate]:[...STARTING_ITEMS];
  if(setup){this.startingUltimate=setup.ultimate;this.startingAssemblyAttribute=Object.hasOwn(ASSEMBLY_ATTRIBUTES,setup.assemblyAttribute)?setup.assemblyAttribute:'health';this.startingBoonId=boon?.id;}
  this.lootChoices=[];this.lootRolls={};this.lootUpgrades={};this.equipmentRolls={};this.lootProtection=createLootProtection();this.guaranteedEliteSkill=false;this.plans={};this.roomNotices=[];
  if(boon?.talentReward){
   const pool=Object.keys(RUN_TALENTS),random=seededRandom(deriveSeed(mapSeed,'starting-talent'));
   this.talentChoices=[pool[Math.floor(random()*pool.length)]];
   this.status='startingReward';
  }
  if(boon?.reward){
   const random=seededRandom(deriveSeed(personalSeed(mapSeed,this.lootSeat),'starting-reward'));
   const owned=setup?.guided?[...this.inventory,'shield','armor-light']:this.inventory;
   this.lootChoices=rollLoot('monster',random,owned,createLootProtection(),{...boon.reward,...this.lootOptions});
   this.lootRolls=Object.fromEntries(this.lootChoices.map(id=>[id,rollSeededEquipment(id,deriveSeed(personalSeed(mapSeed,this.lootSeat),`starting-shape:${id}`))]));
   if(this.lootChoices.length)this.status='startingReward';
  }
 }
 get startingBoon(){return runBoon(this.startingBoonId);}
 get playerModifiers(){
  const boon=this.startingBoon;
  return {
   ascension:this.ascension,runTalents:this.talents,eventStats:this.eventStats,
   runHealthBonus:boon?.health??0,runHealthScale:boon?.healthScale??1,runPoseBonus:boon?.pose??0,
   runPotionCapacityDelta:(this.eventPotionCapacity??0)+(this.shopPurchases.potion??0)-(boon?.emptyPotions?POTION_STATS.capacity*flaskScale(this.ascension):boon?.potionCapacityLoss??0),
  };
 }
 get startingAssembly(){
  const ultimate=this.startingUltimate;
  if(!ultimate)return undefined;
  return {boardRevision:ASSEMBLY_BOARD_REVISION,ultimate,boards:{[ultimate]:{level:this.startingBoon?.boardLevel??0,attribute:this.startingAssemblyAttribute??'health',placements:[]}}};
 }
 get guidedRoute(){
  const guide=this.plans.guide;
  return guide?[guide.from,...guide.remaining]:[];
 }
 get cachePending(){return Boolean(this.plans.cache);}
 surveyRoute(node){
  const random=seededRandom(deriveSeed(this.map.seed,`survey-route:${node.id}`)),remaining=[];
  for(let step=0;step<4;step++){
   if(!node.next.length)return [];
   const id=node.next[Math.floor(random()*node.next.length)];
   remaining.push(id);node=this.map.rows[node.layer+1].find(room=>room.id===id);
  }
  return remaining;
 }
 setEventPlan(plan){
  if(plan.key==='guide'){
   this.plans.guide={from:this.selected.id,remaining:this.surveyRoute(this.selected)};
   return;
  }
  if(plan.key==='treasure'){
   const byId=new Map(this.map.nodes.map(node=>[node.id,node])),reachable=new Set(),pending=[...this.selected.next];
   for(const id of pending){if(reachable.has(id))continue;reachable.add(id);pending.push(...(byId.get(id)?.next??[]));}
   this.plans.treasure={remaining:shuffle([...reachable],seededRandom(this.seedFor('treasure'))).slice(0,3)};
   return;
  }
  this.plans[plan.key]={...plan,origin:this.selected.id};
 }
 eventGold(amount){return Math.round(amount*goldScale(this.ascension)*talentMultiplier(this.talents,'gold'));}
 settleBond(payout,message){
  const deposit=Math.min(payout,this.plans.bond.deposit);
  payout=deposit+this.eventGold(payout-deposit);
  this.gold+=payout;delete this.plans.bond;
  this.roomNotices.push(`旅契${message} · +${payout} 金币`);
 }
 visit(node){
  if(this.path.at(-1)===node.id)return;
  this.roomNotices=[];
  const {guide,bond}=this.plans;
  if(guide&&node.id!==guide.from){
   if(node.id!==guide.remaining[0]){
    delete this.plans.guide;this.roomNotices.push('巡山路线 · 已偏离');
   }else{
    guide.remaining.shift();guide.from=node.id;
    if(!guide.remaining.length){
     this.pendingTalentChoice=true;delete this.plans.guide;
     this.roomNotices.push('巡山路线完成 · 获得天赋选择');
    }
   }
  }
  const treasure=this.plans.treasure;
  if(treasure?.remaining.includes(node.id)){
   treasure.remaining=treasure.remaining.filter(id=>id!==node.id);
   const gold=this.eventGold(30);this.gold+=gold;this.roomNotices.push(`宝藏 · +${gold} 金币`);
   if(!treasure.remaining.length)delete this.plans.treasure;
  }
  if(!bond?.early&&bond?.type==='rest'&&node.type==='rest'&&--bond.remaining===0)this.settleBond(bond.deposit+bond.bonus,'履约');
  if(bond?.early&&node.id!==bond.origin){
   bond.qualified||=node.type===bond.type;
   bond.remaining--;
   if(bond.qualified&&bond.early)this.settleBond(bond.deposit+bond.bonus,'履约');
   else if(!bond.remaining)this.settleBond(bond.qualified?bond.deposit+bond.bonus:bond.refund??bond.deposit,'到期');
  }
  this.path.push(node.id);this.layer++;
  if(this.talents?.variedRoute&&!this.variedRouteReady){
   this.variedRouteRooms=[...(this.variedRouteRooms??[]),node.type].slice(-3);
   this.variedRouteReady=new Set(this.variedRouteRooms).size===3;
  }
 }
 get lootOptions(){return {ascension:this.ascension,seat:this.lootSeat,poolSeed:this.seedFor('offers')};}
 gearSeed(domain){return personalSeed(this.seedFor(domain),this.lootSeat);}
 seedFor(domain){return deriveSeed(this.map.seed,`${domain}:${this.selected?.id??'run'}`);}
 battleStart(){
  const {hunt,blessing,cache}=this.plans;
  const type=this.selected?.type;
  const openingEnergy=Math.max(blessing?.energy??0,type==='elite'?this.plans.eliteBlessing?.energy??0:0);
  return {
   energy:Math.min(ENERGY_STATS.max,openingEnergy),
   openingDamage:this.startingBoon?.openingDamage,shield:this.plans.springShield?.shield??0,damage:this.plans.blessing?.damage??1,
   enemyHealthFactor:(type==='boss'&&hunt&&!hunt.failed&&hunt.remaining===0
    ?hunt.bossHealthFactor??EXPEDITION_RULES.huntBossHealthFactor:1)*(this.cachePending?cache.healthFactor:1),
  };
 }
 available(){
  if(this.status==='shop')return (this.map.rows[this.selected.layer+1]??[]).filter(node=>this.selected.next.includes(node.id));
  if((this.status!=='map'&&this.aftermath?.kind!=='chest')||this.layer>=this.map.rows.length)return [];
  if(!this.path.length)return this.map.rows[this.layer];
  const previous=this.map.nodes.find(node=>node.id===this.path.at(-1));
  return this.map.rows[this.layer].filter(node=>previous.next.includes(node.id));
 }
 select(id){
  if(this.aftermath)return null;
  const node=this.available().find(room=>room.id===id);
  if(!node)return null;
  if(this.status==='shop')this.finishShop();
  if(!node.debugReplacement){
   if(node.type==='monster')node.encounter=this.guide?.enabled&&node.layer===0?'raider':chooseFormation(node,this.ordinaryBattles,this.lastOrdinary);
   if(node.type==='elite')this.assignElite(node);
  }
  this.selected=node;this.status='preparing';return node;
 }
 replaceRoom(node,{type,encounter,eventIndex}){
  node.type=type;
  node.debugReplacement=true;
  delete node.encounter;delete node.eventId;delete node.debugEventIndex;
  if(encounter!==undefined)node.encounter=encounter;
  else if(type==='monster')node.encounter=chooseFormation(node,this.ordinaryBattles,this.lastOrdinary);
  else if(type==='elite')this.assignElite(node);
  else if(type==='boss')node.encounter='samurai';
  if(eventIndex!==undefined)node.debugEventIndex=eventIndex;
  this.selected=node;this.status='preparing';
  this.shopStock=[];this.restActions=[];this.eventResult=null;
  this.lootChoices=[];this.lootRolls={};this.lootUpgrades={};this.lastGoldReward=0;
  delete this.aftermath;
 }
 assignElite(node){
  const previous=this.map.nodes.findLast(room=>room.type==='elite'&&this.path.includes(room.id));
  node.encounter=chooseElite(node,previous?.encounter);
 }
 cancel(){if(this.status==='preparing'){this.status='map';this.selected=null;}}
 revealSurge(){
  const boss=this.map.rows.at(-1).find(n=>n.type==='boss');
  if(boss){boss.encounter='surge';boss.name='史莱姆牢大';}
 }
 beginEvent(state={},excluded=[]){
  if(this.status!=='preparing'||this.selected.type!=='event')return false;
  const visited=new Set(this.path);
  const seen=new Set(this.map.nodes.filter(node=>Object.hasOwn(node,'eventId')&&visited.has(node.id)).map(node=>eventForNode(node).id));
  for(const id of excluded)seen.add(id);
  this.selected.eventId=eventForNode(this.selected,seen,{run:this,state:{...state,gold:this.gold}}).id;
  this.eventResult=null;this.status='event';return true;
 }
 finishEvent(){if(this.status!=='event')return false;this.eventResult=null;this.visit(this.selected);this.status='map';this.selected=null;return true;}
 begin(){if(this.status!=='preparing'||['rest','event','shop'].includes(this.selected.type))return false;if(this.selected.type==='monster'){this.ordinaryBattles++;this.lastOrdinary=this.selected.encounter;}this.status='battle';return true;}
 beginRest(){if(this.status!=='preparing'||this.selected.type!=='rest')return false;this.restActions=[];this.restReforge=null;this.status='rest';return true;}
 finishRest(){if(this.status!=='rest')return false;this.restActions=[];this.restReforge=null;delete this.plans.rest;this.visit(this.selected);this.status='map';this.selected=null;return true;}
 beginShop(){
  if(this.status!=='preparing'||this.selected.type!=='shop')return false;
  this.shopStock=shopOffers(this.selected,this.inventory,this.lootSeat);this.shopEquipmentBought=false;this.status='shop';
  const bond=this.plans.bond;
  if(bond?.early&&bond.type==='shop')this.settleBond(bond.deposit+bond.bonus,'履约');
  return true;
 }
 buy(id){
  const offer=this.shopStock.find(item=>item.id===id);
  if(this.status!=='shop'||!offer||this.inventory.includes(id))return null;
  const price=this.shopEquipmentPrice(offer.price);
  if(this.gold<price)return null;
  this.gold-=price;this.shopEquipmentBought=true;
  this.inventory.push(id);
  this.equipmentRolls[id]=offer.roll;
  return offer;
 }
 shopPrice(base){return Math.round(base*priceScale(this.ascension)*(1-(this.startingBoon?.shopDiscount??0)));}
 shopEquipmentPrice(base){return this.shopPrice(base*(this.shopEquipmentBought?1:talentMultiplier(this.talents,'firstPurchase')));}
 shopServicePrice(action){
  if(!Object.hasOwn(SHOP_UPGRADE_PRICES,action))return Infinity;
  if(this.plans.voucher?.action===action)return 0;
  const [base,step]=SHOP_UPGRADE_PRICES[action];
  return this.shopPrice(base+step*(this.shopPurchases[action]??0));
 }
 canBuyService(action){return this.status==='shop'&&this.gold>=this.shopServicePrice(action);}
 payForService(action){
  if(!this.canBuyService(action))return false;
  const price=this.shopServicePrice(action);
  this.gold-=price;
  this.shopPurchases[action]=(this.shopPurchases[action]??0)+1;
  if(this.plans.voucher?.action===action){
   const voucher=this.plans.voucher;
   voucher.usesLeft=(voucher.usesLeft??1)-1;
   if(!voucher.usesLeft)delete this.plans.voucher;
  }
  return true;
 }
 finishShop(){if(this.status!=='shop')return false;this.shopStock=[];delete this.plans.voucher;this.visit(this.selected);this.status='map';this.selected=null;return true;}
 settleBattlePlans(type,healthDamaged){
  const {hunt,blessing}=this.plans;
  if(hunt?.type===this.selected.type&&hunt.remaining>0){
   if(healthDamaged){hunt.failed=true;hunt.remaining=0;}
   else if(--hunt.remaining===0&&hunt.rewardGold){
    const gold=this.eventGold(hunt.rewardGold);
    this.gold+=gold;this.roomNotices.push(`猎令完成 · +${gold} 金币`);
   }
  }
  if(blessing&&--blessing.remaining<=0)delete this.plans.blessing;
  if(type==='elite')delete this.plans.eliteBlessing;
  delete this.plans.springShield;
  const bond=this.plans.bond;
  if(bond&&!bond.early&&(bond.type==='battle'||bond.type===type)&&--bond.remaining<=0)this.settleBond(bond.deposit+bond.bonus,'履约');
  const study=this.plans.study;
  if(study&&--study.remaining<=0){
   const id=rollTalentChoices(seededRandom(this.seedFor('study-talent')))[0];
   (this.bonusTalentRewards??=[]).push([id]);delete this.plans.study;
   this.roomNotices.push('自学成才 · 获得随机天赋');
  }
 }
 finish(won,enemyCount=1,{healthDamaged=false,aftermath=false,artisan=false}={}){
  if(this.status!=='battle')return false;
  if(!won){this.status='lost';return true;}
  const variedRoute=this.variedRouteReady;
  this.visit(this.selected);
  const finalBoss=this.selected.type==='boss'&&this.layer===this.map.rows.length;
  if(aftermath)this.aftermath={kind:finalBoss?'trophy':'chest',stage:'unopened',artisan};
  this.lastGoldReward=0;
  const {cache,cargo}=this.plans,type=this.selected.type;
  this.settleBattlePlans(type,healthDamaged);
  if(this.selected.type==='boss'&&this.cachePending){
   const id=rollLoot('elite',seededRandom(this.gearSeed('cache-reward')),this.inventory,undefined,{...this.lootOptions,count:1,rarities:['purple','gold'],allowCopies:!hasLootAtLeast(this.inventory,'purple')})[0];
   delete this.plans.cache;
   if(id){this.lootChoices=[id];this.lootRolls={[id]:rollSeededEquipment(id,this.gearSeed('cache-shape'))};this.status='reward';return true;}
  }
  if(this.selected.type==='boss'){
   this.promoteEventTalents();
   this.status=this.talentChoices.length?'reward':finalBoss&&!aftermath?'won':'victory';return true;
  }
  const cacheReward=this.cachePending?rollLoot('elite',seededRandom(this.gearSeed('cache-reward')),this.inventory,undefined,{...this.lootOptions,count:1,rarities:['purple','gold'],allowCopies:!hasLootAtLeast(this.inventory,'purple')})[0]:null;
  delete this.plans.cache;
  const skipGold=type==='monster'&&cargo;
  if(type==='monster'){
   if(cache)delete this.plans.cache;
   if(cargo)delete this.plans.cargo;
  }
  const random=seededRandom(this.gearSeed('loot'));
  const goldRandom=seededRandom(this.seedFor('gold'));
  const [min,max]=GOLD_DROPS[this.selected.type];
  this.lastGoldReward=0;
  if(!skipGold)for(let i=0;i<enemyCount;i++)this.lastGoldReward+=min+Math.floor(goldRandom()*(max-min+1));
  this.lastGoldReward=Math.round(this.lastGoldReward*goldScale(this.ascension)*talentMultiplier(this.talents,'gold'));
  if(!aftermath)this.gold+=this.lastGoldReward;
  const skillRandom=seededRandom(this.gearSeed('elite-skill'));
  // Opposite halves of the same draw keep each 30% drop chance without a duplicate relic.
  const relic=seededRandom(this.seedFor('monster-equipment'));
  const exclusive=rollMonsterEquipment(this.selected.encounter,this.inventory,this.lootSeat===1?()=>(relic()+.5)%1:relic);
  const reward=rollBattleLoot(type,random,skillRandom,this.inventory,this.lootProtection,{...this.lootOptions,guaranteedSkill:this.guaranteedEliteSkill,count:variedRoute?4:3,reserved:cacheReward?[cacheReward]:[],exclusive});
  if(variedRoute){this.variedRouteReady=false;this.variedRouteRooms=[];}
  this.lootChoices=reward.choices;this.guaranteedEliteSkill=reward.guaranteedSkill;
  this.lootRolls=Object.fromEntries(this.lootChoices.map(id=>[id,rollSeededEquipment(id,this.gearSeed(`equipment-shape:${id}`))]));
  this.lootUpgrades={};
  if(type==='monster'&&this.ordinaryBattles<=this.startingBoon?.upgradedBattles){
   for(const id of this.lootChoices){
    if(id===exclusive)continue;
    const upgrade=nextEquipmentUpgrade(id,this.lootRolls[id]);
    if(upgrade)this.lootUpgrades[id]=upgrade;
   }
  }
  if(cacheReward){
   this.extraLoot={id:cacheReward,roll:rollSeededEquipment(cacheReward,this.gearSeed('cache-shape'))};
  }
  this.talentChoices=type==='elite'?rollTalentChoices(seededRandom(this.seedFor('elite-talent'))):[];
  this.promoteEventTalents();
  this.promoteExtraLoot();
  this.status=this.lootChoices.length||this.talentChoices.length?'reward':'victory';return true;
 }
 openAftermath(){
  if(this.aftermath?.stage!=='unopened')return false;
  this.aftermath.stage='opened';
  this.gold+=this.lastGoldReward;
  return true;
 }
 finishAftermath(){
  if(this.aftermath?.stage!=='opened'||this.status!=='victory')return false;
  if(this.aftermath.kind==='trophy'){
   delete this.aftermath;
   this.status='won';
  }else this.aftermath.stage='claimed';
  return true;
 }
 skipChest(){
  if(this.aftermath?.kind!=='chest')return false;
  this.lootChoices=[];this.lootRolls={};this.lootUpgrades={};this.talentChoices=[];this.extraLoot=null;
  this.status='victory';this.aftermath.stage='claimed';this.aftermath.artisan=false;
  return true;
 }
 leaveAftermath(){
  if(!this.skipChest())return false;
  delete this.aftermath;
  return this.advance();
 }
 promoteExtraLoot(){
  if(this.lootChoices.length||!this.extraLoot)return;
  const {id,roll}=this.extraLoot;this.extraLoot=null;
  this.lootChoices=[id];this.lootRolls={[id]:roll};this.lootUpgrades={};
 }
 claimReward(id){
  const starting=this.status==='startingReward';
  if((!starting&&this.status!=='reward')||this.aftermath?.stage==='unopened'||!this.lootChoices.includes(id))return false;
  this.inventory.push(id);this.equipmentRolls[id]={...this.lootRolls[id]};
  this.lootChoices=[];this.lootRolls={};this.lootUpgrades={};
  this.promoteExtraLoot();
  this.status=starting?'map':this.lootChoices.length||this.talentChoices.length?'reward':'victory';return true;
 }
 promoteEventTalents(){
  if(this.talentChoices.length)return;
  if(this.pendingTalentChoice){
   this.pendingTalentChoice=false;
   this.talentChoices=rollTalentChoices(seededRandom(this.seedFor('guide-talent')));
  }else this.talentChoices=this.bonusTalentRewards?.shift()??[];
 }
 offerGuideTalent(){
  this.pendingTalentChoice=false;
  this.talentChoices=rollTalentChoices(seededRandom(this.seedFor('guide-talent')));
  this.status='startingReward';
 }
 claimTalent(id){
  const starting=this.status==='startingReward';
  if((!starting&&this.status!=='reward')||this.aftermath?.stage==='unopened'||this.lootChoices.length||!Object.hasOwn(RUN_TALENTS,id)||!this.talentChoices.includes(id))return false;
  this.talents={...this.talents,[id]:(this.talents[id]??0)+1};
  this.talentChoices=[];
  this.promoteEventTalents();
  this.status=this.talentChoices.length?(starting?'startingReward':'reward'):starting?'map':'victory';return true;
 }
 advance(){if(this.status!=='victory'||this.aftermath)return false;this.selected=null;this.status='map';return true;}
}
