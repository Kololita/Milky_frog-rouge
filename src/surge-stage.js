import {clamp,dist,ease,mix,offset,PI} from './surge-shape.js';

// Fixed basalt shelves between the court rim and the falls. The same points
// anchor the scenery, take-offs and landings on both machines.
export const shelves={
 water:{x:0,z:12.88,y:2.53},fire:{x:-7.75,z:10.26,y:1.48},electric:{x:7.75,z:10.26,y:1.48}
};
export const pairs=[{x:-3.15,z:5.33},{x:3.15,z:4.17}];
export const duration={arrival:1.94,relay:2.68,union:2.56};
export const seats=['water','fire','electric','prism'];

function flight(from,to,t,start,span,peak,fromSize,toSize){
 const age=t-start,u=clamp(age/span),lift=4*u*(1-u);
 const push=ease((age+.21)/.18)*(1-ease(age/.12));
 const land=ease((age-span+.047)/.084)*(1-ease((age-span-.044)/.25));
 const size=fromSize+(toSize-fromSize)*ease(u);
 const squash=1-.4*push+.19*lift-.48*land;
 return {...mix(from,to,u),y:(1-u)*(from.y??0)+u*(to.y??0)+peak*lift,
   size,squash};
}
export function stagePose(s,key){
 const perch=shelves[key],i=key==='fire'?0:1,water=key==='water';
 if(key==='prism'){
   if(s.scene?.kind!=='union')return null;
   const age=s.clock-s.scene.at-1.78;
   return {...s.scene.goal,y:0,size:ease(age/.32),squash:1-.49*Math.sin(PI*clamp(age/.46))};
 }
 const rest={...perch,size:water?.69:.82,squash:water?.66:.84};
 const scene=s.scene;
 if(!scene&&water&&s.phase===2&&s.spray?.perch){
   const t=s.clock-s.spray.launch;
   const rise=ease((t+.43)/.41)*(1-ease(t/.15));
   const settle=ease(t/.14)*(1-ease((t-.14)/.34));
   rest.squash+=.41*rise-.18*settle;
   rest.size+=.08*rise;
 }
 if(!scene)return s.phase===1&&!water||s.phase===2&&water?rest:null;
 const t=s.clock-scene.at;
 if(scene.kind==='arrival'){
   if(!water)return rest;
   return flight(perch,scene.goal,t,.34,1.06,2.08,.83,1);
 }
 if(scene.kind==='relay'){
   if(water)return flight(scene.from[0],perch,t,.38,1.12,2.5,1,.69);
   const pose=flight(perch,pairs[i],t,i?1.10:.83,1.02,i?2.26:1.84,.82,1);
   pose.squash*=.84+.16*ease(t/.69);
   return pose;
 }
 // The two attackers and the waiting water body meet on the same frame.
 const pose=flight(water?perch:scene.from[i],scene.goal,t,water?.36:.59,
   water?1.46:1.23,water?2.65:1.92,water?.69:1,.87);
 pose.size*=1-ease((t-1.72)/.37);
 return pose;
}

export function stageCamera(s,position,target,aspect){
 if(!s.scene)return;
 const open=s.scene.kind==='arrival',age=s.clock-s.scene.at;
 const weight=(open?1:ease(age/.55))*ease(s.transition/.56);
 const z=open?6.42:3.82,wide=clamp(1.55/aspect,1,1.7);
 // Arc over the court when the player's camera faces away from the falls.
 const cross=Math.max(0,position.z-z)*4*weight*(1-weight);
 position.x*=1-weight;
 position.y+=(wide*(open?3.38:8.14)-position.y)*weight+cross;
 position.z+=((open?-7.4:-12.6)*wide-position.z)*weight;
 target.x*=1-weight;target.z+=(z-target.z)*weight;
 target.y+=((open?2.42:1.55)-target.y)*weight;
}

// Keep the retreat in view. Try oblique exits first and avoid the second
// actor and the wall. No teleporting through a player or a blocked edge.
export function retreatSpot(e,p,side,other){
 const direction=Math.atan2(e.x-p.x,e.z-p.z);
 let goal=null,score=-Infinity;
 for(const step of [.53,-.53,.94,-.94,.15,1.37,-1.37]){
   for(const span of [5.44,4.42,3.3]){
     const q=offset(e,direction+side*step,span);
     if(Math.hypot(q.x,q.z)>9.49||other&&dist(q,other)<3)continue;
     const d=dist(q,p),value=-Math.abs(7.55-d)-Math.abs(step)*.32;
     if(d>=5.32&&value>score){goal=q;score=value;}
   }
 }
 return goal;
}
