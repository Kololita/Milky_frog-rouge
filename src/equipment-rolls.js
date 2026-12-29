import {RESISTANCE_LABELS} from './combat-damage.js';
import {EQUIPMENT_PASSIVES,canRollEquipmentPassives,RANDOM_PASSIVE_COUNTS,RANDOM_PASSIVE_POOLS,isElementalSpecialist,rollEquipmentPassives} from './equipment-passives.js';
import {equipmentDefinition} from './equipment-catalog.js';
import {shapeForRoll,shapePoolFor} from './equipment-shapes.js';
import {SKILL_STATS,SKILL_COOLDOWN} from './skills.js';
import {deriveSeed,seededRandom} from './run-random.js';
const HINGE_CHANCE=.30;
const equipmentGrades=['white','green','blue','purple','gold'];
export function validEquipmentRoll(item,roll){
 return Boolean(item&&roll&&(shapeForRoll(item,roll.shapeId)||!roll.shapeId&&roll.reforge))&&
  (roll.passives===undefined||Boolean(validRolledPassives(item,roll.passives)))&&
  (roll.reforge===undefined||equipmentGrades.indexOf(roll.reforge?.rarity)>=equipmentGrades.indexOf(item.rarity)&&
   Boolean(validRolledPassives(item,roll.reforge?.passives,roll.reforge?.rarity)));
}
function validRolledPassives(item,passives,rarity=item.rarity){
 if(!canRollEquipmentPassives(item,rarity)||!passives||typeof passives!=='object'||Array.isArray(passives))return;
 const pool=RANDOM_PASSIVE_POOLS[item.slot];
 let total=0;
 for(const [id,level] of Object.entries(passives)){
  if(!pool.includes(id)||!Number.isInteger(level)||level<1||level>EQUIPMENT_PASSIVES[id].max)return;
  if(isElementalSpecialist(id))return rarity==='blue'&&level===1&&Object.keys(passives).length===1?passives:undefined;
  total+=level;
 }
 if(total===RANDOM_PASSIVE_COUNTS[rarity])return passives;
}
export function previewEquipmentReforge(id,roll,upgrade,random){
 const base=equipmentDefinition(id),item=resolveEquipment(id,roll,upgrade);
 if(!canRollEquipmentPassives(base,item?.rarity))return null;
 const passives=rollEquipmentPassives(base,random,item.rarity);
 const result={...roll,reforge:{rarity:item.rarity,passives}};
 const nextUpgrade=upgrade?{...upgrade,passives:{}}:undefined;
 return {roll:result,upgrade:nextUpgrade,item:resolveEquipment(id,result,nextUpgrade)};
}
export function rollEquipment(id,random=Math.random,passiveRandom=random){
 const item=equipmentDefinition(id),pool=item&&shapePoolFor(item);if(!pool?.length)return null;
 const n=Math.max(0,Math.min(pool.length-1,Math.floor(random()*pool.length)));
 const passives=rollEquipmentPassives(item,passiveRandom);
 const {id:base,hinges}=pool[n];
 const shapeId=hinges.length&&random()<HINGE_CHANCE?base+':'+hinges[Math.min(hinges.length-1,Math.floor(random()*hinges.length))]:base;
 return {shapeId,...(passives?{passives}:{})};
}
export function rollSeededEquipment(id,seed){
 return rollEquipment(id,seededRandom(seed),seededRandom(deriveSeed(seed,'passives')));
}
export function resolveEquipment(id,roll,upgrade=null){
 const item=equipmentDefinition(id);if(!item)return null;
 const resolved={...item,passives:validRolledPassives(item,roll?.passives)??item.passives};
 const shape=shapeForRoll(item,roll?.shapeId);
 if(shape)Object.assign(resolved,{shape:shape.shape,shapeId:shape.id});
 const grades=equipmentGrades,max=4-grades.indexOf(item.rarity),level=Math.max(0,Math.min(max,Math.floor(upgrade?.level??0)));
 if(level&&item.slot!=='ultimate'){
  resolved.rarity=grades[grades.indexOf(item.rarity)+level];resolved.upgradeLevel=level;resolved.name=`${item.name}+${level}`;resolved.skillUpgradeLevel=level;
  for(const key of ['health','pose','attack','regen',...PERCENT_STATS])if(resolved[key]>0)resolved[key]=upgradeStat(resolved[key],level,PERCENT_STATS.has(key)?100:1);
  if(item.resistances)resolved.resistances=Object.fromEntries(Object.entries(item.resistances).map(([k,v])=>[k,upgradeStat(v,level)]));

 }
 const reforge=roll?.reforge;
 if(reforge&&grades.indexOf(reforge.rarity)<=grades.indexOf(resolved.rarity)){
  resolved.passives=validRolledPassives(item,reforge.passives,reforge.rarity)??resolved.passives;
 }
 if(level){
  resolved.passives={...resolved.passives};
  for(const [key,amount] of Object.entries(upgrade?.passives??{}))
   if(resolved.passives[key]&&EQUIPMENT_PASSIVES[key])
    resolved.passives[key]=Math.min(EQUIPMENT_PASSIVES[key].max,resolved.passives[key]+Math.max(0,Math.floor(amount)));
 }
 // Upgraded values are rounded in their displayed units and shared with combat.
 resolved.description=equipmentDescription(resolved);return resolved;
}
export function roundEquipmentDisplay(value){
 const halfSteps=Math.abs(value)*2;
 const rounded=Math.round(halfSteps+halfSteps*Number.EPSILON)/2;
 return value<0&&rounded!==0?-rounded:rounded;
}
export function formatEquipmentBonus(value){
 const rounded=roundEquipmentDisplay(value);
 return rounded>0?`+${rounded}`:String(rounded);
}
const PERCENT_STATS=new Set(['physicalResistance','attackSpeed','energyGain','range','potionHeal']);
export function upgradeStat(value,level,unit=1){for(let i=0;i<level;i++)value=Math.ceil(value*unit*1.35-1e-9)/unit;return value;}
export function installedEquipment(loadout,id){
 const item=resolveEquipment(id,loadout.rolls?.[id],loadout.upgrades?.[id]),scale=loadout.scales?.[id]??1;
 if(!item||scale===1)return item;
 const scaleValues=obj=>Object.fromEntries(Object.entries(obj??{}).map(([key,n])=>[key,n*scale]));
 for(const key of ['health','pose','attack','regen',...PERCENT_STATS])if(item[key]!=null)item[key]*=scale;
 item.resistances=scaleValues(item.resistances);
 item.passives=scaleValues(item.passives);
 item.scale=scale;
 return item;
}
export function equipmentSkillStats(item){
 const source=SKILL_STATS[item?.id];if(!source)return null;
 const result={...source},level=item.skillUpgradeLevel??0;

 if(result.rangeBonus!==undefined)result.rangeBonus=upgradeStat(result.rangeBonus,level,100);
 if(result.shield!==undefined)result.shield=upgradeStat(result.shield,level);
 if(result.energyPerSecond!==undefined)result.energyPerSecond=upgradeStat(result.energyPerSecond,level);
 if(result.allyDamageBonus!==undefined)result.allyDamageBonus=upgradeStat(result.allyDamageBonus,level,100);
 if(item.scale!=null)for(const key of ['rangeBonus','shield','energyPerSecond','allyDamageBonus']){
  if(result[key]!=null)result[key]*=item.scale;
 }
 return result;
}
export function equipmentDescription(item){
 const skill=equipmentSkillStats(item);
 const cooldown=skill?`\n冷却 ${roundEquipmentDisplay(skill.cooldown??SKILL_COOLDOWN)} 秒`:'';
 if(item.id==='focus')return `消耗${roundEquipmentDisplay(skill.energyCost)}能量，获得一次金光${cooldown}`;
 if(item.id==='longarm')return `消耗${roundEquipmentDisplay(skill.energyCost)}能量，${roundEquipmentDisplay(skill.duration)}秒攻击距离+${roundEquipmentDisplay(skill.rangeBonus*100)}%${cooldown}`;
 if(item.id==='shield')return `消耗${roundEquipmentDisplay(skill.energyCost)}能量，获得${roundEquipmentDisplay(skill.shield)}护盾${cooldown}`;
 if(item.id==='drain')return `失去最大生命${roundEquipmentDisplay(skill.healthRatio*100)}%，${roundEquipmentDisplay(skill.duration)}秒每秒获得${roundEquipmentDisplay(skill.energyPerSecond)}能量${cooldown}`;
 if(skill?.allyDamageBonus!==undefined)return `消耗${skill.energyCost}能量，全体友方伤害提高${roundEquipmentDisplay(skill.allyDamageBonus*100)}%，持续${skill.duration}秒${cooldown}`;
 const parts=[],labels={health:'最大生命',pose:'绷住上限',attack:'攻击力',regen:'绷住恢复',attackSpeed:'攻击速度',energyGain:'能量获取',range:'攻击距离',potionHeal:'血瓶恢复量'};
 for(const [key,label]of Object.entries(labels))if(item[key])parts.push(`${label} ${formatEquipmentBonus(item[key]*(PERCENT_STATS.has(key)?100:1))}${key==='regen'?'/秒':PERCENT_STATS.has(key)?'%':''}`);
 if(item.physicalResistance)parts.push(`${RESISTANCE_LABELS.normal}${formatEquipmentBonus(item.physicalResistance*100)}%`);
 for(const [type,label] of Object.entries({...RESISTANCE_LABELS,elemental:"元素抗性"}))if(item.resistances?.[type])parts.push(`${label}${formatEquipmentBonus(item.resistances[type])}%`);
 const passives=Object.entries(item.passives??{}).map(([id,level])=>{const passive=EQUIPMENT_PASSIVES[id];return passive.unique?`${passive.name}（${passive.effect(level)}）`:`${passive.name}+${level}${["emptyForge","artisan"].includes(id)?`（${passive.effect(level)}）`:""}`;});if(passives.length)parts.push('附加被动：'+passives.join('、'));return parts.join('，')||item.description;
}

export function nextEquipmentUpgrade(id,roll,upgrade={}){
 const item=resolveEquipment(id,roll,upgrade);if(!item||item.rarity==='gold'||item.slot==='ultimate')return null;
 const passive=Object.keys(item.passives??{}).find(k=>item.passives[k]<EQUIPMENT_PASSIVES[k].max);
 return {level:(upgrade.level??0)+1,passives:{...upgrade.passives,...(passive?{[passive]:(upgrade.passives?.[passive]??0)+1}:{})}};
}
