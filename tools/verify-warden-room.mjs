import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createBoilerRoom} from '../src/boiler-room.js';
import {damageCoolingValve,updateCooling,watered,COOLING} from '../src/cooling.js';
import {createMonsterEffects} from '../src/monster-effects.js';
import {Battle} from '../src/battle.js';

const b=new Battle();b.reset('cinderWarden');
const e=b.enemy;
assert.equal(e.encounter.update.name,'updateWarden');
const scene=new T.Scene(),sun=new T.DirectionalLight(),sky=new T.HemisphereLight();
sun.castShadow=true;scene.add(sun,sky);
const load=T.TextureLoader.prototype.loadAsync;
let room;
try{
 T.TextureLoader.prototype.loadAsync=async()=>new T.Texture();
 room=createBoilerRoom(scene,async url=>{
  const bytes=await readFile(new URL('../public'+url,import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 });await room.ready;
}finally{T.TextureLoader.prototype.loadAsync=load;}
const valves=room.root.children.filter(x=>x.name==='Cooling valve');
assert.equal(valves.length,4);
assert.equal(b.sceneryColliders.length,19);
room.setMode(true);assert(!sun.castShadow&&room.root.visible);
room.root.updateMatrixWorld(true);
const wall=room.root.getObjectByName('Wall');
for(let i=0;i<24;i++){
 const angle=Math.PI*i/12;
 const ray=new T.Raycaster(new T.Vector3(0,3.7,0),new T.Vector3(Math.sin(angle),0,Math.cos(angle)));
 assert.equal(ray.intersectObject(wall).length>0,i%3!==0,'Blocked window or gap in bay '+i);
}
const floorShader={fragmentShader:T.ShaderLib.phong.fragmentShader,uniforms:{}};
room.root.getObjectByName('Deck').material.onBeforeCompile(floorShader);
const {wetZones,wetCount,wetRadius}=floorShader.uniforms;
assert.equal(wetRadius.value,COOLING.radius);
assert.equal(wetCount.value,0);
const p={x:-6,z:-2,heading:0,height:0,invulnerable:true};
assert.equal(room.update(b,p),0);
const molten=['low-molten-reservoir','continuous-molten-inflow','molten-splash'].map(name=>room.root.getObjectByName(name));
for(const part of molten){
 assert.equal(part.userData.cameraFadeGroup,'molten-reservoir');
 assert.equal(part.material.uniforms.clock,molten[0].material.uniforms.clock);
}
assert.equal(molten[0].material.uniforms.grain.value,molten[1].material.uniforms.grain.value);
function budget(){
 let draws=0,triangles=0;
 room.root.traverseVisible(o=>{
  if(!o.isMesh)return;
  assert(!o.material.transmission);
  draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
 });
 assert(draws<=40&&triangles>135000&&triangles<170000,JSON.stringify({draws,triangles}));
 return {draws,triangles};
}
const dry=budget(),valve=b.coolingValves[0];
b.takeEvents();
assert(damageCoolingValve(b,valve,7));
assert.equal(valve.health,13);
assert.equal(room.update(b,p),0);
for(const v of b.coolingValves)assert(damageCoolingValve(b,v,20));
assert(!damageCoolingValve(b,valve,20));
const events=b.takeEvents();
assert.equal(events.filter(x=>x.type==='valveHit').length,5);
assert.equal(events.filter(x=>x.type==='coolingActivated').length,4);
assert.equal(room.update(b,p),4);
assert.equal(wetCount.value,4);
for(const [i,{x,z}] of b.coolingValves.entries()){
 const zone=wetZones.value[i];
 assert(zone.x===x&&zone.y===z&&zone.w>0);
}
for(const v of valves){
 assert(!v.getObjectByName('ValveIntact').visible);
 assert(v.getObjectByName('ValveBroken').visible);
 assert.equal(v.userData.cameraHull.length,3);
}
const wet=budget();
assert(watered([valve],{x:valve.x+4,z:valve.z},4.99));
assert(!watered([valve],{x:valve.x+4.01,z:valve.z},4.99));
assert(!watered([valve],p,5));
b.enemyTime=5;room.update(b,p);
assert.equal(molten[0].material.uniforms.clock.value,5);
assert(wetZones.value.every(field=>field.w===0));
b.enemyTime=0;
const fire=e.stats.moves[2],fx=createMonsterEffects('cinderWarden');
e.move=fire;e.state='windup';e.telegraph=2;e.elapsed=2.4;
fx.animate(e,2.4,1,.2,0);
assert(fx.root.getObjectByName('boiler_flame_cone').visible);
e.state='hurt';fx.animate(e,2.5,0,0,0);
assert(!fx.root.getObjectByName('boiler_breath_flow').visible);
assert(!fx.root.getObjectByName('boiler_flame_cone').visible);
const aura=e.stats.moves[3].aura;
e.activeAura={...aura};e.x=-.05;e.z=-2;
const hp=e.health;
b.player.effects.apply({type:'burn',duration:4,tickInterval:.5,amount:3},0);
updateCooling(b,p);
assert(!e.activeAura);assert.equal(e.nextAuraAt,30);
assert(!b.player.effects.has('burn'));assert.equal(e.health,hp);
e.x=p.x;e.z=p.z;
updateCooling(b,p);const after=e.health;
assert(after<hp);assert(e.effects.has('cooling'));assert(e.stun>=.3);
b.enemyTime=.199;updateCooling(b,p);assert.equal(e.health,after);
b.enemyTime=COOLING.tick;updateCooling(b,p);assert(e.health<after);
b.enemyTime=6;assert.equal(room.update(b,p),0);
b.reset('cinderWarden');assert.equal(room.update(b,p),0);
assert.deepEqual(budget(),dry);
room.hide();assert(sun.castShadow&&!room.root.visible&&!scene.userData.cameraBoundary);
console.log('Warden geometry, four valve states, damage, fire, interruptions and reset OK', {dry,wet});
