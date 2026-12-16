import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {AnimationMixer,Box3,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createProfessionAppearance} from '../src/profession-appearance.js';
import {createRageEyes} from '../src/rage-eyes.js';
import {createFaceEditor,faceValues} from '../src/character-face.js';
import {suit,outfit,readLooks,readOutfits} from '../src/wardrobe.js';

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
const rage=createRageEyes(model);
const applyFace=createFaceEditor(model);
const shader={uniforms:{},vertexShader:'#include <skinning_vertex>',fragmentShader:'#include <map_fragment>\n#include <color_fragment>'};
rage.skins[0].material.onBeforeCompile(shader);
applyFace(faceValues({skin:4,eyes:85,blush:1}));
assert.equal(shader.uniforms.usePigment.value,1);
assert.equal(shader.uniforms.useRouge.value,1);
assert.equal(shader.uniforms.faceShape.value.x,.85);
assert(shader.fragmentShader.includes('rageEyeMaskValue()'));
assert(shader.vertexShader.includes('faceShape'));
applyFace(faceValues());
assert.equal(shader.uniforms.usePigment.value,0);
assert.equal(shader.uniforms.faceShape.value.x,0);
const slots=Object.keys(options);
const store=new Map([['milk-heroes-wardrobe-v1','{"head":"plum"}']]);
const browser={getItem:key=>store.get(key)??null};
const costumes=['rain','plum','rage'].map(id=>suit(options,id));
store.set('milk-heroes-outfits-v1',JSON.stringify(costumes));
assert.deepEqual(readOutfits(browser,options),costumes);
const initial=readLooks(browser,options);
assert.equal(initial.profiles[0].clothes.head,'plum');
assert.deepEqual(initial.profiles[0].face,faceValues());
initial.profiles[2]={clothes:null,face:{eyes:78,skin:3,width:1000,blush:-12,spacing:'bad'}};
initial.active=2;store.set('milk-heroes-looks-v1',JSON.stringify(initial));
const restored=readLooks(browser,options);
assert.equal(restored.active,2);assert.equal(restored.profiles[0].clothes.head,'plum');
assert.deepEqual(restored.profiles[2].face,{...faceValues(),eyes:78,skin:3,width:100});
store.set('milk-heroes-looks-v1','not-json');
assert.deepEqual(readLooks(browser,options).profiles[0],initial.profiles[0]);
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
