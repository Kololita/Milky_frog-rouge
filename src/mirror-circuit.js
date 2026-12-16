// Precomputed bends on a 3.3m lattice, from west tower to the central prism.
export const routes=[
[[-3,0],[-3,-1],[0,-1]],
[[-2,0],[-2,-3],[-1,-3],[-1,0]],
[[-3,0],[-3,3],[3,3],[3,1],[0,1]],
[[-3,0],[-3,-1],[-1,-1],[-1,-3],[1,-3],[1,0]],
[[-1,0],[-1,-1],[3,-1],[3,1],[2,1],[2,-3],[0,-3]],
[[-2,0],[-2,-3],[0,-3]],
[[-3,0],[-3,3],[-2,3],[-2,0]],
[[-2,0],[-2,-3],[1,-3],[1,-2],[0,-2]],
[[-3,0],[-3,-2],[-1,-2],[-1,3],[-2,3],[-2,0]],
[[-3,0],[-3,-3],[2,-3],[2,-2],[1,-2],[1,3],[0,3]],
[[-3,0],[-3,3],[0,3]],
[[-2,0],[-2,-3],[2,-3],[2,0]],
[[-2,0],[-2,-1],[3,-1],[3,2],[0,2]],
[[-3,0],[-3,-3],[3,-3],[3,-1],[-1,-1],[-1,0]],
[[-3,0],[-3,-3],[3,-3],[3,0],[2,0],[2,1],[0,1]],
[[-1,0],[-1,1],[0,1]],
[[-1,0],[-1,-1],[3,-1],[3,0]],
[[-3,0],[-3,3],[1,3],[1,-1],[0,-1]],
[[-3,0],[-3,-1],[-2,-1],[-2,-2],[-1,-2],[-1,0]],
[[-2,0],[-2,-1],[-3,-1],[-3,1],[-2,1],[-2,2],[0,2]],
[[-1,0],[-1,3],[0,3]],
[[-1,0],[-1,2],[3,2],[3,0]],
[[-3,0],[-3,3],[-1,3],[-1,1],[0,1]],
[[-3,0],[-3,1],[-2,1],[-2,3],[2,3],[2,0]],
[[-3,0],[-3,2],[3,2],[3,-2],[1,-2],[1,-1],[0,-1]]
];
const towerRadius=17.78;
const rotate=(x,z,turn)=>[{x,z},{x:-z,z:x},{x:-x,z:-z},{x:z,z:-x}][turn%4];
const axes=[[1,0],[0,1],[-1,0],[0,-1]],diagonals=[[1,1],[-1,1],[-1,-1],[1,-1]];
export function normal(m){return (m.center?axes:diagonals)[m.turn];}
export function layout(index){
 const source=rotate(-towerRadius,0,index);
 const path=[source,...routes[index].map(([x,z])=>rotate(x*3.3,z*3.3,index)),{x:0,z:0}];
 return path.slice(1).map((m,i)=>{
  const prev=path[i],next=path[i+2],center=!next;
  const nx=Math.sign(prev.x-m.x)+(center?0:Math.sign(next.x-m.x));
  const nz=Math.sign(prev.z-m.z)+(center?0:Math.sign(next.z-m.z));
  const turn=(center?axes:diagonals).findIndex(([x,z])=>x===nx&&z===nz);
  return {...m,center,turn,radius:.81,health:1,source};
 });
}
export function trace(mirrors){
 const source=mirrors[0].source;
 let from=source,dx=-Math.sign(source.x),dz=-Math.sign(source.z);
 const points=[from],seen=new Set();
 for(;;){
  let hit=null,best=Infinity;
  for(const m of mirrors){
   const x=m.x-from.x,z=m.z-from.z,t=x*dx+z*dz;
   if(t>0&&t<best&&x*dz===z*dx){best=t;hit=m;}
  }
  if(!hit){
   const r=Math.sqrt(towerRadius**2-(from.x*dz-from.z*dx)**2);
   points.push({x:dx?dx*r:from.x,z:dz?dz*r:from.z});break;
  }
  points.push(hit);
  const [nx,nz]=normal(hit),dot=nx*dx+nz*dz;
  if(dot>=0||seen.has(hit))break;
  if(hit.center)return {points,solved:true};
  seen.add(hit);
  dx-=dot*nx;dz-=dot*nz;
  from=hit;
 }
 return {points,solved:false};
}
export function shuffled(random){
 const index=Math.floor(random()*routes.length),mirrors=layout(index);
 for(const m of mirrors)m.turn=(m.turn+1+Math.floor(random()*3))%4;
 return {index,mirrors,...trace(mirrors)};
}
export function nearestMirror(e,p){
 const field=e?.field;
 if(!field||field.brokenAt!=null||e.elapsed<1.3)return;
 return field.mirrors.find(m=>Math.hypot(m.x-p.x,m.z-p.z)<1.62);
}
export function turnMirror(e,m){
 m.turn=(m.turn+1)%4;
 Object.assign(e.field,trace(e.field.mirrors));
 if(e.field.solved)e.field.brokenAt=e.elapsed;
}
// Keep the two-second puzzle resolution independent of frame rate.
export const breakTiming=Object.freeze({shock:1.14,drop:1.60,land:2});
export function mantisHeight(age){
 const {shock,drop,land}=breakTiming;
 if(age<shock)return 5.8;
 if(age<drop)return 5.8+.24*Math.sin(Math.PI*(age-shock)/(drop-shock));
 const t=Math.min(1,(age-drop)/(land-drop));
 return 5.8*(1-t*t);
}
const RECHARGE_DELAY=30, RETRY_INTERVAL=6, CHARGE_CHANCE=.4, HEAL_PER_SECOND=.007;
const FREE_STATES=new Set(['idle','chase','circle']);

