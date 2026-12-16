// The pre-ascension balance and saves are anchored at rank four.
// The player's preference is separate and starts at zero.
export const ASCENSIONS=[
 ['初出茅庐','休息和喝药都能回满生命。近战普通格挡及以上可获得金光。'],
 ['药力衰减','血瓶基础治疗降至最大生命的 50%。休息仍能回满生命。'],
 ['精益求精','格挡近战攻击时，只有完美格挡能获得金光。'],
 ['补给匮乏','初始血瓶和基础上限从 8 瓶减至 4 瓶。'],
 ['时运不济','商店涨价，金币和高品质战利品减少，事件代价更高，遭遇伏击的机会增加。'],
 ['此消彼长','绷住值越低，受到的伤害越高，最多增加 50%。敌人每秒恢复 1% 生命，受伤后 2 秒内降至三分之一。'],
];
export const rankOf=(rank,fallback=4)=>Number.isInteger(rank)&&rank>=0&&rank<ASCENSIONS.length?rank:fallback;
export const attackScale=rank=>(10+rank)/14;
export const healthScale=rank=>(5+rank)/9;
export const flaskScale=rank=>rank<3?2:1;
export const priceScale=rank=>rank<4?1/1.2:1;
export const goldScale=rank=>rank<4?1.25:1;
export const rarityScale=(rank,grade)=>rank<4?1/({blue:.85,purple:.75,gold:.65}[grade]??1):1;
export const exposure=(rank,pose,maxPose)=>rank===5?1+.5*(1-Math.min(1,Math.max(0,pose/Math.max(1,maxPose)))):1;

export function regenerateEnemy(e,now,dt){
 if(!e.alive||e.health>=e.maxHealth||e.invulnerable||e.field||e.state==='transition'||
    e.encounter.kind==='training'||e.state==='down'||e.state==='thrown'||dt<=0)return;
 const slowed=Math.min(dt,Math.max(0,(e.lastDamageAt??-Infinity)+2-(now-dt)));
 e.health=Math.min(e.maxHealth,e.health+e.maxHealth*((dt-slowed)/100+slowed/300));
}
