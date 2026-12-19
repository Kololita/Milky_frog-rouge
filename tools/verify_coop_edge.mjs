import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
// npm run dev -- --port 5225 --strictPort + npm run lan. No hooks in shipped code.
import {mkdirSync} from 'node:fs';
mkdirSync('output',{recursive:true});
const browsers=[];
const guestService=process.env.NAIWA_DISCOVERY?await (await import('../desktop/lan-host.mjs')).startLanHost(0,'http://127.0.0.1:5225'):null;
const launch=i=>chromium.launch({channel:'msedge',headless:true,args:[...(i&&process.env.NAIWA_SOFT_GUEST?['--use-angle=swiftshader']:[]),'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--no-proxy-server']});
const errors=[],pages=[];
async function boot(i){
 const browser=await launch(i);browsers.push(browser);
 const page=await browser.newPage({viewport:{width:1200,height:790},reducedMotion:'reduce'});pages[i]=page;
 page.setDefaultTimeout(50000);
 page.on('pageerror',e=>{if(errors.length<5)console.log('ERROR',i,e.stack);errors.push(e.message)});
 page.on('console',m=>{if(m.type()==='error')console.log('console error',i,m.text().slice(0,225))});
 if(i&&guestService)await page.addInitScript(port=>{window.naiwaWindow={startLan:async()=>port};},guestService.port);
 if(i)await page.addInitScript(()=>{
  const pad=window.testPad={id:'Guest Xbox',mapping:'standard',connected:true,index:0,
   axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[pad]:[]});
  window.tapPad=async i=>{
   for(const pressed of [true,false]){
    if(i>=0)Object.assign(pad.buttons[i],{value:+pressed,pressed});
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))));
   }
  };
 });
 if(process.env.NAIWA_LOW)await page.addInitScript(()=>{
  localStorage.setItem('milk-heroes-settings',JSON.stringify({lightingQuality:'low',shadowQuality:'off',reflectionQuality:'low',postQuality:'off',waterQuality:'low',fps:'30'}));
 });
 await page.addInitScript(()=>{
  const Original=WebSocket;
  window.WebSocket=class extends Original{constructor(...args){super(...args);if(this.url.endsWith('/coop'))window.lanSocket=this;}};
 });
 await page.route('**/src/main.js*',async route=>{
 const response=await route.fetch();let body=await response.text();
 // Optional CPU-only flow pass for machines unable to prewarm two WebGL games.
 if(process.env.NAIWA_LOGIC||process.env.NAIWA_COLD){
  const start=body.indexOf('await warmScene(renderer,scene'),end=body.indexOf('wardrobe=createWardrobe',start);
  assert(start>0&&end>start);
  body=body.slice(0,start)+"cameraOcclusion.clear();playerEffects.clear();battle.reset('practice');waveView.update(battle);mixer.stopAllAction();bodyBlend.reset();currentAction=undefined;switchAction('Idle');mixer.update(0);"+body.slice(end);
  if(process.env.NAIWA_LOGIC)body=body.replace('renderer.setPixelRatio(Math.min','renderer.render=()=>{};renderer.setPixelRatio(Math.min');
 }
 if(process.env.NAIWA_REJOIN&&!process.env.NAIWA_LOGIC){
  body=body.replace('  runGame?.tick(battle);',`  if(!window.waveFrame&&battle.coop?.visuals?.waves[0]?.travel>.95){
   window.waveFrame=renderer.domElement.toDataURL('image/jpeg',.85);
  }
  runGame?.tick(battle);`);
 }
 await route.fulfill({response,body:body.replace('runStart.open(seed);','runStart.open("100000000");')+'\nwindow.qa=()=>({scene,battle,player,journey,runGame,coop,companion,jumpEvents,victoryScene,run:runGame.run});'});
 });
 await page.goto('http://127.0.0.1:5225/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.qa&&!document.querySelector('#home-coop').disabled,null,{timeout:145000});
 console.log('ready',i);
 await page.click('#home-coop');
}
const both=fn=>Promise.all(pages.map(fn)),pause=ms=>new Promise(r=>setTimeout(r,ms));
const state=p=>p.evaluate(()=>{const {battle:b,run,journey:j,coop}=qa();return {state:run?.status,room:run?.selected?.id,mode:b.mode,role:b.professionId,stage:j.state?.type,life:b.player.health,hp:b.enemies.map(e=>e.health),aim:b.enemy.aggro?.id??b.enemy.aim,peer:b.coop?.peer?.x,blocked:coop.paused,dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.id)}});
async function approach(p){
 await p.keyboard.down('w');
 await p.waitForFunction(()=>qa().journey.state?.player.position.z<1.45,null,{timeout:8000});
 await p.keyboard.up('w');
 if(p===pages[1])await p.evaluate(()=>tapPad(2));else await p.keyboard.press('e');
}
async function waitAtRoom(a,b,selector){
 await both(p=>p.waitForFunction(()=>qa().journey.state?.interact instanceof Function&&!qa().coop.paused));
 await b.keyboard.press('e');await approach(a);await pause(400);
 assert.equal(await a.locator(selector).isVisible(),false);
 assert(await a.evaluate(()=>qa().journey.state.committed));
 assert(await b.evaluate(()=>qa().journey.state.player.position.z>3));
 await b.waitForFunction(()=>qa().journey.scene.getObjectByName('duo-partner')?.position.z<1.8&&qa().journey.scene.getObjectByName('duo-partner')?.visible,null,{timeout:5000});
 await approach(b);await both(p=>p.waitForSelector(selector,{timeout:6000}));
}
async function collect(p){
 await p.locator('#loot-choices button').first().click({timeout:8000});
 await p.click('#loot-confirm');
}
const boonPad=(p,index)=>p.evaluate(i=>{
 const {player,coop}=qa();
 player.position.set((i-1)*4.34+coop.side*.56,0,.55);
},index);
const stand=(p,index)=>p.evaluate(i=>{
 const {journey,player}=qa();
 const gates=journey.scene.children.filter(o=>o.visible&&o.name==='路线传送门');
 if(i<0)player.position.set(0,0,2);
 else{player.position.copy(gates[i].position);player.position.x+=qa().coop.side*.57;}
},index);
const full=p=>p.waitForFunction(()=>qa().coop.route.state?.fill===1,null,{timeout:18000});
const waitMap=()=>both(p=>p.waitForFunction(()=>qa().run?.status==='map'&&qa().journey.state?.type==='exit'&&!qa().coop.paused,null,{timeout:8000}));
try{
 // Avoid overlapping two shader compilation passes on low-memory GPUs.
 await boot(0);await boot(1);
 const [a,b]=pages;
 const tabId=await both(p=>p.evaluate(()=>performance.timeOrigin));
 const home=async()=>{await both(p=>p.waitForFunction(()=>!qa().coop.active&&!qa().run&&!document.querySelector('dialog[open]')&&!document.querySelector('#home-screen').hidden));
  assert.deepEqual(await both(p=>p.evaluate(()=>performance.timeOrigin)),tabId);
 };
 const rejoin=async()=>{
  await both(p=>p.click('#home-coop'));
  await a.click('#duo-host');
  await a.waitForSelector('#duo-links input');
  await b.fill('#duo-code',(await a.innerText('#duo-room-code')).slice(-6));
  await b.click('#duo-join');
  await both(p=>p.waitForSelector('#duo-begin:enabled'));
 };
 if(process.env.NAIWA_REJOIN){
  await a.click('#duo-host');
  await a.waitForSelector('#duo-direct');
  const invitation=await a.inputValue('#duo-direct');
  const url=await a.inputValue('#duo-links input');
  const join=async raw=>{
   await b.fill('#duo-code',raw);await b.click('#duo-join');
   await both(p=>p.waitForSelector('#duo-begin:enabled',{timeout:12000}));
  };
  const exit=async p=>{
   await p.keyboard.press('Escape');
   await p.click('#return-home',{timeout:6000});
   await home();
  };
  await join(invitation);
  assert(await a.isHidden('#duo-back'));
  await exit(a);
  await both(p=>p.click('#home-coop'));
  await a.click('#duo-recover');
  await a.waitForSelector('#duo-links input');
  assert.equal(await a.inputValue('#duo-links input'),url);
  await join(url);
  await both(p=>p.selectOption('#duo-mode','raider'));
  await both(p=>p.click('#duo-begin'));
  await a.waitForSelector('#equipment-start');
  await a.keyboard.press('Escape');await a.waitForSelector('#settings-dialog[open]',{timeout:4000});
  await a.keyboard.press('Escape');await a.click('#equipment-start');
  await a.waitForSelector('#duo-wait[open]');
  await a.keyboard.press('Escape');await a.waitForSelector('#settings-dialog[open]',{timeout:4000});
  await a.keyboard.press('Escape');
  await b.click('#equipment-start');
  await both(p=>p.waitForFunction(()=>qa().battle.coop?.peer&&!qa().coop.paused));
  console.log('Esc settings at lobby, loadout, wait; same invite and direct join OK');
  await both(p=>p.evaluate(()=>{
   const {battle,scene}=qa();battle.player.health=999;
   const fx=scene.getObjectByName('duo-effects');
   const orb=fx.getObjectByName('气功光球'),wind=fx.getObjectByName('拳风风场');
   const trace=window.fxTrace={charge:false,trail:false,wind:false};
   const frame=()=>{
    if(!battle.coop)return;
    if(orb.visible&&fx.visible&&orb.children[0].count>0){
     const attr=orb.children[0].geometry.getAttribute('flight');
     if(attr.getY(0)>0)trace.trail=true;
     else if(battle.coop.peer.charge!=null)trace.charge=true;
    }
    if(wind.visible&&fx.visible)trace.wind=true;
    requestAnimationFrame(frame);
   };frame();
  }));
  await both(p=>p.evaluate(()=>{
   const b=qa().battle;
   b.counterCharge={start:b.time-.2,scale:5};
  }));
  await both(p=>p.waitForFunction(()=>fxTrace.charge,null,{timeout:9000}));
  await both(p=>p.evaluate(()=>{
   const {battle:b,player}=qa();
   b.counterCharge=null;
   const pose={x:player.position.x,z:player.position.z,height:0,heading:qa().coop.side*Math.PI/2};
   b.launchWave(pose);b.emit('windShot',{...pose,range:3,hand:1});
  }));
  await both(p=>p.waitForFunction(()=>fxTrace.trail&&fxTrace.wind,null,{timeout:9000}));
  await both(p=>p.waitForFunction(()=>!qa().scene.getObjectByName('duo-effects').getObjectByName('气功光球').visible));
  if(!process.env.NAIWA_LOGIC){
   const {writeFileSync}=await import('node:fs');
   await both(async(p,i)=>{
    const image=await p.evaluate(()=>window.waveFrame);
    assert(image?.length>1000);writeFileSync('output/wave-'+i+'.jpg',Buffer.from(image.split(',')[1],'base64'));
   });
  }
  console.log('Both charge sprites, projectile trails, wind ribbons and cleanup OK');
  await a.reload({waitUntil:'domcontentloaded'});
  await b.waitForSelector('#duo-wait[open]');
  await a.click('#home-coop');await a.click('#duo-recover');
  await both(p=>p.waitForSelector('#duo-begin:enabled',{timeout:10000}));
  assert(await b.evaluate(()=>!qa().run&&!qa().battle.coop&&!document.querySelector('#home-screen').hidden));
  await both(p=>p.selectOption('#duo-mode',''));
  await both(p=>p.click('#duo-begin'));
  await both(p=>p.waitForSelector('#run-class-back',{state:'hidden'}));
  await b.keyboard.press('Escape');await b.click('#return-home',{timeout:6000});
  await both(p=>p.waitForFunction(()=>!qa().coop.inRoom&&!document.querySelector('#home-screen').hidden));
  console.log('Host tab reload, paired lobby recovery and Esc in class selection OK');
 }else{
 const progress=p=>p.evaluate(()=>{const {run:r}=qa();return [r.path,r.map.seed,r.ascension,r.startingUltimate,r.gold,r.inventory,r.talents,r.selected?.id];});
 await a.selectOption('#duo-rank','2');await a.click('#duo-host');
 await a.waitForSelector('#duo-room-code');
 console.log(await a.innerText('#duo-room-code'));
 await b.fill('#duo-code',(await a.innerText('#duo-room-code')).slice(-6));
 await b.evaluate(()=>tapPad(0));
 await b.waitForSelector('#duo-begin:enabled');
 await b.selectOption('#duo-choice','4');
 await a.waitForSelector('#duo-begin:disabled');
 assert(await b.isDisabled('#duo-begin'));
 await a.screenshot({path:'output/difficulty.jpg'});
 await b.selectOption('#duo-choice','2');await a.click('#duo-begin');
 await pause(450);assert(await a.isVisible('#duo-lobby'));
 await b.click('#duo-begin');
 await both(async(p,i)=>{
  await p.locator('#run-class-roster button').nth(i).click();
  await p.click('#run-class-detail-confirm');await p.fill('#look-nickname',i?'小雨':'大山');
 });
 await a.click('#wardrobe-save');await a.waitForSelector('#duo-wait[open]');
 assert(!await a.evaluate(()=>qa().journey.state));
 await b.click('#wardrobe-save');
 await both(p=>p.waitForFunction(()=>qa().journey.state?.type==='boon'&&qa().journey.scene.getObjectByName('duo-partner')?.visible));
 await a.screenshot({path:'output/offering.jpg'});
 await boonPad(a,1);await boonPad(b,2);
 await both(full);
 await both(p=>p.waitForFunction(()=>qa().coop.route.state?.peer?.fill===1));
 assert((await both(state)).every(s=>s.stage==='boon'&&!s.state));
 await a.screenshot({path:'output/boon-split.jpg'});
 await b.evaluate(()=>qa().player.position.set(0,0,4));
 await a.waitForFunction(()=>qa().coop.route.state.peer.fill===0);
 assert(await a.evaluate(()=>qa().coop.route.state.fill===1));
 await b.evaluate(()=>{testPad.axes[1]=-1;});
 await b.waitForFunction(()=>qa().player.position.z<.75);
 await b.evaluate(()=>{testPad.axes[1]=0;});
 await a.waitForFunction(()=>qa().coop.route.state?.peer?.fill>.5);
 await a.screenshot({path:'output/boon-together.jpg'});
 await both(p=>p.waitForSelector('#loot-dialog[open]'));
 assert.deepEqual(await both(p=>p.evaluate(()=>qa().run.startingBoonId)),['spoils','spoils']);
 const gifts=await both(p=>p.evaluate(()=>qa().run.lootChoices));
 assert(gifts[0].length===3&&gifts[1].length===3&&!gifts[0].some(x=>gifts[1].includes(x)));
 await collect(a);
 await a.waitForSelector('#duo-wait[open]');
 await collect(b);
 console.log('Shared boon, independent halves, private equipment OK');
 await waitMap();
 assert.deepEqual(await both(p=>p.evaluate(()=>qa().run.ascension)),[2,2]);
 console.log('difficulty, outfit, boon and partner OK');
 console.log('boon',await both(state));
 await b.evaluate(()=>tapPad(14));await b.waitForSelector('#duo-card[open]');
 await b.evaluate(()=>tapPad(1));await b.waitForSelector('#duo-card',{state:'hidden'});
 console.log('Gamepad join, boon and teammate card OK');
 await stand(a,0);await stand(b,1);
 await both(full);
 await both(p=>p.waitForFunction(()=>qa().coop.route.state?.peer?.fill===1));
 assert((await both(state)).every(x=>x.state==='map'));
 assert(await a.evaluate(()=>qa().journey.scene.getObjectByName('duo-partner')?.visible));
 await a.screenshot({path:'output/route-live.jpg'});
 await stand(b,-1);
 await a.waitForFunction(()=>qa().coop.route.state.peer.fill===0);
 assert(await a.evaluate(()=>qa().coop.route.state.fill===1));
 await a.keyboard.press('e');await stand(b,0);
 await a.waitForFunction(()=>qa().coop.route.state?.peer?.fill>.18);
 await a.screenshot({path:'output/half-circle.jpg'});
 console.log('separate doors, walking out, live meters OK');
 await both(p=>p.waitForSelector('#equipment-dialog[open]'));
 await a.click('#equipment-start');await pause(450);
 assert.equal((await state(a)).state,'preparing');
 await b.click('#equipment-start');
 await both(p=>p.waitForFunction(()=>qa().battle.coop?.peer));
 const before=await both(progress);
 await b.keyboard.press('Escape');await b.click('#return-home',{timeout:5000});
 await home();
 assert((await both(p=>p.evaluate(()=>!localStorage.getItem('milk-heroes-run-v1')))).every(Boolean));
 await rejoin();
 await both(p=>p.waitForSelector('#duo-resume:visible',{timeout:5000}));
 await a.click('#duo-resume');await b.waitForSelector('#duo-begin:disabled');
 await b.click('#duo-resume');await a.click('#duo-begin');
 assert(await a.isVisible('#duo-lobby'));await b.click('#duo-begin');
 await both(p=>p.waitForSelector('#equipment-dialog[open]',{timeout:6500}));
 assert.deepEqual(await both(progress),before);
 await both(p=>p.click('#equipment-start'));
 await both(p=>p.waitForFunction(()=>qa().battle.coop?.peer&&!qa().coop.paused));
 console.log('Guest exit, no reload, same two saves, joint restart OK');
 console.log('fight',await both(state));
 await both(p=>p.waitForSelector('.duo-aggro:not([hidden])',{timeout:30000}));
 const labels=await both(p=>p.evaluate(()=>[...document.querySelectorAll('.duo-aggro:not([hidden])')].map(n=>n.textContent)));
 console.log('THREAT',labels);
 await both(p=>p.waitForFunction(()=>/\d+ FPS.*\d+ ms/.test(document.querySelector('.duo-stats').textContent)));
 console.log('Rendered frames and RTT',await both(p=>p.innerText('.duo-stats')));
 assert(labels.every(l=>l.length&&l.every(s=>['你','队友'].includes(s))));
 await a.screenshot({path:'output/threat.jpg'});
 const timers=p=>p.evaluate(()=>[qa().battle.time,qa().battle.enemyTime,qa().battle.player.health]);
 await a.keyboard.press('Escape');await a.waitForSelector('#settings-dialog[open]');
 await b.waitForFunction(()=>document.querySelector('#duo-hud small').textContent.includes('Esc'));
 assert((await both(state)).every(s=>!s.blocked));
 const single=await timers(a);await pause(230);assert((await timers(a))[0]>single[0]);
 await b.keyboard.press('Escape');
 await both(p=>p.waitForFunction(()=>qa().coop.paused&&document.querySelector('#settings-dialog .eyebrow').textContent.includes('双人已暂停')));
 await pause(150);const frozen=await both(timers);await pause(550);assert.deepEqual(await both(timers),frozen);
 await a.screenshot({path:'output/shared-pause.jpg'});
 await a.keyboard.press('Escape');await both(p=>p.waitForFunction(()=>!qa().coop.paused));
 await pause(200);assert((await both(timers)).every((t,i)=>t[0]>frozen[i][0]));
 assert(await b.isVisible('#settings-dialog'));
 await b.keyboard.press('Escape');await b.waitForSelector('#settings-dialog',{state:'hidden'});
 console.log('ESC OK: one continues, both frozen, host resumes while guest menu stays open');
 await b.evaluate(()=>{testPad.axes[1]=-1;});await pause(600);
 await b.evaluate(()=>{testPad.axes[1]=0;testPad.connected=false;});
 await b.waitForSelector('#settings-dialog[open]');await a.waitForSelector('#duo-wait[open]');
 assert((await both(state)).every(s=>s.blocked));
 await b.evaluate(async()=>{testPad.connected=true;await tapPad(-1);await tapPad(1);});
 await both(p=>p.waitForFunction(()=>!qa().coop.paused));
 console.log('Gamepad disconnect paused both and resumed OK');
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
 const offers=await both(p=>p.evaluate(()=>qa().run.lootChoices));
 console.log('loot',offers);assert(!offers[0].some(id=>offers[1].includes(id)));
 await a.evaluate(()=>qa().runGame.openAftermath());
 await collect(a);
 await a.waitForSelector('#duo-wait[open]',{timeout:5500});
 assert.equal(await a.evaluate(()=>qa().run.aftermath.stage),'opened');
 const exit=p=>p.evaluate(()=>{const {runGame,run}=qa();runGame.leaveAftermath(run.available().find(n=>n.type==='event'));if(document.querySelector('#reward-leave-dialog').open)document.querySelector('#reward-leave-confirm').click();});
 await exit(b);
 await a.waitForFunction(()=>qa().run.aftermath.stage==='claimed');
 await both(p=>p.evaluate(()=>{
  const {victoryScene,run,player}=qa();
  const i=run.available().slice().sort((a,b)=>a.x-b.x).findIndex(n=>n.type==='event');
  const gate=victoryScene.root.children.filter(o=>o.visible&&o.name==='路线传送门')[i];
  player.position.copy(gate.position);
 }));
 await both(p=>p.waitForFunction(()=>qa().journey.state?.type==='event',null,{timeout:18000}));
 console.log('independent claim/skip and joint exit OK');
 const ids=await both(p=>p.evaluate(()=>qa().run.selected.eventId));console.log('events',ids);assert.equal(ids[0],ids[1]);
 await a.click('#duo-hud');await a.waitForSelector('#duo-card[open]');console.log(await a.innerText('#duo-details'));
 await a.screenshot({path:'output/card.jpg'});
 await a.click('#duo-card-close');
 await waitAtRoom(a,b,'#run-event-dialog[open]');
 for(const [i,p] of pages.entries()){
  await p.locator('#run-event-dialog .run-event-options button').nth(i).click();
  await p.click('#run-event-dialog .run-event-confirm');
  if(!i){await p.waitForSelector('#duo-wait[open]');assert.equal((await state(p)).state,'event');}
 }
 await waitMap();
 const plans=await both(p=>p.evaluate(()=>[qa().run.talents.oath??0,qa().battle.player.potions]));
 assert.deepEqual(plans,[[1,8],[0,7]]);console.log('independent oath',plans);
 for(const [type,selector,leave] of [['shop','.run-room-dialog[open]','.run-shop-header button'],['rest','#rest-screen:visible','#rest-leave']]){
  await both(p=>p.evaluate(type=>qa().runGame.jump({type}),type));
  await waitAtRoom(a,b,selector);
  await b.click(leave);await b.waitForSelector('#duo-wait[open]',{timeout:4000});
  assert.equal((await state(b)).state,type);await a.click(leave);
  await waitMap();console.log(type,'joint entrance and exit OK');
 }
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
  await approach(p);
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
  if(encounter==='samurai')await both(p=>p.evaluate(()=>{const {run}=qa();run.layer=run.map.rows.length;}));
  await a.evaluate(()=>{const {battle:b}=qa();b.enemy.field=null;b.enemy.health=0;b.enemy.state='dead';});
  await both(p=>p.waitForFunction(()=>qa().run.status!=='battle',null,{timeout:10000}));
  if(encounter==='stonekeeper'){
   await both(p=>p.evaluate(()=>qa().runGame.openAftermath()));
   await both(collect);
   await collect(b);
   await b.waitForSelector('#duo-wait[open]',{timeout:6000});
   assert.equal(await a.evaluate(()=>qa().run.talentChoices.length),2);
   await collect(a);
   await both(p=>p.waitForFunction(()=>qa().run.aftermath?.stage==='claimed',null,{timeout:6000}));
   console.log('elite equipment and talent settlement OK');
  }
  if(encounter==='cinderWarden'||encounter==='scythemoth'){
   // Resolve the skipped elite loot before the next debug jump, just like a normal exit.
   await both(p=>p.evaluate(()=>{
    qa().runGame.leaveAftermath();document.querySelector('#reward-leave-confirm').click();
   }));
   await both(p=>p.waitForFunction(()=>qa().run.aftermath?.stage==='claimed'));
   await both(p=>p.evaluate(()=>qa().runGame.leaveAftermath()));
   await waitMap();
   assert.deepEqual(await both(p=>p.evaluate(()=>qa().run.talentChoices.length)),[0,0]);
  }
  if(encounter==='samurai'){
   await a.evaluate(()=>qa().runGame.openAftermath());
   await a.waitForSelector('#duo-wait[open]',{timeout:6000});
   assert.equal(await b.evaluate(()=>qa().run.aftermath.kind),'trophy');
   await b.evaluate(()=>qa().runGame.openAftermath());
   await both(p=>p.waitForFunction(()=>qa().run.status==='won',null,{timeout:6000}));
   console.log('joint trophy OK');
  }
 }
 const code=await a.locator('#duo-room-code').textContent();
 async function rematch(){
  await a.click('#run-result-next');await a.waitForSelector('#duo-wait[open]');
  await b.click('#run-result-next');
  await both(p=>p.waitForSelector('#duo-begin:enabled'));
  for(const p of pages)assert.equal(await p.locator('#duo-room-code').textContent(),code);
 }
 await rematch();
 for(const mode of ['raider','samurai']){
  await a.selectOption('#duo-mode',mode);
  await b.waitForSelector('#duo-begin:disabled');
  await b.selectOption('#duo-mode',mode);
  await both(p=>p.click('#duo-begin'));
  await a.click('#equipment-start');await a.waitForSelector('#duo-wait[open]');
  await b.click('#equipment-start');
  await both(p=>p.waitForFunction(()=>qa().battle.coop?.peer&&!qa().coop.paused));
  assert.deepEqual(await both(p=>p.evaluate(()=>qa().battle.ascension)),[2,2]);
  assert((await both(state)).every(s=>s.mode===mode));
  if(mode==='raider'){
   await both(p=>p.keyboard.press('Escape'));
   await both(p=>p.waitForFunction(()=>qa().coop.paused));
   await b.keyboard.press('Escape');
   await both(p=>p.waitForFunction(()=>!qa().coop.paused));
   await a.keyboard.press('Escape');
   console.log('Arena pause and guest resume OK');
  }
  if(mode==='raider')await both(p=>p.evaluate(()=>{qa().battle.player.health=0;}));
  else await a.evaluate(()=>{qa().battle.enemy.health=0;qa().battle.enemy.state='dead';});
  await both(p=>p.waitForSelector('#run-result[open]'));
  for(const p of pages)assert.equal(await p.innerText('#run-result-title'),mode==='raider'?'双人挑战失败':'双人挑战成功');
  await rematch();
  console.log('arena',mode,'return to same lobby OK');
 }
 await both(p=>p.selectOption('#duo-mode',''));
 await both(p=>p.click('#duo-begin'));
 await both(async p=>{
  await p.locator('#run-class-roster button').first().click();
  await p.click('#run-class-detail-confirm');await p.click('#wardrobe-save');
  await p.waitForFunction(()=>qa().journey.state?.type==='boon');
  await boonPad(p,2);
 });
 await waitMap();await both(p=>stand(p,0));
 await both(p=>p.click('#equipment-start'));
 await both(p=>p.waitForFunction(()=>qa().battle.coop?.peer&&!qa().coop.paused));
 await both(p=>p.evaluate(()=>{qa().battle.player.health=0;}));
 await both(p=>p.waitForSelector('#run-result[open]'));
 for(const p of pages)assert.equal(await p.innerText('#run-result-title'),'远征失败');
 await rematch();
 assert((await both(p=>p.evaluate(()=>JSON.parse(localStorage.getItem('milk-heroes-duo-v1')).length===0))).every(Boolean));
 await a.keyboard.press('Escape');await a.click('#return-home');await home();await rejoin();
 assert((await both(p=>p.isHidden('#duo-resume'))).every(Boolean));
 await b.keyboard.press('Escape');await b.click('#return-home');await home();
 console.log('expedition defeat cleared both saves, same room, no reload and rejoin OK');
 }
 assert.deepEqual(errors,[]);
 console.log('EDGE COOP OK');
} catch(e){console.log('FAIL',e.stack);process.exitCode=1;
 for(const [i,p] of pages.entries())if(p){console.log(await state(p).catch(()=>null));await p.screenshot({path:'output/fail'+i+'.jpg'}).catch(()=>{});}
}finally{await Promise.all(browsers.map(browser=>browser.close()));guestService?.close();}
