export const RUN_TALENTS={
 energyEdge:['蓄能锋芒','每 100 点能量使伤害提高 10%，满能量额外提高 5%。',1],
 damage:['锋芒','伤害 +5%。',1.05],
 gold:['远征津贴','战斗掉落和事件获得的金币 +12%。',1.12],
 physical:['厚皮','受到的物理伤害 −8%。',.92],
 pose:['戒备','最大绷住 +12%。',1.12],
 recovery:['深呼吸','绷住恢复速度 +15%。',1.15],
 potion:['草药常备','血瓶治疗量 +10%。',1.1],
 health:['满怀生机','最大生命 +10%。',1.1],
 guard:['稳握','格挡成功时破绷 −20%。',.8],
 melee:['拳路','近战伤害 +7%。',1.07],
 ranged:['远投','远程伤害 +8%。',1.08],
 elemental:['元素余辉','元素伤害 +9%。',1.09],
 dodge:['以退为进','成功闪避一次攻击后，4 秒内伤害 +10%。',1.1],
 lowHealth:['背水','生命低于 30% 时，伤害 +10%。',1.1],
 distance:['准星','距目标至少 4 米时，远程伤害 +10%。',1.1],
 shield:['万全','持有护盾时，受到的元素伤害 −20%。',.8],
 kill:['越战越勇','击败本场首个敌人后，本场伤害 +15%。',1.15],
 parryStrike:['借力','完美格挡后的首次近战命中伤害 +18%。',1.18],
 dodgePose:['踏浪','成功闪避后回复 5 点绷住。',5],
 threeBeat:['三拍','连续三次近战命中同一敌人后，下次对其远程伤害 +25%。',1.25],
 freshTarget:['磨锋','对生命高于 60% 的敌人伤害 +12%。',1.12],
 punishRise:['乘隙','对起身中的敌人伤害 +20%。',1.2],
 firstDamage:['柔化','每场首次受到的生命伤害 −90%。',.1],
 emptyFlasks:['破釜','血瓶用尽时，伤害 +15%。',1.15],
 fullFlasks:['封瓶','满血瓶时，受到的伤害 −15%。',.85],
 skillCost:['回锋','技能能耗 −15%。',.85],
 overheal:['余温','血瓶溢出的治疗量有 40% 转为护盾。',.6],
 laughEnergy:['续息','主动大笑满 2 秒后，下次产能命中额外回能 10 点。',10],
 emptyBoard:['留白契约','装配台有至少 10 个开放空格时，大招能耗 −20%。',.8],
 simpleBoard:['朴素配装','白绿装备占据至少一半开放格时，绷住恢复 +25%。',1.25],
 goldShield:['守财','每场开战时获得当前金币 10% 的护盾，最多 25 点。',.9],
 firstPurchase:['夜行采购','每间商店的首件装备价格 −30%。',.7],
 variedRoute:['择路','连续完成三种不同房间后，下一场战斗的装备奖励多一个选项。',1],
};

export function talentMultiplier(talents,id){
 return RUN_TALENTS[id][2]**(talents?.[id]??0);
}

export function rollTalentChoices(random){
 const pool=Object.keys(RUN_TALENTS);
 const first=pool.splice(Math.floor(random()*pool.length),1)[0];
 return [first,pool[Math.floor(random()*pool.length)]];
}
