import {AttackMove} from './enemy-move.js';
import {faultCenter,faultWidth,FAULT_OPEN_SPEED} from './stone-fissure-effects.js';

export const surgeSpeed=8.5, surgeDuration=.58;
const surgeHit=new AttackMove({label:'裂隙涌潮',element:'water',delivery:'ranged',prepare:0,swing:0,
 motionMultiplier:1.2,poseDamage:12,impactLevel:1,reach:.6,halfAngle:Math.PI,heightMin:0,heightMax:1.35,skipWarning:true});

// Find the nearest part of an already flooded, irregular channel, in channel coordinates.
export function intersection(f,half,event,wet){
 const circle=event.radius!=null,s=Math.sin(event.heading),c=Math.cos(event.heading);
 let best=Infinity,result;
 for(let u=-half+.04;u<half;u+=.04){
  const offset=faultCenter(u,half),x=f.x+f.z*u+f.w*offset,z=f.y+f.w*u-f.z*offset;
  const dx=x-event.x,dz=z-event.z,v=dx*s+dz*c;
  if(!circle&&Math.abs(v)>event.length/2)continue;
  const gap=circle?Math.hypot(dx,dz):Math.abs(dx*c-dz*s-faultCenter(v,event.length/2));
  if(gap>=best||gap>faultWidth(u)+(circle?event.radius:faultWidth(v)))continue;
  const at=event.at+(circle?0:Math.abs(v-event.impactOffset)/FAULT_OPEN_SPEED);
  if(!wet(x,z,at))continue;
  best=gap;result={origin:u,at};
 }
 return result;
}
export function surgeContact(f,half,pulse,time,pose,battle,wet){
 if(pulse.hit||time<pulse.y||time-pulse.y>2*half/surgeSpeed+surgeDuration)return;
 const dx=pose.x-f.x,dz=pose.z-f.y,u=dx*f.z+dz*f.w;
 const age=time-pulse.y-Math.abs(u-pulse.x)/surgeSpeed;
 if(age<.04||age>.32||Math.abs(u)>half||!wet(pose.x,pose.z,time))return;
 const d=dx*f.w-dz*f.z-faultCenter(u,half);
 if(Math.abs(d)>faultWidth(u))return;
 pulse.hit=true;
 battle.strikePlayer(pose,surgeHit,0,{x:pose.x-f.w*d,z:pose.z+f.z*d,heading:Math.atan2(f.z,f.w)});
}
