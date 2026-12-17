import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
// npm run dev -- --port 5198 --strictPort + npm run lan. No hooks in shipped code.
import {mkdirSync} from 'node:fs';
mkdirSync('output',{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--no-proxy-server']});
const errors=[],pages=[];
async function boot(i){
 const page=await browser.newPage({viewport:{width:1200,height:790},reducedMotion:'reduce'});pages[i]=page;
 page.setDefaultTimeout(50000);
 page.on('pageerror',e=>{if(errors.length<5)console.log('ERROR',i,e.stack);errors.push(e.message)});
 page.on('console',m=>{if(m.type()==='error')console.log('console error',i,m.text().slice(0,225))});
 await page.addInitScript(()=>{
  const Original=WebSocket;
  window.WebSocket=class extends Original{constructor(...args){super(...args);if(this.url.endsWith('/coop'))window.lanSocket=this;}};
 });
 await page.route('**/src/main.js*',async route=>{
 const response=await route.fetch(),body=await response.text();
 await route.fulfill({response,body:body.replace('runStart.open(seed);','runStart.open("100000000");')+'\nwindow.qa=()=>({battle,player,journey,runGame,coop,companion,jumpEvents,run:runGame.run});'});
 });
 await page.goto('http://127.0.0.1:5198/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.qa&&!document.querySelector('#home-coop').disabled,null,{timeout:145000});
 console.log('ready',i);
 await page.click('#home-coop');
}
const both=fn=>Promise.all(pages.map(fn)),pause=ms=>new Promise(r=>setTimeout(r,ms));
const state=p=>p.evaluate(()=>{const {battle:b,run,journey:j,coop}=qa();return {state:run?.status,room:run?.selected?.id,mode:b.mode,role:b.professionId,stage:j.state?.type,life:b.player.health,hp:b.enemies.map(e=>e.health),aim:b.enemy.aggro?.id??b.enemy.aim,peer:b.coop?.peer?.x,blocked:coop.paused,dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.id)}});
try{
 await Promise.all([boot(0),boot(1)]);
 const [a,b]=pages;
 await a.selectOption('#duo-rank','2');await a.click('#duo-host');
 await a.waitForSelector('#duo-room-code');
 console.log(await a.innerText('#duo-room-code'));
 await b.fill('#duo-code',(await a.innerText('#duo-room-code')).slice(-6));
 await b.click('#duo-join');await a.click('#duo-begin');
 await both(async(p,i)=>{
 await p.locator('#run-class-roster button').nth(i).click();
 await p.click('#run-class-detail-confirm');await p.fill('#look-nickname',i?'小雨':'大山');await p.click('#wardrobe-save');
 await p.waitForFunction(()=>qa().journey.state?.type==='boon');
 await p.evaluate(i=>{const j=qa().journey.state;j.choose(j.options[i?2:0]);},i);
 });
 console.log('boon',await both(state));
 await both(async(p,i)=>p.evaluate(i=>{const {journey,run}=qa();journey.state.go(run.available()[i]);},i));
 await pause(500);
 console.log('votes',await both(state));
 assert((await both(state)).every(x=>x.state==='map'));
 await a.screenshot({path:'output/vote.jpg'});
 await b.click('#duo-back');
 await b.evaluate(()=>qa().journey.state.go(qa().run.available()[0]));
 await both(p=>p.waitForSelector('#equipment-dialog[open]'));
 await a.click('#equipment-start');await pause(450);
 assert.equal((await state(a)).state,'preparing');
 await b.click('#equipment-start');
 await both(p=>p.waitForFunction(()=>qa().battle.coop?.peer));
 console.log('fight',await both(state));
 await b.keyboard.down('w');await pause(600);await b.keyboard.up('w');
 await pause(1500);
 await a.screenshot({path:'output/host.jpg'});await b.screenshot({path:'output/guest.jpg'});
 console.log('fight2',await both(state));
 await b.evaluate(()=>window.lanSocket.close());
 await a.waitForSelector('#duo-wait[open]',{timeout:4500});
 await both(p=>p.waitForFunction(()=>!qa().coop.paused&&window.lanSocket.readyState===1,null,{timeout:7000}));
 console.log('rejoined after interruption');
 await b.evaluate(()=>{const {battle:b}=qa();for(const e of b.enemies)b.damageEnemy(e,99999,{label:'qa',impactLevel:0,origin:{x:0,z:0},source:'melee'});});
 await both(p=>p.waitForFunction(()=>qa().run.aftermath?.stage==='unopened',null,{timeout:7000}));
 console.log('cleared',await both(state));
 await both(p=>p.evaluate(()=>{const {runGame,run}=qa();runGame.leaveAftermath(run.available().find(n=>n.type==='event'));document.querySelector('#reward-leave-confirm').click();}));
 await both(p=>p.waitForFunction(()=>qa().journey.state?.type==='event',null,{timeout:7000}));
 const ids=await both(p=>p.evaluate(()=>qa().run.selected.eventId));console.log('events',ids);assert.equal(ids[0],ids[1]);
 await a.click('#duo-hud');await a.waitForSelector('#duo-card[open]');console.log(await a.innerText('#duo-details'));
 await a.screenshot({path:'output/card.jpg'});
 await a.click('#duo-card-close');
 await both(async(p,i)=>{
  await p.evaluate(()=>qa().journey.state.interact());
  await p.locator('#run-event-dialog .run-event-options button').nth(i).click();
  await p.click('#run-event-dialog .run-event-confirm');
 });
 const plans=await both(p=>p.evaluate(()=>[qa().run.talents.oath??0,qa().battle.player.potions]));
 assert.deepEqual(plans,[[1,8],[0,6]]);console.log('independent oath',plans);
 await both(p=>p.evaluate(async()=>{
  const {runGame,run,jumpEvents}=qa();
  const {resolveRunEvent}=await import('/src/run-events.js');
  const node=run.map.nodes.find(n=>n.id===run.path.at(-1));
  for(let i=0;i<200;i++){
   if(resolveRunEvent({eventId:'toll',eventSeed:i},1,{health:100,capacity:8,potions:6,gold:50},[],run).ambush){node.eventSeed=i;break;}
  }
  run.gold=50;
  runGame.jump({type:'event',eventIndex:jumpEvents.findIndex(e=>e.id==='toll')});
 }));
 await both(async(p,i)=>{
  await p.waitForFunction(()=>qa().run.status==='event'&&!qa().coop.paused);
  await p.evaluate(()=>qa().journey.state.interact());
  await p.locator('#run-event-dialog .run-event-options button').nth(i).click();
  await p.click('#run-event-dialog .run-event-confirm');
  await p.waitForSelector('#equipment-dialog[open]',{timeout:7000});
 });
 const ferry=await both(p=>p.evaluate(()=>[qa().run.selected.encounter,qa().run.gold,qa().run.eventPotionCapacity??0]));
 assert.equal(ferry[0][0],ferry[1][0]);assert.deepEqual(ferry.map(x=>x[2]),[1,0]);
 console.log('shared delivery fight, individual outcomes',ferry);
 await both(p=>p.click('#equipment-start'));
 await both(p=>p.waitForFunction(()=>qa().battle.coop?.peer&&!qa().coop.paused));
 await a.evaluate(()=>{for(const e of qa().battle.enemies){e.health=0;e.state='dead';}});
 await both(p=>p.waitForFunction(()=>qa().run.status!=='battle'));
 for(const encounter of ['stonekeeper','cinderWarden','scythemoth','samurai']){
  await both(p=>p.evaluate(encounter=>{
   const {battle,runGame}=qa();battle.player.health=battle.maxHealth;
   runGame.jump({type:encounter==='samurai'?'boss':'elite',encounter});
  },encounter));
  await both(p=>p.click('#equipment-start'));
  await both(p=>p.waitForFunction(()=>qa().battle.coop?.peer&&!qa().coop.paused));
  const initial=await both(state);
  assert(initial.every(x=>x.mode===encounter));
  assert.deepEqual(initial[0].hp,initial[1].hp);
  await a.evaluate(()=>{const {battle:b}=qa();b.enemy.health*=.27;});
  await both(p=>p.waitForFunction(()=>qa().battle.enemyTime>4&&qa().battle.enemy.health<qa().battle.enemy.maxHealth*.5,null,{timeout:40000}));
  console.log(encounter,await both(p=>p.evaluate(()=>{const {battle:b}=qa();return [b.enemy.state,b.enemy.phase,b.enemy.health,b.enemy.aggro?.id??b.enemy.aim]})));
  const visual=await b.evaluate(()=>{const e=qa().battle.enemy;return {state:e.state,duration:e.transitionDuration,zones:e.waterZones?.length};});
  if(encounter==='samurai'&&visual.state==='transition')assert(visual.duration>0);
  if(encounter==='cinderWarden')assert(visual.zones>0);
  await b.screenshot({path:'output/qa-'+encounter+'.jpg'});
  await a.evaluate(()=>{const {battle:b}=qa();b.enemy.field=null;b.enemy.health=0;b.enemy.state='dead';});
  await both(p=>p.waitForFunction(()=>qa().run.status!=='battle',null,{timeout:10000}));
 }
 assert.deepEqual(errors,[]);
 console.log('EDGE COOP OK');
} catch(e){console.log('FAIL',e.message);process.exitCode=1;
 for(const [i,p] of pages.entries())if(p){console.log(await state(p).catch(()=>null));await p.screenshot({path:'output/fail'+i+'.jpg'}).catch(()=>{});}
}finally{await browser.close()}
