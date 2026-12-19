import assert from 'node:assert/strict';
import {arenaResolution} from '../src/arena-resolution.js';

const auto={adaptiveArena:true,resolution:'native',fps:'display'};
const meter=arenaResolution();
let time=0;
function simulate(mode,fps,n,settings=auto,height=1080){
  for(let i=0;i<n;i++){
    time+=1000/fps;
    const before=meter.scale;
    assert.equal(meter.sample(mode,time,settings,height),meter.scale!==before);
  }
  return meter.scale;
}
assert.equal(simulate('practice',10,100),1);
assert.equal(simulate('cinderWarden',60,120),1);
assert.equal(simulate('cinderWarden',12,6),1);
assert.equal(simulate('cinderWarden',12,18),.62);
assert.equal(simulate('cinderWarden',60,90),.62);
assert.equal(simulate('cinderWarden',12,40),.55);
assert.equal(simulate('practice',30,1),1);
assert.equal(simulate('samurai',30,180,{...auto,fps:'30'}),1);
assert.equal(simulate('scythemoth',15,120,{...auto,resolution:'1280x720'}),1);
assert.equal(simulate('stonekeeper',15,120,{...auto,adaptiveArena:false}),1);
assert.equal(simulate('stonekeeper',15,120,auto,720),.75);
assert.equal(simulate('stonekeeper',15,1,{...auto,adaptiveArena:false}),1);
assert.equal(simulate('duo-guest',60,60,auto,1800),810/1800);
assert.equal(simulate('duo-guest',12,70,auto,1800),480/1800);
assert(simulate('duo-guest',60,400,auto,1800)>480/1800);
assert.equal(simulate('duo-host',15,110,auto,1080),480/1080);
assert.equal(simulate('duo-host',10,120,{...auto,resolution:'1920x1080'}),1);
assert.equal(simulate('duo-guest',10,120,{...auto,adaptiveArena:false}),1);
assert.equal(simulate('duo-guest',30,120,{...auto,fps:'30'},720),1);
assert.equal(simulate('practice',30,1),1);
console.log('Adaptive resolution OK');
