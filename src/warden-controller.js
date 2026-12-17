import {MOB_RULES} from './monster-rules.js';
import {PLAYER_STATS} from './battle-values.js';
import {ATTACK_PREVIEW_LEAD} from './attack-warning.js';
import {faceEnemy,steerEnemy} from './enemy-steering.js';
import {moveActorMotion} from './actor-collision.js';
import {decisionRoll} from './monster-ai.js';

const EPS=1e-9;
function eased(x){
 const t=Math.max(0,Math.min(1,x));
 return t*t*(3-2*t);
}
function available(b,index,distance){
 const e=b.enemy,m=e.stats.moves[index];
 return (!m.requiresMeleeBeat||e.hasMeleeBeat)&&b.canEnemyAttack?.(e,m,distance)!==false;
}
function plan(b,d){
 const e=b.enemy,{ai,stopDistance}=e.stats;
 // Roll before checking the melee prerequisite to preserve the seeded sequence.
 for(const {min,max,chance,move} of ai.rules){
  if(d<=min||d>max||chance!=null&&decisionRoll(e)>=chance)continue;
  if(available(b,move,d))return {index:move};
 }
 if(d>stopDistance+MOB_RULES.approachTolerance)return null;
 const choices=ai.cycle.filter(seq=>available(b,seq[0],d));
 if(!choices.length)return null;
 const [index,...sequence]=choices[choices.length===1?0:e.decisions++%choices.length];
 return {index,sequence};
}
function start(b,index){
 const e=b.enemy,m=e.stats.moves[index];
 if(!available(b,index)){e.state='idle';e.move=null;e.elapsed=0;return;}
 if(m.requiresMeleeBeat)e.hasMeleeBeat=false;
 if(m.kind==='aura')e.auraCasting=m;
 const offset=m.kind==='channel'?0:m.swing*MOB_RULES.hitProgress;
 const lead=m.dealsDamage||m.kind==='aura'?Math.max(m.prepare,ATTACK_PREVIEW_LEAD-offset):m.prepare;
 Object.assign(e,{move:m,moveIndex:index,state:'windup',elapsed:0,telegraph:lead,swingDuration:m.swing,
  hitAt:lead+offset,nextChannelHit:lead+offset,windup:lead+m.swing,retreatHeading:e.heading,
  moving:false,hitResolved:false,lungeDone:0,retreatDone:0,superArmor:m.startupResilience>=3});
 b.emit('monsterMove',{label:m.label,motion:m.motion});
}
function walk(b,p,dx,dz){
 const e=b.enemy;
 const bodies=[{...p,radius:PLAYER_STATS.radius,health:1}];
 for(const actor of b.enemies)if(actor!==e)bodies.push(actor);
 const target=moveActorMotion(e,{x:e.x+dx,z:e.z+dz},bodies,e.radius);
 e.moving=Math.hypot(target.x-e.x,target.z-e.z)>1e-6;
 e.x=target.x;e.z=target.z;
}
function approach(b,p,dt){
 const e=b.enemy,{stats}=e,dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz);
 steerEnemy(e,p,dt);
 if(d>stats.noticeRange){e.state='idle';return;}
 if(e.plannedMove&&!available(b,e.plannedMove.index,d))e.plannedMove=null;
 e.plannedMove??=plan(b,d);
 const free=b.enemyTime<(e.freeMoveUntil??0)-EPS;
 // A second close-range decision is possible after the free movement beat.
 const pick=free?null:e.plannedMove??plan(b,d);
 const preferred=stats.moves[e.plannedMove?.index]?.preferredDistance??stats.ai.preferredDistance;
 const gap=d-(stats.ai.closeWhenBreathLocked&&!e.hasMeleeBeat?Math.min(d,preferred):preferred);
 if(!pick?.combo&&d>=1e-6&&Math.abs(gap)>=Math.min(.08,MOB_RULES.approachTolerance)&&
    (gap<0||b.canEnemyChase?.(e,d)!==false)){
  const travel=Math.sign(gap)*Math.min(Math.abs(gap),stats.speed*dt);
  walk(b,p,dx/d*travel,dz/d*travel);
 }
 if(free)return;
 if(!pick){e.state=e.moving?'chase':'idle';return;}
 e.plannedMove=null;
 if(pick.sequence)e.comboQueue=pick.sequence;
 start(b,pick.index);
}
function moveDuringAttack(b,p,dt){
 const e=b.enemy,m=e.move,rate=b.enemyMovementRate(e);
 const track=Math.min(dt,e.telegraph-m.lockLead-(e.elapsed-dt));
 if(!b.coop&&m.lunge&&e.elapsed>=e.telegraph&&e.elapsed-dt<e.telegraph)faceEnemy(e,p);
 else if(m.aimThroughout)steerEnemy(e,p,dt,m.trackingTurnRate);
 else if(track>0)steerEnemy(e,p,track,e.windupTurnRate);
 else e.turnVelocity=0;
 if(m.retreat){
  const target=m.retreat*eased(e.elapsed/Math.max(e.telegraph,e.swingDuration));
  const back=Math.max(0,target-e.retreatDone)*rate;
  walk(b,p,-Math.sin(e.retreatHeading)*back,-Math.cos(e.retreatHeading)*back);
  e.moving=back>0;e.retreatDone=target;
 }
 if(!m.lunge)return;
 const travel=m.lunge*eased((e.elapsed-e.telegraph)/Math.max(.001,e.swingDuration));
 const x=Math.sin(e.heading),z=Math.cos(e.heading),dx=p.x-e.x,dz=p.z-e.z;
 const forward=dx*x+dz*z,lateral=dx*z-dz*x,r=e.radius+PLAYER_STATS.radius;
 let step=Math.max(0,travel-e.lungeDone)*rate;
 if(forward>0&&Math.abs(lateral)<r)step=Math.min(step,Math.max(0,forward-Math.sqrt(r*r-lateral*lateral)));
 e.x+=x*step;e.z+=z*step;e.lungeDone=travel;
}
function perform(b,p,dt){
 const e=b.enemy,m=e.move;
 moveDuringAttack(b,p,dt);
 if(m.kind==='channel'){
  if(e.elapsed>=e.nextChannelHit-EPS&&e.elapsed<e.windup-EPS){
   e.nextChannelHit+=m.hitInterval;
   if(b.canEnemyAttack?.(e,m)!==false)b.strikePlayer(p,m);
  }
 }else if(!e.hitResolved&&e.elapsed>=e.hitAt-EPS){
  e.hitResolved=true;
  if(m.kind==='aura'){
   e.auraCasting=null;
   e.activeAura={...m.aura,until:b.enemyTime+m.aura.duration,nextHit:b.enemyTime};
   b.emit('enemyAuraStarted',{enemy:e});
  }else if(m.kind==='melee'){
   e.hasMeleeBeat=true;
   b.emit('monsterSwing',{motion:m.motion,label:m.label,x:e.x,z:e.z});
   b.strikePlayer(p,m,Math.max(0,(e.elapsed-e.hitAt)/(b.worldTimeScale||1)));
  }
 }
 if(e.state!=='windup'||e.elapsed<e.windup-EPS)return;
 e.state='recover';e.elapsed=0;e.superArmor=false;e.linkRecovery=false;
 e.recovery=e.comboQueue?.length?m.comboRecovery??Math.min(.25,m.recovery):m.recovery;
}
export function updateWarden(b,dt,p){
 const e=b.enemy;
 e.moving=false;e.playerSample=p;
 if(e.auraCasting&&(e.state!=='windup'||e.move!==e.auraCasting)){
  e.nextAuraAt=b.enemyTime+e.auraCasting.aura.cooldown;e.auraCasting=null;
 }
 if(!e.activeAura&&!e.auraCasting&&b.enemyTime>=(e.nextAuraAt??0)&&
    ['idle','chase','circle'].includes(e.state)&&!e.plannedMove?.combo&&!e.comboQueue?.length){
  start(b,e.stats.ai.auraMove);return;
 }
 if(e.state==='hurt'){
  e.turnVelocity=0;e.superArmor=false;e.plannedMove=null;e.comboQueue=null;
  if(e.elapsed>=e.stun){e.state='recover';e.elapsed=0;e.recovery=MOB_RULES.hurtRecovery;e.move=null;e.linkRecovery=false;}
  return;
 }
 if(e.state==='windup')return perform(b,p,dt);
 if(e.state==='recover'){
  if(e.elapsed<=dt)e.turnVelocity=0;
  if(e.elapsed<e.recovery)return;
  if(e.counterPending!=null){
   const next=e.counterPending;e.counterPending=null;
   if(Number.isFinite(e.counterTargetHeading)){e.heading=e.counterTargetHeading;e.turnVelocity=0;e.counterTargetHeading=null;}
   start(b,next);return;
  }
  if(e.comboQueue?.length)e.plannedMove={index:e.comboQueue.shift(),priority:true,combo:true};
  else if(e.move)e.freeMoveUntil=b.enemyTime+MOB_RULES.freeMovementMin;
  e.state='idle';e.elapsed=0;e.move=null;
 }
 approach(b,p,dt);
}
