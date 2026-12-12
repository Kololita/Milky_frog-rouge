import {FORMATIONS} from './encounter-formations.js';

export const MONSTER_GEAR_CHANCE=.30;
export const MONSTER_GEAR_EFFECTS=Object.freeze({
 raiderComboStep:1.01,raiderComboCap:1.3,thorns:.80,spitterSplashRange:3,spitterSplash:.40,mirrorShield:10,
 cinderEnergy:.03,stoneSpeed:.5,stoneInterval:2,stoneDamage:2,scytheThreshold:.4,scytheDamage:.17,
});
const entries=[
 ['raider','gloves','blue','拳兵手套','fist-wrap',{attack:3,attackSpeed:.06},'raiderReprisal'],
 ['shellbug','armor','blue','刺壳甲','armor-thorn',{health:16,physicalResistance:.05},'shellThorns'],
 ['lantern','skill','blue','灯灵战焰','charm-lantern',{}],
 ['spitter','gloves','blue','弩蜥拳套','fist-hunter',{attack:3.5},'spitterSplash'],
 ['mirrorGuard','armor','blue','镜侍盾甲','armor-knight',{health:14,pose:10},'mirrorReturn'],
 ['cinderWarden','charm','purple','司炉炉心','charm-cinderlens',{health:22,pose:12},'cinderFeed','fireSpecialist'],
 ['stonekeeper','gloves','purple','石槌拳套','fist-stone',{attack:5},'stoneForce','waterSpecialist'],
 ['scythemoth','charm','purple','镰螳雷坠','charm-sparkcoil',{pose:12,attack:2.5},'scytheExecution','electricSpecialist'],
];
export const MONSTER_EQUIPMENT=entries.map(([monster,slot,rarity,name,icon,stats,passive,specialist])=>({
 id:`relic-${monster}`,monster,slot,rarity,name,icon,...stats,droppable:false,skipStatBudget:true,
 ...(passive?{passives:{[passive]:1,...(specialist?{[specialist]:1}:{})}}:{}),
}));
const byMonster=new Map(MONSTER_EQUIPMENT.map(item=>[item.monster,item.id]));
export function rollMonsterEquipment(encounter,owned,random){
 if(random()>=MONSTER_GEAR_CHANCE)return undefined;
 const candidates=(FORMATIONS[encounter]??[encounter]).map(id=>byMonster.get(id)).filter(id=>id&&!owned.includes(id));
 return candidates.length?candidates[Math.floor(random()*candidates.length)]:undefined;
}
