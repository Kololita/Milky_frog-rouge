import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {ENEMY_MODEL_IDS,registerEnemyModel} from '../src/enemy-models.js';

globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
 const bytes=Buffer.from(await blob.arrayBuffer());
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))
  return {width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),close(){}};
 return {width:1,height:1,close(){}};
};
const loader=new GLTFLoader();
async function checkModel(path,id){
 const bytes=await readFile(new URL(path,import.meta.url));
 const model=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 let skinned=0;
 model.scene.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  skinned++;
  const {skinWeight,skinIndex,position}=mesh.geometry.attributes;
  assert(skinWeight&&skinIndex&&mesh.skeleton.bones.length>0,id);
  assert.equal(skinWeight.count,position.count,id);
  assert.equal(skinIndex.count,position.count,id);
  for(let i=0;i<position.count;i++){
   const weights=[skinWeight.getX(i),skinWeight.getY(i),skinWeight.getZ(i),skinWeight.getW(i)];
   const joints=[skinIndex.getX(i),skinIndex.getY(i),skinIndex.getZ(i),skinIndex.getW(i)];
   assert(weights.every(weight=>Number.isFinite(weight)&&weight>=0),id);
   assert(Math.abs(weights.reduce((sum,w)=>sum+w,0)-1)<.005,id);
   assert(joints.every(joint=>Number.isInteger(joint)&&joint>=0&&joint<mesh.skeleton.bones.length),id);
  }
 });
 assert(skinned>0,id);
 assert(model.animations.length>0,id);
 for(const clip of model.animations){
  assert(clip.duration>0&&clip.tracks.length>0,`${id} / ${clip.name}`);
  assert(clip.validate(),`${id} / ${clip.name}`);
 }
 return model;
}
await checkModel('../public/models/characters/frog.glb','frog');
for(const id of ENEMY_MODEL_IDS)
 registerEnemyModel(id,await checkModel(`../public/models/enemies/${id}.glb`,id));
