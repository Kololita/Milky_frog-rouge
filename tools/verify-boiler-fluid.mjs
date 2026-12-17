import assert from 'node:assert/strict';
import * as T from 'three';
import {createFluid,SIZE,bedMap} from '../src/boiler-fluid.js';
import {createSteam} from '../src/boiler-fire.js';
import {createCoolingState} from '../src/cooling.js';

const bed=bedMap();
const at=(x,z)=>bed[Math.floor((z+12)*SIZE/24)*SIZE+Math.floor((x+12)*SIZE/24)];
assert.equal(at(-7,3),255);
assert.equal(at(2,-6),255);
assert.equal(at(0,3),128);
assert.equal(at(4,2),128);
assert.equal(at(6,1),0);
const zone=createCoolingState('cinderWarden');
Object.assign(zone[0],{brokenAt:0,until:5,health:0});

// Test scheduling and the actual uploaded source. The Edge suite also
// samples the GPU result after multiple seconds of simulated drainage.
for(const fps of [30,60,120,144]){
 const fluid=createFluid(),initial={},actor={x:-5,z:-3,height:0};
 let target=initial,passes=0,src;
 const r={autoClear:true,extensions:{has:()=>true},
  getRenderTarget:()=>target,setRenderTarget:t=>target=t,
  getClearColor:t=>t,getClearAlpha:()=>1,setClearColor(){},clear(){},
  render(scene){
   const uniforms=scene.children[0].material.uniforms;
   assert.notEqual(uniforms.field.value,target.texture);
   src=uniforms.source.value.image.data;
   assert.equal(target.width,SIZE);
   passes++;
  }};
 fluid.connect(r);
 fluid.advance(0,createCoolingState('cinderWarden'),actor);
 assert.equal(passes,0);
 for(let i=0;i<=fps;i++){
  fluid.advance(i/fps,zone,actor);
  if(i===0)assert(!src.some(Boolean));
  assert.equal(target,initial);
  assert(r.autoClear);
 }
 assert.equal(passes,62);
 assert(src.some((v,i)=>i%2===0&&v>0));
 fluid.advance(1,zone,actor);
 assert.equal(passes,62);
 actor.dodgeName='Dodge';actor.x+=.26;
 fluid.advance(1.04,zone,actor);
 const hits=fluid.uniforms.impacts.value;
 assert(hits.some(h=>h.w===.52));
 actor.height=.56;
 fluid.advance(1.08,zone,actor);
 actor.height=0;actor.landed=true;
 fluid.advance(1.12,zone,actor);
 assert(hits.some(h=>h.w===1.15));
 const before=passes;
 fluid.advance(3,zone,actor);
 assert(passes-before<=6);
 fluid.advance(10,zone,actor);
 assert.equal(fluid.uniforms.live.value,0);
 fluid.advance(0,[],actor);
 assert(hits.every(h=>h.z<0));
}

const root=new T.Group(),steam=createSteam(root);
const enemy={x:0,z:0,heading:Math.atan2(-6,-2)};
const mist=root.getObjectByName('quench-steam');
assert(steam.update(enemy,zone,1,true));
assert(mist.visible&&mist.count>0);
assert(!steam.update(enemy,zone,1.1,true),'Do not retrigger hiss each frame');
steam.update(enemy,zone,2,false);
assert(!mist.visible);
enemy.activeAura={};enemy.z=-2;enemy.x=-.2;
steam.update(enemy,zone,2.2,false);
enemy.activeAura=null;
assert(steam.update(enemy,zone,2.3,false));
assert(mist.visible);
steam.update(enemy,zone,0,false);
assert(!mist.visible);
console.log('Bed, 30 Hz stepping, dry shutdown, spray sources, dodge/slam and steam contacts verified');
