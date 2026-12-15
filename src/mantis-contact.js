import {sweeps} from './mantis-sweeps.js';
import {PLAYER_STATS} from './battle-values.js';

// Animation phases .55 through .65 correspond to 40–80% of the swing.
// Replay every crossed sample, including at low render rates.
export function bladeContact(battle,e,pose,dt,fromX,fromZ){
 const frames=sweeps[e.move.motion],c=Math.cos(e.heading),s=Math.sin(e.heading);
 const bottom=(pose.height??0)+.15,top=(pose.height??0)+(pose.bodyHeight??PLAYER_STATS.bodyHeight);
 while(e.bladeFrame<frames.length){
  const at=e.telegraph+e.swingDuration*(.4+e.bladeFrame/30);
  if(at>e.elapsed+1e-8)break;
  const f=Math.min(1,Math.max(0,(e.elapsed-at)/Math.max(dt,1e-6)));
  const ox=e.x+(fromX-e.x)*f,oz=e.z+(fromZ-e.z)*f;
  const frame=frames[e.bladeFrame++];
  for(let j=0;j<frame.length;j+=4){
   const x=ox+(frame[j]*c+frame[j+2]*s)*.001,z=oz+(frame[j+2]*c-frame[j]*s)*.001;
   const y=(e.height??0)+frame[j+1]*.001,r=frame[j+3]*.001;
   if(battle.debugHitboxes)battle.emit('debugHitbox',{owner:'enemy',shape:'capsule',x,z,toX:x,toZ:z,radius:r,yMin:y-r,yMax:y+r});
   const h=Math.max(0,Math.hypot(x-pose.x,z-pose.z)-PLAYER_STATS.radius);
   if(h*h+Math.max(bottom-y,y-top,0)**2<=r*r)return at;
  }
 }
 return null;
}
