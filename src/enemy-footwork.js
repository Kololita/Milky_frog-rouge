import {steerEnemy} from './enemy-steering.js';
import {moveActorMotion} from './actor-collision.js';
import {PLAYER_STATS} from './battle-values.js';

// Fill only unused time. A scripted retreat, follow-up hit or planted weapon owns its pose.
export function settleFootwork(e,battle,pose,dt){
 const stats=e.stats,move=e.move,recover=e.state==='recover';
 const dx=pose.x-e.x,dz=pose.z-e.z,d=Math.hypot(dx,dz);
 if(d<1e-5||d>stats.noticeRange||dt<=0||battle.rootedEnemy?.(e))return;
 let speed=stats.speed*.48;
 if(recover){
  if(e.extracting||e.counterPending!=null||move?.recoveryMovement||move?.groundTarget)return;
  const clip=move?.recoveryAnimation;
  const settle=clip?clip.hold+clip.duration:move?.leap ? .68 : move?.retreatHop?.settle??stats.settle??.33;
  const duration=e.recovery??stats.recovery;
  if(move?.recoveryStrike&&!e.recoveryStrikeResolved)return;
  if(e.elapsed<=settle||duration-settle<.15)return;
  const age=e.elapsed-settle;
  dt=Math.min(dt,age);
  speed*=.38+.62*Math.min(1,age/.21);
  if(e.encounter.kind!=='training')steerEnemy(e,pose,dt,e.turnRate*.62);
 }
 const preferred=stats.ai?.preferredDistance??stats.stopDistance;
 const maxForward=battle.canEnemyChase?.(e,d)===false?0:speed*.74;
 const radial=Math.max(-speed*.46,Math.min(maxForward,(d-preferred)*.76));
 const side=(e.stepSide??(e.id%2?1:-1))*speed*.75;
 const next={x:e.x+(dx*radial-dz*side)*dt/d,z:e.z+(dz*radial+dx*side)*dt/d};
 const obstacles=[{x:pose.x,z:pose.z,health:1,radius:PLAYER_STATS.radius}];
 for(const other of battle.enemies)if(other!==e)obstacles.push(other);
 const resolved=moveActorMotion(e,next,obstacles,e.radius);
 e.x=resolved.x;e.z=resolved.z;
}
