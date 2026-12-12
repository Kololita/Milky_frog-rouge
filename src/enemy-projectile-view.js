import * as THREE from 'three';
import {energySprites} from './energy-sprites.js';

export function createEnemyProjectileView(scene){
 const root=new THREE.Group();
 root.name='敌方远程攻击';root.userData.cameraOcclusion=false;scene.add(root);
 const batch=energySprites(root,32),color=new THREE.Color();
 return {root,update(battle){
  const shots=battle.enemyProjectiles;
  batch.begin(shots.length,battle.enemyTime);
  for(let i=0;i<shots.length;i++){
   const shot=shots[i],motion=shot.move?.motion;
   const kind=motion==='shield-throw'?3:motion==='shoot'?2:1;
   color.set(shot.reflected?'#61ffe3':kind===1?'#ff6716':shot.color);
   batch.set(i,shot.x,shot.height,shot.z,shot.radius*1.14,color,shot.heading,Math.min(shot.travel??0,kind===1?1.22:.92),kind);
  }
  batch.commit(shots.length);
 }};
}
