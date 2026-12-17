import {COMBAT_DAMAGE_TYPES} from './combat-damage.js';

export const MOLTEN_POOL=Object.freeze({x:-7,z:3,radius:2.35,collisionRadius:2.58});
export const BOILER_VALVES=Object.freeze([{x:-6,z:-2},{x:2,z:-6},{x:6,z:2},{x:-2,z:6}]);
const valveCenter=BOILER_VALVES.reduce((center,valve)=>({
 x:center.x+valve.x/BOILER_VALVES.length,z:center.z+valve.z/BOILER_VALVES.length,
}),{x:0,z:0});
const furnaceHeading=Math.atan2(MOLTEN_POOL.x-valveCenter.x,MOLTEN_POOL.z-valveCenter.z);
export const FOUNDRY_ENEMY_SPAWN={...valveCenter,heading:Math.atan2(valveCenter.x-MOLTEN_POOL.x,valveCenter.z-MOLTEN_POOL.z)};
export const FOUNDRY_PLAYER_SPAWN={x:2*valveCenter.x-MOLTEN_POOL.x,z:2*valveCenter.z-MOLTEN_POOL.z,heading:furnaceHeading};
export const FOUNDRY_CONTROL_ANGLES=Object.freeze([Math.PI*.3,Math.PI*1.3]);
export function createFoundryColliders(mode){
 if(mode!=='cinderWarden')return [];
 const circle=(x,z,radius)=>({x,z,radius,health:1});
 const colliders=BOILER_VALVES.flatMap(({x,z})=>[
  circle(x,z,.35),circle(x,z+.30,.14),
 ]);
 const {x,z,collisionRadius}=MOLTEN_POOL;
 colliders.push(circle(x,z,collisionRadius));
 // The short service railing extends past the reservoir only on this arc.
 for(let i=0;i<=5;i++){
  const angle=Math.PI*(.8+.3*i/5);
  colliders.push(circle(x+2.75*Math.cos(angle),z-2.75*Math.sin(angle),.07));
 }
 for(const angle of FOUNDRY_CONTROL_ANGLES){
  for(const side of [-1,1]){
   colliders.push(circle(Math.sin(angle)*10.65+side*.24*Math.cos(angle),
    Math.cos(angle)*10.65-side*.24*Math.sin(angle),.34));
  }
 }
 return colliders;
}
export const COOLING={radius:4,duration:5,cooldown:30,health:20,tick:.2,damage:.6};
export function createCoolingState(mode){
 if(mode!=='cinderWarden')return [];
 return BOILER_VALVES.map(({x,z})=>({x,z,radius:.4,bodyHeight:1.3,maxHealth:COOLING.health,
  health:COOLING.health,until:0,brokenAt:-Infinity,readyAt:0,nextTick:0}));
}
function touches(zone,point,radius){
 const dx=point.x-zone.x,dz=point.z-zone.z;
 return dx*dx+dz*dz<=radius*radius;
}
function activeZone(zones,point,time){
 for(const zone of zones)if(time<zone.until-1e-9&&touches(zone,point,COOLING.radius))return zone;
}
export const watered=(zones,point,time)=>Boolean(activeZone(zones,point,time));

export function damageCoolingValve(battle,valve,damage){
 if(!valve.health||!(damage>0))return false;
 if(battle.coop&&!battle.coop.host){
  battle.coop.notify('valve',battle.enemy,{index:battle.coolingValves.indexOf(valve),damage});
  battle.emit('valveHit');return true;
 }
 const now=battle.enemyTime;
 valve.health=Math.max(0,valve.health-damage);
 valve.flashUntil=now+.15;
 battle.emit('valveHit');
 if(valve.health===0){
  valve.brokenAt=now;valve.until=now+COOLING.duration;valve.readyAt=Infinity;
  battle.emit('coolingActivated',{x:valve.x,z:valve.z});
 }
 return true;
}

// Combat uses the valve clocks, never the number or lifetime of rendered drops.
export function updateCooling(battle,pose){
 const {coolingValves:zones,enemyTime:now,player}=battle;
 if(!zones.length)return;
 if(player.effects.has('burn')&&watered(zones,pose,now)){
  player.effects.remove('burn');battle.emit('statusRemoved',{status:'burn'});
 }
 if(battle.coop&&!battle.coop.host)return;
 for(const enemy of battle.enemies){
  enemy.waterZones=zones;
  const aura=enemy.activeAura;
  if(aura){
   for(const zone of zones){
    if(now>=zone.until||!touches(zone,enemy,COOLING.radius+aura.outerRadius))continue;
    enemy.nextAuraAt=now+aura.cooldown;enemy.activeAura=null;break;
   }
  }
  const water=activeZone(zones,enemy,now);
  if(!water||!enemy.alive)continue;
  enemy.effects.remove('burn');
  enemy.effects.apply({type:'cooling',amount:1,duration:.3},now);
  if(now<(enemy.nextCoolingTick??0)-1e-9)continue;
  enemy.nextCoolingTick=now+COOLING.tick;
  const origin={x:water.x,z:water.z,heading:0,ignoreImpactResistance:true};
  battle.damageEnemy(enemy,COOLING.damage,{...COMBAT_DAMAGE_TYPES.cooling,
   label:'冷却水',impactLevel:1,origin,source:'environment',credited:false});
  if(enemy.state==='hurt')enemy.stun=Math.max(enemy.stun,.3);
 }
}
