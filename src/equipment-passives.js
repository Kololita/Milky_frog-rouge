import {DAMAGE_ELEMENTS,ELEMENTAL_DAMAGE,ELEMENTAL_SPECIALISTS} from './combat-damage.js';
import {MONSTER_GEAR_EFFECTS as GEAR} from './monster-equipment.js';

const elementalSpecialists=Object.fromEntries(Object.entries(ELEMENTAL_SPECIALISTS).map(([element,id])=>[id,{
 name:DAMAGE_ELEMENTS[element]+'系专职',max:1,
 effect:()=>`将普通属性攻击的${Math.round(100*ELEMENTAL_DAMAGE.specialistConversion)}%伤害转为${DAMAGE_ELEMENTS[element]}属性伤害`,
}]));
export const isElementalSpecialist=id=>Object.hasOwn(elementalSpecialists,id);

export const EMPTY_FORGE_PHYSICAL_PER_CELL=1;
export const emptyForgeBonus=cells=>({health:3*cells,normal:cells*EMPTY_FORGE_PHYSICAL_PER_CELL,attack:7*cells/10});
export const GOLDEN_GUARD={healthThreshold:.8,physicalPerLevel:4};
export const EQUIPMENT_PASSIVES={
 ...elementalSpecialists,
 raiderReprisal:{name:'连续拳',max:1,unique:true,effect:()=>`每次拳头命中使伤害乘以 ${GEAR.raiderComboStep}，最高 ${GEAR.raiderComboCap} 倍；受到敌方攻击伤害时重置`},
 shellThorns:{name:'荆棘',max:1,unique:true,effect:()=>`将敌方攻击实际扣除生命的 ${GEAR.thorns*100}% 反弹给攻击者`},
 spitterSplash:{name:'散矢',max:1,unique:true,effect:()=>`远程命中后，对目标 ${GEAR.spitterSplashRange} 米内所有其他敌人造成 ${GEAR.spitterSplash*100}% 的同属性溅射伤害`},
 mirrorReturn:{name:'镜返',max:1,unique:true,effect:()=>`完美格挡时获得 ${GEAR.mirrorShield} 点护盾`},
 cinderFeed:{name:'添炉',max:1,unique:true,effect:()=>`对敌方造成火系伤害时，获得火系伤害量 ${GEAR.cinderEnergy*100}% 的能量`},
 stoneForce:{name:'重槌节奏',max:1,unique:true,effect:()=> '近战攻击速度减半，攻击间隔翻倍，近战伤害翻倍'},
 scytheExecution:{name:'雷镰收割',max:1,unique:true,effect:()=>`攻击生命低于 ${GEAR.scytheThreshold*100}% 的敌人时，附带本次攻击 ${GEAR.scytheDamage*100}% 的电系伤害`},
 elementalFury:{name:'元素之怒',max:5,icon:'elemental-fury',effect:l=>`水、火、电属性伤害+${Math.round(l*ELEMENTAL_DAMAGE.furyPerLevel*100)}%`},
 emptyForge:{name:'无中生有',max:1,effect:()=>`每个未占据的开放格提供最大生命+3、物理抗性+${EMPTY_FORGE_PHYSICAL_PER_CELL}%、攻击力+0.7`},
 artisan:{name:'工匠',max:1,effect:()=> '战斗胜利时，若期间未因敌方攻击损失生命，可精简一件装备'}, 
 concentration:{name:'集中',max:3,effect:l=>`蓄力时间缩短${Math.round((1-concentrationTimeScale(l))*100)}%`},
 marksman:{name:'射手潜能',max:5,effect:l=>`远程攻击伤害+${l*15}%`},
 sumo:{name:'相扑手',max:3,effect:l=>`背摔伤害+${l*22.5}%`},
 openingStrike:{name:'当头一棒',max:5,effect:l=>`普通攻击第一段伤害+${l*30}%`},
 vigor:{name:'精神抖擞',max:4,effect:l=>`连续10秒未损失生命，伤害+${l*7.5}%`},
 impactImmunity:{name:'耐冲',max:2,effect:l=>`免疫${l===1?'一级':'一、二级'}冲击造成的硬直`},
 goldDuration:{name:'余辉',max:3,effect:l=>`完美格挡获得的金光持续时间+${l}秒`},
 comeback:{name:'绝地反击',max:3,effect:l=>`生命低于20%时伤害+${l*15}%`},
 flasks:{name:'血瓶增加',max:5,effect:l=>`血瓶携带上限+${l}。每件装备首次提高上限时补充1瓶。`},
 energy:{name:'能量精通',max:3,effect:l=>`能量获取+${l*10}%`},
 poise:{name:'破绷抗性',max:3,effect:l=>`受到破绷伤害减少${l*8}%`},
 golden:{name:'金钟护体',max:3,effect:l=>`生命高于${GOLDEN_GUARD.healthThreshold*100}%时物理抗性+${l*GOLDEN_GUARD.physicalPerLevel}%`},
 reach:{name:'延锋',max:3,effect:l=>`攻击距离+${l*3}%`},
 medicine:{name:'药理',max:3,effect:l=>`血瓶回复量+${l*10}%`},
};
export function passiveLevels(items){const levels={};for(const item of items)for(const [id,level]of Object.entries(item.passives??{}))if(EQUIPMENT_PASSIVES[id])levels[id]=Math.min(EQUIPMENT_PASSIVES[id].max,(levels[id]??0)+level);return levels;}

