// Start Vite first. A fresh browser profile isolates tutorial completion and game saves.
// Skip the walk to the second room and inject rare edge cases explicitly.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import config from '../vite.config.js';
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server','--disable-background-timer-throttling']});
const page=await browser.newPage({viewport:{width:1280,height:760},reducedMotion:'reduce'});
const errors=[];
page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,500));});
page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,360));});
page.setDefaultTimeout(24000);
const read=fn=>page.evaluate(fn),wait=ms=>page.waitForTimeout(ms);
const click=s=>page.click(s),key=k=>page.keyboard.press(k,{delay:85});
const cue=id=>page.waitForFunction(id=>document.querySelector('#run-guide:not([hidden])')?.dataset.hint===id,id);
const shot=id=>page.screenshot({path:'output/guide-'+id+'.jpg',quality:78});
const hit=(button='left')=>page.mouse.click(650,408,{button,delay:84});
const pause=async()=>{await key('Escape');await page.waitForSelector('#settings-dialog[open]');};
const times=()=>read(()=>{const {b}=testRun;return [b.time,b.enemyTime,b.enemy.elapsed,b.player.counterUntil,b.player.health];});
async function breakShell(){
 await cue('practice');
 await page.keyboard.down('w');
 await page.waitForFunction(()=>{const {b,player}=testRun;return Math.hypot(player.position.x-b.enemy.x,player.position.z-b.enemy.z)<1.28;});
 await page.keyboard.up('w');
 for(let i=0;i<75&&await read(()=>testRun.guide.waitingForAttack);i++){
  await hit();await wait(115);
  if(i===5)await shot('shell-hit');
 }
 assert(await read(()=>!testRun.guide.waitingForAttack&&testRun.b.enemy.health>0));
 await cue('guard');
}
async function restartButton(){
 if(!await page.locator('#developer-mode[open]').count())await click('#developer-mode > summary');
 await click('#guide-restart');
}
async function start(replay=false){
 if(!replay)await click('#home-new-game');
 await cue('health');
 assert(await read(()=>testRun.run.startingUltimate==='earth'&&!testRun.stage&&!testRun.guide.next
  &&testRun.run.selected.layer===0&&testRun.runSave.read()?.run.status==='preparing'
  &&document.getElementById('run-class-screen').hidden&&!document.querySelector('dialog[open]')));
 assert.deepEqual(await read(()=>[testRun.run.ascension,testRun.b.loadout.skill,testRun.b.mode]),[0,'shield','raider']);
}
const defeat=()=>read(()=>{const {b,player}=testRun;for(const enemy of b.enemies)b.damageEnemy(enemy,1e5,{origin:player.position,impactLevel:0,label:'test'});});
try{
 await page.addInitScript(()=>{
  const pad=window.testPad={id:'Xbox',mapping:'standard',connected:true,index:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
 });
 await page.route('**/src/main.js*',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:await response.text()+
   '\nwindow.testRun={b:battle,guide,player,gear:equipmentMenu,settings,game:runGame,get run(){return runGame.run},get stage(){return journey?.state},get loaded(){return loaded},victoryScene,runSave};'});
 });
 await page.goto('http://127.0.0.1:'+config.server.port+'/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.testRun?.loaded,null,{timeout:155000});
 console.log('Loaded');
 await start();await wait(330);await shot('bars');
 await page.mouse.move(170,135);await wait(2250);await cue('health');
 await key('x');await cue('pose');await hit();await cue('energy');await key('Enter');await cue('walk');
 await page.keyboard.down('w');await cue('jump');await page.keyboard.up('w');
 await key('Space');await cue('run');await page.keyboard.down('w');await page.keyboard.down('Shift');
 await cue('roll');await page.keyboard.up('Shift');await page.keyboard.up('w');await wait(340);await key('Shift');
 await cue('lock');await key('q');await cue('attack');await hit();await cue('practice');
 const drill=await read(()=>[testRun.b.time,testRun.b.enemy.x,testRun.b.enemy.z]);
 await wait(1100);
 assert.deepEqual(await read(()=>[testRun.b.enemy.x,testRun.b.enemy.z]),drill.slice(1));
 await shot('shell');await breakShell();
 const before=await times();
 await key('r');await key('Space');await hit();await wait(260);await shot('parry');
 assert.deepEqual(await times(),before);
 await pause();await wait(240);assert.deepEqual(await times(),before);await key('Escape');await cue('guard');
 await read(()=>{testPad.axes[0]=.75;});
 await page.waitForFunction(()=>document.querySelector('#run-guide kbd')?.textContent==='LB');
 await read(()=>{testPad.axes[0]=0;Object.assign(testPad.buttons[4],{pressed:true,value:1});});
 await page.waitForFunction(()=>testRun.run.guide.done.guard);
 await read(()=>Object.assign(testPad.buttons[4],{pressed:false,value:0}));
 await cue('absorb');const paused=await times();await wait(500);assert.deepEqual(await times(),paused);
 assert(paused[0]-before[0]>.12);
 await key('1');await cue('skill');await key('2');await page.waitForFunction(()=>testRun.run.guide.done.skill);
 assert(await read(()=>testRun.b.player.shield>0));
 console.log('Movement, parry, frozen inputs, controller switch, gold and skill passed');
 // Earn a second charge on the next actual punch; an injected charge mid-swing
 // could be lost to the incoming hit before the palm can release.
 await page.waitForFunction(()=>{const e=testRun.b.enemy;return e.state==='windup'&&!e.hitResolved&&e.hitAt-e.elapsed<.29&&e.hitAt-e.elapsed>.14;});
 await page.mouse.down({button:'right'});
 await page.waitForFunction(()=>testRun.b.player.counterReady);
 await page.mouse.up({button:'right'});
 await cue('wave');await hit();await page.waitForFunction(()=>testRun.run.guide.done.wave);
 await defeat();await cue('chest');await wait(350);await shot('chest');
 await page.keyboard.down('w');await page.waitForFunction(()=>testRun.victoryScene.nearest(testRun.player.position)==='chest');await page.keyboard.up('w');
 await key('e');await page.waitForSelector('#loot-dialog[open]');await page.locator('#loot-choices button').first().click();await click('#loot-confirm');
 await cue('gates');await wait(860);await shot('gates');
 await read(()=>testRun.game.leaveAftermath(testRun.run.available()[0]));
 await cue('boardIntro');await key('x');await cue('boardSkill');
 await page.mouse.move(300,175);await wait(2400);await cue('boardSkill');await key('Space');await cue('remove');await wait(260);await shot('board');
 await page.dragAndDrop('[data-item-id="guide-scrap"] .assembly-tile','#equipment-recycle');
 await cue('add');await click('#equipment-add');await click('#equipment-list [data-item-id="charm-thread"]');
 await cue('place');
 const {x,y}=await read(()=>testRun.run.guide.socket);
 await click('.assembly-cell[data-x="'+x+'"][data-y="'+y+'"]');
 await page.waitForFunction(()=>testRun.run.guide.done.board);await click('#equipment-start');
 assert(await read(()=>testRun.gear.loadout.installed.includes('charm-thread')&&!testRun.run.inventory.includes('guide-scrap')));
 await pause();await click('#return-home');
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.testRun?.loaded,null,{timeout:155000});
 assert(!await read(()=>testRun.guide.next),'A reload reset the first-run marker');
 await click('#home-continue-game');await click('#equipment-start');
 assert(await read(()=>testRun.run.guide.done.board&&testRun.run.guide.done.guard));
 console.log('Wave, chest, route, board, save/resume passed');
 await read(()=>{const {b}=testRun;b.player.health=.4*b.maxHealth;b.player.energy=100;b.enemy.z=7;});
 await cue('potion');assert.equal(await page.locator('#run-guide:not([hidden])').count(),1);
 await key('r');await page.waitForFunction(()=>testRun.run.guide.done.potion);
 // Exercise the break animation and the later warning separately.
 await read(()=>{const {b}=testRun;b.enemy.z=10;b.player.energy=0;b.beginBreakLaugh();});
 await cue('broken');const breakTime=await times();await wait(430);assert((await times())[0]>breakTime[0]);
 await page.waitForFunction(()=>!testRun.b.breakLaugh);
 await read(()=>{const {b}=testRun;b.enemy.z=10;b.player.pose=b.maxPose*.15;b.player.nextPoseRegenAt=Infinity;});
 await cue('laugh');await key('e');await page.waitForFunction(()=>testRun.run.guide.done.laugh);await key('w');
 await pause();await click('#guide-skip');assert(!await read(()=>testRun.guide.active));
 await click('#return-home');await click('#home-new-game');await click('#discard-game-confirm');
 await click('#home-new-game');await click('#home-random-game');await page.waitForSelector('#rank-dialog[open]');
 await click('#rank-close');await click('#new-game-cancel');
 await click('#home-settings');await restartButton();await start(true);await key('x');await cue('pose');await key('x');await cue('energy');await key('x');await cue('walk');
 await key('q');await hit();await cue('practice');
 assert(await read(()=>testRun.run.guide.done.lock&&!testRun.run.guide.done.walk));
 await breakShell();
 await pause();await click('#return-home');await click('#home-continue-game');await cue('guard');
 await pause();await click('.setting-group:has(.bindings-field) > summary');await page.locator('.binding-row').filter({hasText:'格挡'}).first().locator('button').click();
 await key('g');await key('Escape');await cue('guard');
 assert.equal(await page.locator('#run-guide kbd').textContent(),'G');
 await key('g');await cue('absorb');
 await pause();await click('#guide-skip');await key('Escape');
 const stamp=await times();await wait(430);assert((await times())[0]>stamp[0]);
 await read(()=>naiwaGuide.reset());await defeat();await cue('chest');
 assert(await read(()=>!testRun.guide.frozen&&!testRun.run.guide.done.guard));
 await pause();
 const saveBeforeCancel=await read(()=>testRun.runSave.read());
 assert(saveBeforeCancel);
 await restartButton();await click('#guide-restart-cancel');
 assert.deepEqual(await read(()=>testRun.runSave.read()),saveBeforeCancel);
 await restartButton();await click('#guide-restart-confirm');
 await start(true);
 assert(await read(()=>!testRun.run.guide.done.attack&&!testRun.run.guide.done.guard));
 assert.deepEqual(errors,[]);
 console.log('FIRST_JOURNEY_VERIFIED: concurrent hints, preference, early inputs, restart, skip and instant kill');
}catch(e){
 console.log(await read(()=>{const t=window.testRun;return [document.querySelector('dialog[open]')?.id,document.querySelector('#run-guide')?.dataset.hint,t?.run?.guide,t?.b.mode,t?.b.time,t?.b.player.health,t?.b.enemy.state,t?.stage?.type];}));
 await shot('failure');throw e;
}finally{await browser.close()}
