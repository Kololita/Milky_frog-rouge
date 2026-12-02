import assert from 'node:assert/strict';
import {COMBAT_FPS,DODGE_DEFENSE,GUARD_TIERS} from '../src/battle-values.js';
import {dodgeInvulnerable,guardTier} from '../src/defense.js';
import {Battle} from '../src/battle.js';

for(const [name,{startFrame,frames}] of Object.entries(DODGE_DEFENSE)){
 const start=startFrame/COMBAT_FPS,end=(startFrame+frames)/COMBAT_FPS;
 assert(!dodgeInvulnerable(name,start-1e-5));
 assert(dodgeInvulnerable(name,start));
 assert(dodgeInvulnerable(name,end-1e-5));
 assert(!dodgeInvulnerable(name,end));
 for(const fps of [30,60,144]){
  const samples=Array.from({length:fps},(_,i)=>i/fps).filter(time=>dodgeInvulnerable(name,time)).length;
  assert(Math.abs(samples/fps-(end-start))<=1/fps+1e-8);
 }
}
assert(!dodgeInvulnerable('Idle',.1));
const pose={x:0,z:0,height:0,heading:0,guarding:true};
for(const [index,tier] of GUARD_TIERS.entries()){
 if(Number.isFinite(tier.maxFrames)){
  const end=tier.maxFrames/COMBAT_FPS;
  assert.equal(guardTier(end),tier);
  assert.equal(guardTier(end+1e-5),GUARD_TIERS[index+1]);
 }
 const time=(GUARD_TIERS[index-1]?.maxFrames??-1)/COMBAT_FPS+.001;
 const battle=new Battle();
 battle.enemy.z=1;battle.enemy.heading=Math.PI;
 const before=battle.player.pose;
 battle.strikePlayer({...pose,guardElapsed:Math.max(0,time)},{reach:2,halfAngle:Math.PI,motionMultiplier:1,poseDamage:20});
 const hit=battle.takeEvents().find(event=>event.type==='blocked');
 assert.equal(hit?.grade,tier.name);
 assert.equal(hit.guardSpent,Math.min(before-(tier.minimumGuard??0),Math.round(20*tier.poseMultiplier*100)/100));
}
const perfectWindow=GUARD_TIERS[0].maxFrames/COMBAT_FPS;
assert.equal(guardTier(perfectWindow*.75,.75),GUARD_TIERS[0]);
assert.equal(guardTier(perfectWindow*.75+1e-5,.75),GUARD_TIERS[1]);
