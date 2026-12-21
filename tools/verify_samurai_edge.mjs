// Run the two former gameFixture checks in the real renderer. No test API ships in the game.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright-core';
import {SAMURAI_STATS} from '../src/samurai.js';
import {healthScale} from '../src/ascension.js';
import {ENEMY_STATS} from '../src/battle-values.js';

const server=await createServer({server:{host:'127.0.0.1',strictPort:true,open:false},plugins:[{
 name:'samurai-check',enforce:'pre',
 transform(code,id){
  if(!id.endsWith('/src/main.js'))return;
  return code+`
  window.samuraiCheck={
   ready:()=>loaded,
   enter:mode=>enterArena(mode),
   snapshot:()=>[battle.mode,arenaView.reedField.root.visible,ground.visible,battle.enemy.health],
   transition(){
    const e=battle.enemy;
    e.health=e.maxHealth*.75;e.x=player.position.x;e.z=player.position.z+1.2;
    return new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(new Error('Lightning test stalled')),30000);
     const start=battle.time;let first,atEightTenths=false;
     function sample(){
      const hit=activeGesture?.name==='Hit';
      if(hit)first??=battle.time;
      if(hit&&battle.time-first>=.8)atEightTenths=true;
      if(first!=null&&!hit){clearTimeout(timer);return resolve({duration:battle.time-first,atEightTenths,phase:e.phase});}
      if(battle.time-start>5){clearTimeout(timer);return reject(new Error('Lightning did not trigger a Hit animation'));}
      requestAnimationFrame(sample);
     }
     sample();
    });
   }
  };`;
 }
}]});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server']});
 const page=await browser.newPage({viewport:{width:960,height:700}});
 const errors=[];page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
 await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.samuraiCheck?.ready(),null,{timeout:150000});
 const snapshot=()=>page.evaluate(()=>samuraiCheck.snapshot());
 await page.evaluate(()=>samuraiCheck.enter('samurai'));
 assert.deepEqual(await snapshot(),['samurai',true,false,SAMURAI_STATS.health*healthScale(0)]);
 const reaction=await page.evaluate(()=>samuraiCheck.transition());
 console.log('Transition hit',reaction);
 assert.equal(reaction.phase,2);
 assert(reaction.atEightTenths&&Math.abs(reaction.duration-1)<.1);
 await page.keyboard.press('Home');
 assert.deepEqual(await snapshot(),['samurai',true,false,SAMURAI_STATS.health*healthScale(0)]);
 await page.evaluate(()=>samuraiCheck.enter('practice'));
 assert.deepEqual(await snapshot(),['practice',false,true,ENEMY_STATS.health]);
 assert.deepEqual(errors,[]);
 console.log('SAMURAI_EDGE_VERIFIED: lightning hit animation, Home reset and arena switching');
}finally{await browser?.close();await server.close();}
