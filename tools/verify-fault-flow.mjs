import assert from 'node:assert/strict';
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
