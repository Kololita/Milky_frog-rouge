import assert from 'node:assert/strict';
import * as T from 'three';
import {layout,trace} from '../src/mirror-circuit.js';
import {inductionCourt} from '../src/induction-court.js';
import {createCameraOcclusion} from '../src/camera-occlusion.js';
import {plates,plateRadius} from '../src/induction.js';

const scene=new T.Scene(),court=inductionCourt(scene);
await court.ready;
assert(!court.root.visible);
court.root.visible=true;
court.update({},.25);
scene.updateMatrixWorld(true);
let batches=0,triangles=0,shadowTriangles=0,lights=0;
const seals=[];
court.root.traverseVisible(mesh=>{
 if(mesh.isLight)lights++;
 const g=mesh.geometry;
 if(!g)return;
 assert(g.attributes.position.array.every(Number.isFinite));
 batches++;
 if(mesh.name==='接地印')seals.push(mesh);
 if(!mesh.isMesh)return;
 const faces=(g.index??g.attributes.position).count/3*(mesh.isInstancedMesh?mesh.count:1);
 triangles+=faces;
 if(mesh.castShadow)shadowTriangles+=faces;
});
assert(batches<=20&&triangles<=30000);
assert.equal(shadowTriangles,0);
assert.equal(lights,0);
assert.equal(seals.length,plates.length);
for(const [i,seal] of seals.entries()){
 const {x,z}=plates[i],p=seal.getWorldPosition(new T.Vector3());
 assert(Math.hypot(p.x-x,p.z-z)<1e-5);
 const rim=seal.geometry.attributes.position;
 assert(Math.abs(Math.hypot(rim.getX(0),rim.getZ(0))-plateRadius)<.04);
}
court.update({plateReady:[14,0,0,0]},1);
assert.equal(seals[0].material.color.getHex(),0x465467);
assert.equal(seals[1].material.color.getHex(),0x62fff6);
court.update({plateReady:[14,0,0,0]},14);
assert.equal(seals[0].material.color.getHex(),0x62fff6);

const metal=court.root.getObjectByName('接地印 · 金属引流盘');
assert(metal.material.metalness>.6);
const drain=court.root.getObjectByName('接地印 · 导流');
const grounded={x:0,z:7,health:1,plateReady:[15,0,0,0]};
court.update(grounded,1.23);
assert(drain.visible);
assert(drain.children.every(m=>m.count===144));
court.update(grounded,2);assert(!drain.visible);
const strike=court.root.getObjectByName('镜阵 · 雷落');
const burst=court.root.getObjectByName('镜阵 · 雷击破盾');
const mirrors=layout(0),field={mirrors,...trace(mirrors),brokenAt:4};
for(const age of [.1,.3,.6,1.1,1.25,1.7]){
 court.update({field,elapsed:4+age,x:0,z:0,height:5.8,health:1},6+age);
 assert.equal(burst.visible,age<1.45);
 assert.equal(strike.visible,age>=1.14);
 if(age===1.25)assert.equal(strike.children[0].count,182);
 burst.traverseVisible(mesh=>{
  for(const a of Object.values(mesh.geometry?.attributes??{}))assert(a.array.every(Number.isFinite));
 });
}
court.update({mantisCrashAt:8},8.08);
assert(strike.visible&&!burst.parent.visible);
court.update({mantisCrashAt:8},8.5);
assert(!strike.visible);
court.update({},0);
const coils=court.root.getObjectByName('引雷柱 · 供电晶簇');
const corona=court.root.getObjectByName('雷阙 · 沿柱电弧');
const m=new T.Matrix4(),arc=new T.Vector3(),core=new T.Vector3();
const vertex=corona.geometry.attributes.position;
assert.equal(coils.count,16);
for(let i=0;i<coils.count;i++){
 coils.getMatrixAt(i,m);
 core.set(0,4.79,0).applyMatrix4(m);
 const angle=i*Math.PI/8;
 assert(core.distanceTo(new T.Vector3(17.78*Math.sin(angle),4.79,17.78*Math.cos(angle)))<1e-5);
 arc.fromBufferAttribute(vertex,i*vertex.count/coils.count).applyMatrix4(corona.matrixWorld);
 assert(arc.distanceTo(core)<1e-5);
}
let opacity=0;
for(let i=0;i<360;i++){
 court.update({state:i>=60&&i<200?'windup':'idle',move:{element:'electric'}},i/60);
 assert.equal(corona.geometry.attributes.position,vertex);
 assert(corona.material.opacity<.5);
 if(i)assert(Math.abs(corona.material.opacity-opacity)<.025,'abrupt change in perimeter arc');
 opacity=corona.material.opacity;
}
// Standing at the edge, only the mast between camera and player should fade.
const camera=new T.PerspectiveCamera(48,1,.1,110),anchor=new T.Vector3(0,0,15);
camera.position.set(0,3.6,20);camera.lookAt(0,1,15);camera.updateMatrixWorld();
const occlusion=createCameraOcclusion(scene);
occlusion.update(camera,anchor,.1);
const blocked=occlusion.states.get(coils)?.blocked;
assert(blocked?.has(0)&&blocked.size===1);
console.log('Induction court OK',{batches,triangles,shadowTriangles,lights});
