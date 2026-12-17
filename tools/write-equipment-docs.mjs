import {EQUIPMENT_PASSIVES} from '../src/equipment-passives.js';
import fs from 'node:fs/promises';
import {EQUIPMENT,RARITIES} from '../src/equipment-catalog.js';
import {equipmentDescription} from '../src/equipment-rolls.js';
for(const [slot,label] of Object.entries({armor:'装甲',gloves:'武器',charm:'护符'})){
 const page=['# '+label,'','数值为未升级时的基础属性。普通被动在获得时抽取，详见[装备与被动规则](./装备与被动规则.md)。',''];
 for(const rarity of Object.keys(RARITIES)){
  for(const item of EQUIPMENT.filter(i=>i.slot===slot&&i.rarity===rarity&&!i.monster)){
   const fixed=item.passives?.emptyForge||item.passives?.artisan;
   const effect=item.passives?.emptyForge?'固定占地为 2×2 方格。\n\n无中生有：'+EQUIPMENT_PASSIVES.emptyForge.effect(1):equipmentDescription({...item,passives:fixed?item.passives:{}});
   page.push('### '+item.name,'','品质：'+RARITIES[rarity].label+'。','','效果：'+effect+'。','','标识：`'+item.id+'`。','');
  }
 }
 await fs.writeFile('docs/equipment/'+label+'.md',page.join('\n'));
}