export class MantisCircuit{
 phase='powered';
 onStun(now,health){
  if(this.phase!=='powered'||health<=0)return;
  this.phase='offline';
  this.dischargeHealth=health;
  this.nextAttempt=now+RECHARGE_DELAY;
 }
 onWake(){
  if(this.phase==='rebooting')this.phase='powered';
 }
 update(e,battle,dt,roll){
  if(!e.alive){e.field=null;return false;}
  if(this.phase==='offline'){
   if(!FREE_STATES.has(e.state)||e.plannedMove?.combo||e.comboQueue?.length||
      e.health>this.dischargeHealth*.5||battle.enemyTime<this.nextAttempt)return false;
   this.nextAttempt=battle.enemyTime+RETRY_INTERVAL;
   if(roll(e)>=CHARGE_CHANCE)return false;
   const puzzle=shuffled(()=>roll(e));
   this.phase='charging';
   e.field={...puzzle,x:e.x,z:e.z};
   e.state='charging';e.elapsed=0;e.move=null;e.moving=false;e.knockX=e.knockZ=0;
  }
  if(this.phase!=='charging')return false;
  const f=e.field,t=Math.min(1,e.elapsed/1.3),u=t*t*(3-2*t);
  e.x=f.x*(1-u);e.z=f.z*(1-u);
  const age=f.brokenAt==null?0:e.elapsed-f.brokenAt;
  e.height=u*mantisHeight(age);
  if(age>=breakTiming.shock&&!f.shocked){
   f.shocked=true;
   battle.emit('mantisShock',{x:e.x,z:e.z});
  }
  if(f.brokenAt==null)e.health=Math.min(e.maxHealth,e.health+dt*HEAL_PER_SECOND*e.maxHealth);
  if(age>=breakTiming.land-1e-9){
   e.mantisCrashAt=battle.enemyTime;
   this.phase='rebooting';
   e.height=0;e.field=null;battle.stunEnemy(e,6);
   battle.emit('mantisCrash',{x:e.x,z:e.z});
  }
  return true;
 }
}
