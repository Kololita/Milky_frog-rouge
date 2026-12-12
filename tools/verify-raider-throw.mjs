import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Battle} from '../src/battle.js';
import {registerEnemyModel} from '../src/enemy-models.js';
import {createMonsterVisuals} from '../src/monster-visuals.js';

globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const bytes=await readFile(new URL('../public/models/enemies/raider.glb',import.meta.url));
const glb=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
registerEnemyModel('raider',glb);

const pose={x:0,z:0,height:0,heading:0};
for(const start of ['chase','windup']){
 const battle=new Battle();
 battle.reset('raider');
 const raider=battle.enemy;
 Object.assign(raider,{x:0,z:1.1,heading:0,state:start,moving:true,elapsed:.85,
  move:start==='windup'?raider.stats.moves[1]:null,telegraph:.7,swingDuration:.3});
 const visuals=createMonsterVisuals(new Scene());
 visuals.update(battle);
 const {model,root}=visuals.entries.raider;
 const armBones=['clavicle_L','upper_arm_L','forearm_L','hand_L','clavicle_R','upper_arm_R','forearm_R','hand_R']
  .map(name=>model.getObjectByName(name));
 const readArms=()=>armBones.map(bone=>bone.quaternion.toArray());
 const before=readArms();
 assert(battle.beginBackThrow(pose));
 assert(!raider.moving&&!raider.move&&raider.throwVisual);
 visuals.update(battle);
 const held=readArms();
 assert.notDeepEqual(held,before,'Old motion was still showing on the first held frame');
 const seen=new Set();
 let rotated=false;
 for(let i=0;i<420;i++){
  battle.update(1/60,pose);
  if(raider.state==='idle')break;
  visuals.update(battle);
  seen.add(raider.state);
  assert.deepEqual(readArms(),held,`Arm pose changed during ${raider.state}`);
  rotated ||= Math.abs(root.rotation.x)>.6;
 }
 assert.deepEqual([...seen],['thrown','down','rising']);
 assert(rotated,'The stable arm pose must still follow the throw and recovery');
 assert.equal(raider.state,'idle');
 Object.assign(raider,{state:'chase',moving:true});
 for(let i=0;i<12;i++){
  battle.enemyTime+=1/60;
  visuals.update(battle);
 }
 assert.notDeepEqual(readArms(),held,'The arms did not return to the walk cycle');
}
