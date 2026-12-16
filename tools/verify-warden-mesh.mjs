// Compare the packed GLB with the pre-refactor source, without GPU or image decoding.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

async function glb(path){
 const file=await readFile(new URL(path,import.meta.url));
 const end=20+file.readUInt32LE(12);
 const data=JSON.parse(file.subarray(20,end));
 function view(i){
  const {byteOffset=0,byteLength,byteStride}=data.bufferViews[i];
  assert(!byteStride,'Expected contiguous attribute buffers');
  return file.subarray(end+8+byteOffset,end+8+byteOffset+byteLength);
 }
 function bytes(i){
  const accessor=data.accessors[i];
  const {componentType,type,count,byteOffset=0}=accessor;
  const stride=({5121:1,5123:2,5125:4,5126:4})[componentType]*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16})[type];
  assert(Number.isInteger(stride));
  return view(accessor.bufferView).subarray(byteOffset,byteOffset+count*stride);
 }
 function faces(i){
  const a=data.accessors[i],buffer=bytes(i);
  assert([5123,5125].includes(a.componentType));
  return Array.from({length:a.count},(_,k)=>a.componentType===5123?buffer.readUInt16LE(k*2):buffer.readUInt32LE(k*4));
 }
 return {data,view,bytes,faces};
}
const source=await glb('../assets-source/blender/reference/warden-v071.glb');
const packed=await glb('../public/models/enemies/cinderWarden.glb');
const a=source.data,b=packed.data;
assert.equal(a.meshes.length,26);assert.equal(b.meshes.length,5);
assert.deepEqual(b.materials,a.materials);
assert.deepEqual(b.nodes.slice(0,10),a.nodes.slice(0,10));
assert.deepEqual(b.skins[0].joints,a.skins[0].joints);
assert(source.bytes(a.skins[0].inverseBindMatrices).equals(packed.bytes(b.skins[0].inverseBindMatrices)));
assert.equal(b.images.length,a.images.length);
b.images.forEach((image,i)=>assert(packed.view(image.bufferView).equals(source.view(a.images[i].bufferView))));
let triangles=0;
const all=a.meshes.flatMap(m=>m.primitives);
for(const {primitives:[merged]} of b.meshes){
 const parts=all.filter(p=>p.material===merged.material);
 assert(parts.length);
 for(const key of Object.keys(parts[0].attributes)){
  const index=merged.attributes[key],newAttribute=b.accessors[index];
  const raw=Buffer.concat(parts.map(p=>{
   const i=p.attributes[key],oldAttribute=a.accessors[i];
   for(const field of ['type','componentType','normalized'])
    assert.equal(oldAttribute[field]??false,newAttribute[field]??false,key+' '+field);
   return source.bytes(i);
  }));
  assert(raw.equals(packed.bytes(index)),key);
 }
 let base=0;
 const expected=parts.flatMap(p=>{
  const result=source.faces(p.indices).map(i=>i+base);
  base+=a.accessors[p.attributes.POSITION].count;
  return result;
 });
 assert.deepEqual(packed.faces(merged.indices),expected);
 triangles+=expected.length/3;
}
assert.equal(triangles,25935);
assert.equal(b.animations.length,11);
for(const [i,clip] of b.animations.entries()){
 const old=a.animations[i];
 assert.equal(clip.name,old.name);
 assert.deepEqual(clip.channels,old.channels);
 assert.equal(clip.samplers.length,old.samplers.length);
 for(const [j,sampler] of clip.samplers.entries()){
  const prev=old.samplers[j];
  assert.equal(sampler.interpolation,prev.interpolation);
  for(const key of ['input','output'])assert(packed.bytes(sampler[key]).equals(source.bytes(prev[key])),clip.name);
 }
}
console.log('Warden GLB matches original triangles, vertex attributes, texture bytes, skeleton and 11 clips.');
