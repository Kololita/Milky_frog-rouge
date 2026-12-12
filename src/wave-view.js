import * as T from 'three';
import {COUNTER_CHARGE} from './battle-values.js';
import {energySprites} from './energy-sprites.js';

const palette={normal:0xffbd2d,water:0x28bcff,fire:0xff5219,electric:0x9270ff};
export function createWaveView(scene){
 const root=new T.Group(),point=new T.Vector3(),color=new T.Color(),white=new T.Color(0xffffff);
 root.name='气功光球';root.userData.cameraOcclusion=false;scene.add(root);
 const batch=energySprites(root,8);
 return {root,update(battle,hand=null,heading=0){
  const preparing=Boolean(battle.counterCharge)||(battle.attack?.name==='CounterWave'&&!battle.attack.waveReleased);
  const charging=Boolean(preparing&&battle.player.health>0&&hand);
  const count=battle.waves.length+Number(charging);
  batch.begin(count,battle.time);
  let index=0;
  if(charging){
   hand.getWorldPosition(point);
   point.x+=Math.sin(heading)*.16;point.z+=Math.cos(heading)*.16;
   const stage=battle.counterCharge?battle.counterChargeStageProgress:COUNTER_CHARGE.maxStages;
   const pulse=stage>=1?Math.max(0,1-(stage%1)/.16):0;
   color.set(palette[battle.chargedOrbElement]??palette.normal).lerp(white,pulse*.43);
   batch.set(index++,point.x,point.y,point.z,(.15+.034*stage)*(1+.27*pulse),color,heading,0,0,T.MathUtils.smoothstep(stage,0,.2));
   battle.counterOrbOrigin={x:point.x,y:point.y,z:point.z};
  }else battle.counterOrbOrigin=null;
  for(const wave of battle.waves){
   color.set(palette[wave.element]??palette.normal);
   batch.set(index++,wave.x,wave.visualY??(wave.yMin+wave.yMax)/2,wave.z,.265,color,wave.heading,Math.min(1.65,wave.travel),0,T.MathUtils.clamp((wave.range-wave.travel)/.6,0,1));
  }
  batch.commit(count);
 }};
}
