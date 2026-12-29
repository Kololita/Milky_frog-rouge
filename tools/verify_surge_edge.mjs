import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import config from '../vite.config.js';
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server']});
try{
 const p=await browser.newPage({viewport:{width:1152,height:690}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,700))});
 await p.route('**/src/main.js*',async route=>{
   const response=await route.fetch();
   await route.fulfill({response,body:await response.text()+'\nwindow.check={b:battle,player,targetLock,settings,orbit,arenaView,get charging(){return activeGesture?.name==="Charge"&&actions.CounterWave!==actions.Attack4},get loaded(){return loaded}};'});
 });
 await p.goto('http://127.0.0.1:'+config.server.port+'/?arena=surge&phase=3');
 await p.waitForFunction(()=>window.check?.loaded,null,{timeout:155000});
 await p.click('#equipment-start');
 await p.waitForFunction(()=>check.b.surge?.phase===3);
 const shot=async name=>p.screenshot({path:'output/surge-'+name+'.jpg',quality:85});
 await p.evaluate(()=>{
  const {b,player}=check,s=b.surge,e=b.enemy;
  b.player.invulnerableUntil=1e4;
  s.spray=null;s.next=s.nextHop=Infinity;
  Object.assign(e,{x:0,z:4,cores:2});
  const q={x:2.75,z:2};
  s.pool({x:1.35,z:-1.7},1.55);s.pool({x:2.7,z:-1.9},1.35);s.pool(q,5.25);s.water.stamp('arc',q,0,s.clock);
  s.water.stamp('ember',{x:-2.5,z:2},1.72,s.clock,2.5,91);
  s.start(b,e,player.position,'cleave');
 });
 await p.waitForFunction(()=>check.b.enemy.elapsed>.52);
 await shot('forks');
 await p.waitForFunction(()=>check.b.enemy.elapsed>.92);
 await shot('charged');
 await p.waitForFunction(()=>check.b.enemy.move?.echo);
 await shot('flank');
 await p.waitForFunction(()=>check.b.enemy.state==='recover');
 await p.evaluate(()=>{
  const {b,player}=check,s=b.surge;
  if(b.enemy.cores!==1)throw Error('wrong core count');
  s.start(b,b.enemy,player.position,'rail');
 });
 await p.waitForFunction(()=>check.b.enemy.move?.echo);
 await shot('return');
 await p.waitForFunction(()=>check.b.enemy.state==='recover');
 assert.equal(await p.evaluate(()=>check.b.enemy.cores),0);
 await p.keyboard.press('q');await p.keyboard.press('Shift',{delay:60});
 await p.evaluate(()=>{const {b}=check;b.surge.enter(b,2);b.surge.next=Infinity;b.surge.nextRain=Infinity;const e=b.enemies[1];b.surge.water.stamp('water',e,2.5,b.enemyTime);b.surge.water.stamp('arc',e,0,b.enemyTime)});
 await p.waitForFunction(()=>check.b.enemies[1]?.cores===2);
 await shot('duo');
 const locked=()=>p.evaluate(()=>check.targetLock.target?.id??null);
 if(await locked()===null)await p.keyboard.press('q');
 await p.keyboard.press('q');assert.equal(await locked(),null);
 await p.evaluate(()=>{
   const input=document.querySelector('[data-setting="manualLock"]');
   input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));
   if(!check.settings.values.manualLock)throw Error('lock setting not applied');
 });
 await p.keyboard.press('q');
 const first=await locked();assert.notEqual(first,null);
 await p.keyboard.press('q');assert.equal(await locked(),1-first);
 await p.keyboard.down('q');await p.waitForFunction(()=>!check.targetLock.target,null,{timeout:3000});
 await p.keyboard.up('q');assert.equal(await locked(),null);
 await p.evaluate(()=>{
   const {player,orbit,b}=check;
   player.position.set(0,0,10);orbit.yaw=Math.PI;
   b.surge.next=Infinity;
 });
 await p.waitForTimeout(550);await shot('rim');
 assert(await p.evaluate(()=>!check.arenaView.basin.root.children.some(g=>g.isGroup&&g.visible&&g.position.z>12)));
 await p.evaluate(()=>{
   const {b}=check;
   b.player.counterReady=true;b.player.counterUntil=b.time+10;
 });
 await p.mouse.move(570,380);await p.mouse.down();
 await p.waitForFunction(()=>check.charging,null,{timeout:2500});
 await p.mouse.up();
 await p.waitForFunction(()=>check.b.waves.length>0,null,{timeout:5000});
 assert.equal(await p.evaluate(()=>check.b.waves[0].damage),30);
 assert.deepEqual(errors,[]);console.log('Edge: phase 3, cleave, rail, two cores, phase 2 absorption and shaders passed');
}finally{await browser.close()}
