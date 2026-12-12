import assert from 'node:assert/strict';
import * as T from 'three';
import {createMonsterEffects} from '../src/monster-effects.js';
import {createEnemyProjectileView} from '../src/enemy-projectile-view.js';
import {createWaveView} from '../src/wave-view.js';
import {createWeatherEffects} from '../src/weather-effects.js';
import {ELEMENTAL_ULTIMATES as stats} from '../src/elemental-ultimates.js';

const scene=new T.Scene(),hand=new T.Object3D(),weather=createWeatherEffects(scene);
const root=scene.getObjectByName('weather-ultimate-effects');
hand.position.set(-1,1,0);scene.add(hand);
const target={x:2,z:0,bodyHeight:1.8,alive:true};
const chain={id:'electric',linkedAt:0,links:[target],stats:stats.electric};
const counts=[];
for(const time of [0,3,6,9]){
 weather.update(chain,time,[],hand);
 const arcs=root.children.find(m=>m.visible&&m.geometry?.attributes.arcStart);
 counts.push(arcs.count);
 assert.equal(arcs.material.blending,T.AdditiveBlending);
}
assert(counts.every((n,i)=>!i||n>counts[i-1]));
weather.update({id:'rain',x:1,z:3,start:10,stats:stats.rain},11,[],hand);
const rain=root.getObjectByName('rain-streaks-and-ripples');
assert(rain.visible&&rain.material.uniforms.radius.value===stats.rain.radius);
weather.update(null,12,[{type:'elementalLightning',x:0,z:0,height:1}],hand);
assert(!rain.visible&&root.children.some(m=>m.visible));
weather.update(null,12.5,[],hand);
assert(root.children.every(m=>!m.visible));
const shots=createEnemyProjectileView(scene),wave=createWaveView(scene);
const b={player:{health:20},time:1,enemyTime:1,waves:[],counterCharge:true,counterChargeStageProgress:1.2,
 enemyProjectiles:['shoot','shield-throw','firebolt'].map(motion=>({move:{motion},x:0,z:1,height:.8,radius:.2,travel:.2,heading:0,color:'#ffeebb'}))};
shots.update(b);wave.update(b,hand);
assert(b.counterOrbOrigin&&wave.root.visible);
assert.equal(shots.root.children[0].count,6);
b.counterCharge=false;b.enemyProjectiles.length=0;shots.update(b);wave.update(b,hand);
assert(!shots.root.visible&&!wave.root.visible&&!b.counterOrbOrigin);
const boss=createMonsterEffects('samurai'),mantis=createMonsterEffects('scythemoth');
scene.add(boss.root,mantis.root);
const state={state:'idle',health:1,groundLightning:{x:1,z:2,at:2}};
boss.animate(state,2);
const bolt=boss.root.getObjectByName('samurai_sky_lightning');
assert(bolt.visible);boss.animate(state,3);assert(!bolt.visible);
const model=new T.Group();
for(const side of ['L','R']){
 const bone=new T.Bone();bone.name='scythe_'+side+'_2';model.add(bone);
}
mantis.animate({state:'windup',move:{element:'electric'},elapsed:.3,telegraph:1},1,.3,0,0,model);
const arcs=mantis.root.children.find(m=>m.geometry?.attributes.arcStart);
assert(arcs.visible);mantis.animate(state,2,0,0,0,model);assert(!arcs.visible);
scene.traverse(o=>assert(!o.isLight));
console.log('Energy VFX verified');
