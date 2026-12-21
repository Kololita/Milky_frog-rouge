// Compare against recordings made on 6d8d411 before replacing the room and controller.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Battle} from '../src/battle.js';
import {damageCoolingValve} from '../src/cooling.js';
const recordings={};
for(const fps of [30,60,120])for(const trial of ['near','far','cross','cool','interrupted']){
 const b=new Battle();b.reset('cinderWarden');const e=b.enemy;
 const pose={x:0,z:1.62,height:0,heading:Math.PI,guarding:false,invulnerable:true};
 const motions=new Set(),digest=createHash('sha256');
 const num=x=>Number.isFinite(x)?Math.round(x*1e6):null;
 const rows=[];
 for(let i=0;i<fps*46;i++){
  const t=i/fps;
  if(trial==='far')pose.z=6.8;
  if(trial==='cross'){pose.x=2.5*Math.sin(t*.74);pose.z=1.6*Math.cos(t*.74);}
  if(trial==='cool'){
   if(i===fps*3){e.x=2;e.z=-5;pose.z=-4;pose.x=2;}
   if(i===fps*4||i===fps*13)damageCoolingValve(b,b.coolingValves[i===fps*4?1:2],40);
  }
  if(trial==='interrupted'&&[fps/2,fps*5,fps*9].includes(i)){
   e.state='hurt';e.elapsed=0;e.stun=.24;
  }
  const prior=e.heading;
  b.update(1/fps,pose);
  // The charge and thrust must stay within the 150°/s steering limit, including launch.
  const yaw=Math.atan2(Math.sin(e.heading-prior),Math.cos(e.heading-prior));
  assert(Math.abs(yaw)<=Math.PI*150/180/fps+1e-7,trial+' instant turn at '+i);
  const events=b.takeEvents().map(v=>[v.type,v.motion,v.label]);
  if(e.move)motions.add(e.move.motion);
  rows.push([e.state,e.move?.motion,...[e.x,e.z,e.heading,e.elapsed,e.hitAt,e.health,e.stun,e.activeAura?.nextHit,e.nextAuraAt,e.decisions].map(num),e.moving,e.hitResolved,events]);
 }
 const key=trial+'-'+fps;
 recordings[key]={moves:[...motions],digest:digest.update(JSON.stringify(rows)).digest('hex')};
 if(process.env.TRACE_WARDEN)await import('node:fs').then(fs=>fs.writeFileSync('output/'+process.env.TRACE_WARDEN+key+'.json',JSON.stringify(rows)));
}
if(process.argv.includes('--print'))console.log(JSON.stringify(recordings,null,2));
else {
 assert.deepEqual(recordings,JSON.parse(readFileSync(new URL('./warden-baseline.json',import.meta.url))));
 console.log('Warden: all 15 simulations match the locked lunge baseline.');
}
