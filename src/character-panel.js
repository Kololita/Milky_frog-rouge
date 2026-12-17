import {RESISTANCE_LABELS} from './combat-damage.js';
import {roundEquipmentDisplay} from './equipment-rolls.js';
import {ALL_TALENTS} from './run-talents.js';

export function characterPanelRows(battle){
 const p=battle.player;
 const number=roundEquipmentDisplay;
 const percent=value=>`${number(value*100)}%`;
 const pair=(value,max)=>`${number(value)} / ${number(max)}`;
 const rows=[
  {key:'health',label:'生命',value:pair(p.health,battle.maxHealth)},
  {key:'pose',label:'绷住',value:pair(p.pose,battle.maxPose)},
  {key:'attack',label:'攻击力',value:number(p.attackPower)},
  {key:'regen',label:'绷住恢复',value:`${number(p.poseRegenRate)}/秒`},
  {key:'attackSpeed',label:'攻击速度',value:percent(battle.attackSpeedMultiplier)},
  {key:'range',label:'攻击距离',value:percent(battle.attackRangeMultiplier)},
  {key:'energyGain',label:'能量获取',value:percent(battle.energyGainMultiplier)},
  {key:'potions',label:'血瓶',value:pair(p.potions,battle.potionCapacity)},
  {key:'potionHeal',label:'血瓶恢复量',value:percent(battle.potionHealRatio)},
 ];
 if(p.shield>0)rows.splice(1,0,{key:'shield',label:'护盾',value:number(p.shield)});
 for(const [type,label] of Object.entries(RESISTANCE_LABELS)){
  const remaining=battle.playerResistanceMultiplier(type)*(type==='normal'?battle.talent('physical'):1);
  rows.push({key:type,label,value:percent(1-remaining),negative:remaining>1});
 }
 for(const [id,count] of Object.entries(battle.runTalents??{})){
  const entry=ALL_TALENTS[id];
  if(entry&&count>0)rows.push({key:`talent-${id}`,label:entry[0],value:`×${count}`,tooltip:entry[1]+(id==='oath'?' 当前攻击力变化 '+(battle.eventStats?.attack??0):'')});
 }
 return rows;
}