export const RANDOM_PASSIVE_COUNTS=Object.freeze({green:1,blue:2,purple:3,gold:4});
export function canRollEquipmentPassives(item,rarity=item?.rarity){
 return Boolean(item&&RANDOM_PASSIVE_COUNTS[rarity]&&RANDOM_PASSIVE_POOLS[item.slot]?.length&&
  !item.monster&&!item.passives?.emptyForge&&!item.passives?.artisan);
}
export const RANDOM_PASSIVE_POOLS={
 gloves:['openingStrike','comeback','reach','marksman','sumo','concentration','vigor','elementalFury','fireSpecialist','waterSpecialist','electricSpecialist'],
 armor:['impactImmunity','poise','golden','medicine','flasks','comeback'],
 charm:['energy','goldDuration','flasks','medicine','concentration','vigor','elementalFury','fireSpecialist','waterSpecialist','electricSpecialist'],
};

export function rollEquipmentPassives(item,random,rarity=item?.rarity){
 if(!canRollEquipmentPassives(item,rarity))return undefined;
 const options=RANDOM_PASSIVE_POOLS[item.slot];
 const pool=options.filter(id=>!isElementalSpecialist(id));
 const choose=items=>items[Math.floor(random()*items.length)];
 const passives={};
 if(rarity==='purple'||rarity==='gold'){
  const levels=rarity==='gold'?[2,1,1]:random()<.5?[2,1]:[1,1,1];
  for(const level of levels){
   const id=choose(pool.filter(id=>EQUIPMENT_PASSIVES[id].max>=level));
   passives[id]=level;
   pool.splice(pool.indexOf(id),1);
  }
  return passives;
 }
 for(let i=0;i<RANDOM_PASSIVE_COUNTS[rarity];i++){
  const id=choose(rarity==='blue'&&i===0?options:pool);
  passives[id]=(passives[id]??0)+1;
  if(isElementalSpecialist(id))break;
  if(passives[id]===EQUIPMENT_PASSIVES[id].max)pool.splice(pool.indexOf(id),1);
 }
 return passives;
}

export const concentrationTimeScale=level=>{
 const x=Math.max(0,Math.min(3,level??0)),rates=[1,.9,.75,.6],i=Math.floor(x);
 return rates[i]+(x-i)*((rates[i+1]??rates[i])-rates[i]);
};
