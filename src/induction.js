import {AttackMove} from './enemy-move.js';
import {PLAYER_STATS} from './battle-values.js';
export const plates=Array.from({length:4},(_,i)=>({x:Math.sin(i*Math.PI/2)*8,z:Math.cos(i*Math.PI/2)*8}));
export const plateRadius=1.38, recharge=14;
function ground(battle,e,i){
 e.plateReady[i]=battle.enemyTime+recharge;
 battle.emit('groundDischarge');
 battle.stunEnemy(e,2.2);
 return true;
}
export function groundFold(battle,e){
 const cooldown=e.plateReady??=[0,0,0,0];
 for(const [i,p] of plates.entries()){
  if(cooldown[i]>battle.enemyTime)continue;
  const dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz);
  const angle=Math.max(0,Math.acos(Math.min(1,Math.max(-1,(dx*Math.sin(e.heading)+dz*Math.cos(e.heading))/(d||1))))-e.move.halfAngle);
  const near=Math.max(0,Math.min(e.move.reach,d*Math.cos(angle)));
  if(Math.hypot(d*Math.cos(angle)-near,d*Math.sin(angle))<=plateRadius){
   return ground(battle,e,i);
  }
 }
 return false;
}
export function groundRush(battle,e,x,z){
 const dx=e.x-x,dz=e.z-z;
 if(dx*dx+dz*dz<1e-10)return false;
 const cooldown=e.plateReady??=[0,0,0,0];
 for(const [i,p] of plates.entries()){
  if(cooldown[i]>battle.enemyTime)continue;
  const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz)));
  if(Math.hypot(x+t*dx-p.x,z+t*dz-p.z)>plateRadius)continue;
  e.x=x+t*dx;e.z=z+t*dz;
  return ground(battle,e,i);
 }
 return false;
}

export const pulseSpec={count:3,delay:.6,interval:1.35,speed:6.5,width:.32,reach:17.5};
const pulseAttack=new AttackMove({
 label:'落霆·电波',element:'electric',delivery:'ranged',unblockable:true,impactLevel:0,
 motionMultiplier:1.2,poseDamage:8,absoluteHeight:true,heightMin:0,heightMax:.14,
 reach:pulseSpec.reach,halfAngle:Math.PI
});
export function updateGroundPulses(battle,e,pose){
 const spec=pulseSpec,now=battle.enemyTime;
 const planted=e.state==='recover'&&e.move?.motion==='fold';
 if(planted&&e.elapsed===0&&!e.groundPulses){
  // Midpoint between the final Fold sweep's two claw tips.
  const x=e.x+1.807*Math.sin(e.heading),z=e.z+1.807*Math.cos(e.heading);
  e.groundPulses=Array.from({length:spec.count},(_,i)=>({
   x,z,at:now+spec.delay+i*spec.interval,radius:0,launched:false,spent:false
  }));
 }
 if(!e.groundPulses)return;
 if(e.health<=0||e.field){e.groundPulses=null;return;}
 let live=false;
 for(const wave of e.groundPulses){
  if(wave.done)continue;
  if(!planted&&!wave.launched){wave.done=true;continue;}
  const age=now-wave.at;
  if(age<0){live=true;continue;}
  if(!wave.launched)battle.emit('inductionPulse');
  wave.launched=true;
  const previous=wave.radius;
  wave.radius=Math.min(spec.reach,age*spec.speed);
  const dx=pose.x-wave.x,dz=pose.z-wave.z,d=Math.hypot(dx,dz);
  const gap=d-wave.radius,pad=PLAYER_STATS.radius+spec.width*.5;
  // Sweep the annulus relative to the player to catch crossings between frames.
  if(!wave.spent&&gap<=pad&&(wave.lastGap??(d-previous))>=-pad&&(pose.height??0)<=pulseAttack.heightMax){
   wave.spent=true;
   battle.strikePlayer(pose,pulseAttack,0,{x:wave.x,z:wave.z,height:0,heading:Math.atan2(dx,dz)},true);
  }
  const remote=battle.coop?.peer;
  if(remote?.hp>0&&!wave.remoteSpent){
   const dx=remote.x-wave.x,dz=remote.z-wave.z,d=Math.hypot(dx,dz),gap=d-wave.radius;
   if(gap<=pad&&(wave.remoteGap??(d-previous))>=-pad&&remote.height<=pulseAttack.heightMax){
    wave.remoteSpent=true;
    battle.coop.strike(e,pulseAttack,{x:wave.x,z:wave.z,height:0,heading:Math.atan2(dx,dz)},true);
   }
   wave.remoteGap=gap;
  }
  wave.lastGap=gap;
  wave.done=wave.radius>=spec.reach;
  if(!wave.done)live=true;
 }
 if(!live)e.groundPulses=null;
}
