import {MOB_RULES} from './monster-rules.js';
/** Action categories own only the parameters that apply to their effects. */
export const NOT_APPLICABLE=-1;
export class EnemyMove{
 constructor({label,prepare=0,swing,recovery,motion,startupResilience=0,lockLead,...specific}){
  Object.assign(this,{label,prepare,swing,motion,startupResilience},specific);
  if(recovery!=null)Object.defineProperty(this,'recovery',{value:recovery,writable:true,enumerable:true,configurable:true});
  if(lockLead!=null)Object.defineProperty(this,'lockLead',{value:lockLead,writable:true,enumerable:true,configurable:true});
 }
 get recovery(){return 1.2;}
 get lockLead(){return MOB_RULES.lockLead;}
 get dealsDamage(){return false;}
 defaultLifeDamage(){return NOT_APPLICABLE;}
}
export class AttackMove extends EnemyMove{
 constructor(options){super({lunge:0,impactLevel:1,startupResilience:1,delivery:'melee',element:'normal',...options});this.kind='melee';}
 get windup(){return this.prepare+this.swing;}
 get dealsDamage(){return true;}
 defaultLifeDamage(power){return Math.round(power*this.motionMultiplier*100)/100;}
}
export class GroundStrikeMove extends AttackMove{
 constructor(options){super({delivery:'ranged',absoluteHeight:true,halfAngle:Math.PI,heightMin:0,...options});this.kind='ground';}
}
export class ChannelMove extends AttackMove{constructor(options){super({delivery:'ranged',...options});this.kind='channel';}}
export class ProjectileMove extends AttackMove{
 constructor(options){super({delivery:'ranged',...options});this.kind='projectile';}
}
class UtilityMove extends EnemyMove{
 get motionMultiplier(){return NOT_APPLICABLE;}
 get poseDamage(){return NOT_APPLICABLE;}
 get impactLevel(){return NOT_APPLICABLE;}
 get lunge(){return 0;}
}
export class StanceMove extends UtilityMove{
 constructor(options){super({counterDelay:.12,recoil:0,feedbackDuration:.35,cooldown:3.5,...options});this.kind='parry';}
 get parryStart(){return this.prepare;}
 get parryEnd(){return this.prepare+this.swing;}
}
export class BuffMove extends UtilityMove{
 constructor(options){super(options);this.kind='buff';}
 get reach(){return NOT_APPLICABLE;}
 get halfAngle(){return NOT_APPLICABLE;}
 get heightMin(){return NOT_APPLICABLE;}
 get heightMax(){return NOT_APPLICABLE;}
}
export class AuraMove extends UtilityMove{constructor(options){super(options);this.kind='aura';}}
export class MovementMove extends UtilityMove{
 constructor(options){super(options);this.kind='movement';}
 get reach(){return NOT_APPLICABLE;}
 get halfAngle(){return NOT_APPLICABLE;}
 get heightMin(){return NOT_APPLICABLE;}
 get heightMax(){return NOT_APPLICABLE;}
}
export function retreatFlightProgress(enemy){
 return Math.max(0,Math.min(1,(enemy.elapsed-enemy.telegraph)/Math.max(.001,enemy.swingDuration)));
}
export function attackLeapHeight(enemy){
 const leap=enemy.state==='windup'&&enemy.move?.leap;
 if(!leap)return 0;
 const apex=enemy.telegraph;
 if(enemy.elapsed<apex){
  const rise=Math.max(0,1-(apex-enemy.elapsed)/leap.rise);
  return leap.height*rise*(2-rise);
 }
 const descent=Math.min(1,(enemy.elapsed-apex)/Math.max(.001,enemy.hitAt-apex));
 return leap.height*(1-descent*descent);
}
export function retreatHopPose(enemy){
 const hop=enemy.move?.retreatHop;
 if(!hop)return null;
 if(enemy.state==='windup'){
  if(enemy.elapsed<enemy.telegraph){
   const prep=enemy.elapsed/enemy.telegraph;
   return {phase:.24*prep,lift:0,compression:hop.compression*prep*prep};
  }
  const u=retreatFlightProgress(enemy);
  return {phase:.24+.60*u,lift:4*hop.height*u*(1-u),compression:hop.compression*(1-u)**4};
 }
 if(enemy.state==='recover'){
  const u=Math.min(1,enemy.elapsed/Math.max(.001,hop.settle));
  return {phase:.84+.16*u,lift:0,compression:hop.compression*Math.sin(Math.PI*u)};
 }
 return null;
}
export const isDamagingMove=move=>move instanceof EnemyMove?move.dealsDamage:Boolean(move)&&!['parry','buff','movement'].includes(move.kind);
export const defaultLifeDamage=(move,power)=>move instanceof EnemyMove?move.defaultLifeDamage(power):isDamagingMove(move)?Math.round(power*move.motionMultiplier*100)/100:NOT_APPLICABLE;
