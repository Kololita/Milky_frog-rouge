import assert from 'node:assert/strict';
import * as T from 'three';
import {createStonePlatform} from '../src/stone-platform.js';
import {stoneFissureSpan} from '../src/stone-terrace.js';
import {FaultBasin,STREAM_RATE,BANK_HEIGHT} from '../src/fault-flow.js';
for(const width of [.95,.09]){
 for(const fps of [30,60,144]){
  const basin=new FaultBasin();
  basin.connect(0,width,[0,4,4],6);
  for(let i=1;i<=fps*32;i++)basin.advance(i/fps);
  assert(Math.abs(basin.inputVolume-basin.outputVolume-basin.spillVolume-6*(basin.depth-.3))<1e-7);
  assert(Math.abs(basin.outflow+basin.spill-STREAM_RATE*3)<.001);
  assert.equal(basin.depth>BANK_HEIGHT,width<.1);
  assert.equal(basin.spillVolume>0,width<.1);
  if(width>.9)assert(basin.outflow>STREAM_RATE*2.9);
  console.log({width,fps,depth:basin.depth,discharge:basin.outflow,spill:basin.spill});
 }
}

// Sample the fork between the two old banks, including places that neither
// individual strip reached. Opening order must not leave dry islands.
const load=T.TextureLoader.prototype.load;
let terrace;
try{
 T.TextureLoader.prototype.load=()=>new T.Texture();
 terrace=createStonePlatform(new T.Scene()).userData;
}finally{T.TextureLoader.prototype.load=load;}
let samples=0;
for(const degrees of [15,30,45,60,75,90,120,150]){
 const angle=degrees*Math.PI/180,x=-2,z=2;
 for(const order of [[0,angle],[angle,0]]){
  terrace.clearFaults();
  assert(!terrace.hasWaterAt(x,z,0));
  for(const heading of order)terrace.openFault({...stoneFissureSpan(x,z,heading),heading,at:0});
  assert(!terrace.hasWaterAt(x,z,.1));
  terrace.update(18);
  assert(!terrace.hasWaterAt(x+6,z+5,18));
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
   const dx=i*.1,dz=j*.1;
   if(Math.hypot(dx,dx*Math.cos(angle)-dz*Math.sin(angle))>.94)continue;
   assert(terrace.hasWaterAt(x+dx,z+dz,18),JSON.stringify({degrees,order,dx,dz}));
   samples++;
  }
 }
}
console.log('Continuous wet junction, both cast orders:',samples);
