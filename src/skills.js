import {tunable} from './tuning-registry.js';
export const SKILL_COOLDOWN=10;
export const SKILL_STATS=tunable('SKILL_STATS',{
 'relic-lantern':{cooldown:25,energyCost:40,duration:20,allyDamageBonus:.20},
 focus:{cooldown:SKILL_COOLDOWN,energyCost:35},
 shield:{cooldown:SKILL_COOLDOWN,energyCost:50,shield:50},
 longarm:{cooldown:SKILL_COOLDOWN,energyCost:30,duration:30,rangeBonus:.4},
 drain:{cooldown:SKILL_COOLDOWN,healthRatio:.3,duration:30,energyPerSecond:3,tick:.1},
});
