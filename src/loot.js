import {deriveSeed} from './run-random.js';
import {rarityScale} from './ascension.js';
import {EQUIPMENT} from './equipment-catalog.js';
export const LOOT_WEIGHTS={monster:{white:55,green:35,blue:12,purple:6,gold:0},elite:{white:30,green:30,blue:20,purple:15,gold:5}};
const rarityOrder=Object.keys(LOOT_WEIGHTS.monster);
const ELITE_SKILL_CHANCE=.5;
const canDrop=item=>item.slot!=='ultimate'&&item.droppable!==false;
const isGear=item=>canDrop(item)&&item.slot!=='skill';
export const hasUnownedSkill=owned=>EQUIPMENT.some(item=>canDrop(item)&&item.slot==='skill'&&!owned.includes(item.id));
export const gearCatalog=(owned,allowCopies=false)=>{
 const gear=EQUIPMENT.filter(isGear);
 return !allowCopies&&gear.some(item=>!owned.includes(item.id))?gear.filter(item=>!owned.includes(item.id)):gear.map(item=>{
  if(!owned.includes(item.id))return item;
  let copy=1;while(owned.includes(`${item.id}~${copy}`))copy++;
  return {...item,id:`${item.id}~${copy}`};
 });
};
export function hasLootAtLeast(owned,minimumRarity){
 const minimum=rarityOrder.indexOf(minimumRarity);
 return minimum>=0&&gearCatalog(owned).some(item=>rarityOrder.indexOf(item.rarity)>=minimum);
}
export const createLootProtection=()=>Object.fromEntries(Object.keys(LOOT_WEIGHTS.monster).map(grade=>[grade,0]));
export function lootWeights(kind,protection={},ascension=4){
 // One shared miss count drives both pools. Log scaling avoids numeric overflow.
 const logs=Object.entries(LOOT_WEIGHTS[kind]??{}).map(([grade,base])=>[grade,Math.log(base*rarityScale(ascension,grade))+(protection[grade]??0)*Math.log(1.1)]);
 const peak=Math.max(...logs.map(([,value])=>value));
 const weights=logs.map(([grade,value])=>[grade,Math.exp(value-peak)]),sum=weights.reduce((n,[,v])=>n+v,0);
 return Object.fromEntries(weights.map(([grade,value])=>[grade,value/sum]));
}
// Partition the full catalogue before filtering owned items. Different inventories
// must not reshuffle an item onto the other player's side of the same reward.
export const personalSeed=(seed,seat)=>seat?deriveSeed(seed,'equipment/'+seat):seed;
export function personalPool(items,seat,seed,count){
 if(!seat)return items;
 const assigned=new Map();
 const scores=new Map(EQUIPMENT.filter(canDrop).map(item=>[item,deriveSeed(seed,item.id)]));
 for(const slot of new Set(items.map(i=>i.slot))){
  let side=deriveSeed(seed,slot)%2?1:-1;
  for(const rarity of rarityOrder){
   const group=EQUIPMENT.filter(i=>i.slot===slot&&i.rarity===rarity&&canDrop(i));
   group.sort((a,b)=>scores.get(a)-scores.get(b));
   for(const item of group){assigned.set(item.id,side);side=-side;}
  }
 }
 const mine=[],spare=[];
 for(const item of items)(assigned.get(item.id.split('~')[0])===seat?mine:spare).push(item);
 // Preserve offer counts when a player has already collected most of a category.
 return mine.length>=count?mine:mine.concat(spare.slice(0,count-mine.length));
}
export function rollLoot(kind,random=Math.random,owned=[],protection=createLootProtection(),{seat=0,poolSeed=0,ascension,slot,count=3,rarity,minimumRarity,rarities,reserved=[],allowCopies=false }={}){
 if(!LOOT_WEIGHTS[kind])return [];
 const pool=slot==='skill'?EQUIPMENT.filter(item=>canDrop(item)&&item.slot==='skill'&&!owned.includes(item.id)):gearCatalog(owned,allowCopies);
 const excluded=new Set(reserved),choices=[],appeared=new Set(),weights=lootWeights(kind,protection,ascension);
 const eligible=pool.filter(item=>weights[item.rarity]>0&&!excluded.has(item.id)&&(!rarity||item.rarity===rarity)&&(!rarities||rarities.includes(item.rarity))&&(!slot||item.slot===slot));
 const personal=personalPool(eligible,seat,poolSeed,count);
 const choose=items=>items[Math.min(items.length-1,Math.floor(random()*items.length))];
 for(let i=0;i<count;i++){
  const available=personal.filter(item=>!excluded.has(item.id));
  const minimumIndex=i===0?rarityOrder.indexOf(minimumRarity):-1;
  const groups=Object.entries(weights).filter(([,weight])=>weight>0).map(([rarity,weight])=>({rarity,weight,items:available.filter(item=>item.rarity===rarity)})).filter(group=>group.items.length);
  const preferred=minimumIndex>=0?groups.filter(group=>rarityOrder.indexOf(group.rarity)>=minimumIndex):groups;
  const candidates=preferred.length?preferred:groups;
  const total=candidates.reduce((sum,g)=>sum+g.weight,0);if(!total)break;
  let pick=random()*total,group=candidates.at(-1);for(const candidate of candidates){pick-=candidate.weight;if(pick<0){group=candidate;break;}}
  const item=choose(group.items);appeared.add(item.rarity);
  choices.push(item.id);excluded.add(item.id);
 }
 // Once per reward screen: any offer resets that rarity.
 for(const grade of Object.keys(LOOT_WEIGHTS[kind]))protection[grade]=appeared.has(grade)?0:(protection[grade]??0)+1;
 return choices;
}

export function rollBattleLoot(kind,random,skillRandom,owned,protection,{seat,poolSeed,ascension,minimumRarity,guaranteedSkill=false,count=3,reserved,exclusive}={}){
 const skills=kind==='elite'?EQUIPMENT.filter(item=>canDrop(item)&&item.slot==='skill'&&!owned.includes(item.id)):[];
 const canOfferSkill=skills.length>0;
 const skillChance=canOfferSkill?skillRandom():1;
 const offerSkill=canOfferSkill&&(guaranteedSkill||skillChance<ELITE_SKILL_CHANCE);
 const skill=offerSkill?rollLoot(kind,skillRandom,owned,undefined,{seat,poolSeed,ascension,slot:'skill',count:1})[0]:undefined;
 const choices=rollLoot(kind,random,owned,protection,{seat,poolSeed,ascension,count:count-Number(Boolean(skill))-Number(Boolean(exclusive)),minimumRarity,reserved});
 if(exclusive)choices.unshift(exclusive);
 if(skill)choices.push(skill);
 return {choices,guaranteedSkill:kind==='elite'?canOfferSkill&&!skill:guaranteedSkill};
}
