import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {AnimationMixer,Box3,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createProfessionAppearance} from '../src/profession-appearance.js';
import {suit,outfit} from '../src/wardrobe.js';

globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
  const b=Buffer.from(await blob.arrayBuffer());
  return {width:b.readUInt32BE(16),height:b.readUInt32BE(20),close(){}};
};
const data=await readFile(new URL('../public/models/characters/frog.glb',import.meta.url));
const {scene:model,animations}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
const mixer=new AnimationMixer(model);
mixer.clipAction(animations.find(clip=>clip.name==='Idle')).play();
mixer.update(0);model.updateMatrixWorld(true);
const bounds=new Box3().setFromObject(model,true);
const scale=1.55/(bounds.max.y-bounds.min.y),c=bounds.getCenter(new Vector3());
model.scale.setScalar(scale);model.position.set(-c.x*scale,-bounds.min.y*scale,-c.z*scale);
const appearance=createProfessionAppearance(model,bounds),{options}=appearance;
const slots=Object.keys(options);
const sources=new Set(Object.values(options).flat());
assert.equal(sources.size,11);
const parts=[];
model.traverse(m=>{if(m.userData.professionOutfit)parts.push(m);});
for(const id of sources){
  appearance.wear(suit(options,id));appearance.set('rage');
  assert(parts.some(m=>m.visible));
  assert(parts.every(m=>m.visible===(m.userData.professionOutfit===id)));
}
const mixed=outfit(options,{head:'plum',coat:'starlight',waist:'metal',wrist:'rage'});
appearance.wear(mixed);
assert.deepEqual(new Set(parts.filter(p=>p.visible).map(p=>p.userData.outfitSlot)),new Set(slots));
assert(parts.every(p=>p.visible===(mixed[p.userData.outfitSlot]===p.userData.professionOutfit)));
for(const id of ['Idle','Run','DodgeRoll','Attack4']){
  mixer.stopAllAction();const clip=animations.find(clip=>clip.name===id);
  mixer.clipAction(clip).play();mixer.setTime(clip.duration*.4);model.updateMatrixWorld(true);
  for(const p of parts.filter(p=>p.visible)){
    const box=new Box3().setFromObject(p,true);
    assert(box.getSize(new Vector3()).length()<3,id+' invalid garment bounds');
  }
}
appearance.wear(null);appearance.set('water');
assert(parts.every(m=>m.visible===(m.userData.professionOutfit==='water')));
appearance.set(null);assert(parts.every(m=>!m.visible));
console.log('Wardrobe OK: 11 suits, 4 slots, mixed costumes, 4 animations and profession restore');
