// Geometry and render-pass budget checks. No browser, GPU or live save required.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {addFoundryRim} from '../src/furnace-interior.js';
import {createSlabGeometry} from '../src/drain-floor.js';
import {FoundryBloomPass} from '../src/foundry-post.js';
import {createFoundryAtmosphere} from '../src/foundry-atmosphere.js';
import {createReedField} from '../src/reed-field.js';
import {createRiverVisibility,streamCenter} from '../src/reed-wetland.js';

const materials=new Map();
async function prop(name){
 const file=await readFile(new URL('../public/models/environment/foundry-'+name+'.glb',import.meta.url));
 const {scene}=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
 scene.traverse(child=>{
  if(!child.isMesh)return;
  const key=child.material.name;
  if(!materials.has(key))materials.set(key,child.material);
  child.material=materials.get(key);
 });
 return scene;
}
const frame=await prop('window'),lamp=await prop('wall-lantern');
const old=new T.Group(),rim=new T.Group();
for(let i=0;i<24;i++){
 if(i%3===2)continue;
 const window=i%3===0,object=(window?frame:lamp).clone(),r=window?11.27:11.03;
 const a=i*Math.PI/12;
 object.position.set(Math.sin(a)*r,window?3.7:3.1,Math.cos(a)*r);
 object.rotation.y=a;old.add(object);
}
addFoundryRim(rim,frame,lamp);
function stats(group){
 group.updateMatrixWorld(true);
 let meshes=0,triangles=0;
 const sums=new Map();
 group.traverse(child=>{
  if(!child.isMesh)return;
  meshes++;triangles+=child.geometry.index.count/3;
  const p=child.geometry.attributes.position,v=new T.Vector3();
  const points=sums.get(child.material)??[];
  for(let i=0;i<p.count;i++)points.push(v.fromBufferAttribute(p,i).applyMatrix4(child.matrixWorld).clone());
  sums.set(child.material,points);
 });
 return {meshes,triangles,sums};
}
const before=stats(old),after=stats(rim);
assert.equal(before.triangles,after.triangles);
assert(after.meshes<=before.meshes*.5);
// Compare all transformed vertices, by material, with sub-mm tolerance.
for(const [material,points] of before.sums){
 const cells=new Map();
 const bin=x=>Math.round(x*1000),key=(x,y,z)=>x*1e10+y*1e5+z;
 for(const p of after.sums.get(material)){
  const id=key(bin(p.x),bin(p.y),bin(p.z));
  if(!cells.has(id))cells.set(id,[]);
  cells.get(id).push(p);
 }
 assert.equal(points.length,after.sums.get(material).length);
 const matches=(p,i,j,k)=>cells.get(key(i,j,k))?.some(q=>q.distanceToSquared(p)<1e-9);
 for(const p of points){
  const x=bin(p.x),y=bin(p.y),z=bin(p.z);
  if(matches(p,x,y,z))continue;
  let ok=false;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)ok||=matches(p,x+i,y+j,z+k);
  assert(ok);
 }
}
// Baseline had 336 cap and 2320 bevel/side triangles across separate meshes.
const slabs=createSlabGeometry();
assert.deepEqual(slabs.groups.map(g=>[g.start,g.count,g.materialIndex]),[[0,1008,0],[1008,6960,1]]);
assert.equal(slabs.index.count,slabs.attributes.position.count);
assert.equal(new Set(slabs.index.array).size,slabs.index.count);
for(const group of slabs.groups){
 for(let i=group.start;i<group.start+group.count;i+=3){
  const a=slabs.index.getX(i);
  assert.equal(slabs.index.getX(i+1),a+1);
  assert.equal(slabs.index.getX(i+2),a+2);
  assert(a+2<slabs.attributes.position.count);
  if(!group.materialIndex)assert.equal(Math.abs(slabs.attributes.normal.getZ(a)),1);
 }
}
slabs.dispose();

const fog=new T.Group(),atmosphere=createFoundryAtmosphere(fog,{x:0,z:0},{value:0});
for(const [level,count] of [['medium',12],['low',8],['high',18]]){
 atmosphere.setQuality(level);
 for(const mesh of fog.children.filter(m=>m.isMesh))assert.equal(mesh.material.uniforms.sampleCount.value,count);
}
const lattice=fog.getObjectByName('foundry-steam').material.uniforms.fogNoise.value;
assert.equal(lattice,fog.getObjectByName('foundry-light-shaft').material.uniforms.fogNoise.value);
assert(lattice.isData3DTexture);
assert.equal(lattice.image.data.byteLength,64**3);
assert([lattice.wrapS,lattice.wrapT,lattice.wrapR].every(w=>w===T.RepeatWrapping));
assert.equal(lattice.magFilter,T.LinearFilter);
lattice.dispose();
const bloom=new FoundryBloomPass(new T.Vector2(1,1),.18,.45,1.6);
for(const [scale,w,h] of [[1,960,540],[.65,624,351],[1,960,540]]){
 bloom.scale=scale;bloom.setSize(1920,1080);
 assert.equal(bloom.renderTargetBright.width,w);assert.equal(bloom.renderTargetBright.height,h);
}
bloom.dispose();

const load=T.TextureLoader.prototype.load;
let field;
try{
 T.TextureLoader.prototype.load=()=>new T.Texture();
 field=createReedField(new T.Scene());
}finally{T.TextureLoader.prototype.load=load;}
field.root.visible=true;
field.root.updateMatrixWorld(true);
const patches=field.root.children.filter(o=>o.name==='reed-patch');
const total=patches.reduce((sum,p)=>sum+p.count,0);
assert.equal(total,3759);
const river=field.root.getObjectByName('清水浅溪'),positions=river.geometry.attributes.position;
const riverVisible=createRiverVisibility(river.geometry,8);
const camera=new T.PerspectiveCamera(48,16/9,.1,120),point=new T.Vector3(),frustum=new T.Frustum();
let views=0,visible=0,skipped=0,batches=0;
for(const x of [-10,0,10])for(let i=0;i<24;i++){
 const a=i*Math.PI/12;
 camera.position.set(x+5.5*Math.sin(a),2.7,5.5*Math.cos(a));
 camera.lookAt(x,1,0);camera.updateMatrixWorld();
 frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 for(const p of patches)if(frustum.intersectsObject(p)){visible+=p.count;batches++;}
 if(!riverVisible(camera,river.matrixWorld)){
  skipped++;
  for(let j=0;j<positions.count;j++)assert(!frustum.containsPoint(point.fromBufferAttribute(positions,j).applyMatrix4(river.matrixWorld)));
 }
 views++;
}
assert(skipped>0&&skipped<views);assert(visible<views*total*.85);
const shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
river.material.onBeforeCompile(shader);
const drops=field.root.children.find(o=>o.isPoints);
const hero={x:streamCenter(0),z:0};
field.update(0,hero);assert(!drops.visible);
hero.z=.65;field.update(.2,hero);assert(drops.visible);
field.update(1,hero);assert(!drops.visible);assert(shader.uniforms.hasRipples.value);
field.update(3,hero);assert(!shader.uniforms.hasRipples.value);
console.log({fixtures:[before.meshes,after.meshes],triangles:after.triangles,views,skipped,
 reeds:total,patches:patches.length,meanReeds:Math.round(visible/views),meanPatches:(batches/views).toFixed(1)});
