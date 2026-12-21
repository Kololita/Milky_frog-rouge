// Launch the current Vite server first. Read the simulation clock for timing,
// but drive the whole lesson through UI actions in a fresh browser profile.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import config from '../vite.config.js';

const browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server']});
const page=await browser.newPage({viewport:{width:1200,height:790}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(18000);
try{
 await page.route('**/src/main.js*',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:await response.text()+
   '\nwindow.readLesson=()=>({step:firstJourney.step,enemy:battle.enemy,z:player.position.z});'});
 });
 await page.goto('http://127.0.0.1:'+config.server.port+'/?tutorial=1',{waitUntil:'domcontentloaded'});
 const step=id=>page.waitForFunction(id=>window.readLesson?.().step===id,id);
 const key=k=>page.keyboard.press(k,{delay:65});
 const hit=()=>page.mouse.click(590,420,{delay:60});
 const cue=lead=>page.waitForFunction(t=>{
  const e=readLesson().enemy;return e.state==='windup'&&e.hitAt-e.elapsed<t;
 },lead);
 const win=async()=>{
  for(let n=0;n<36;n++){
   if(!await page.evaluate(()=>['free','finish'].includes(readLesson().step)))break;
   await hit();await page.waitForTimeout(340);
  }
  await step('reward');await page.click('#lesson-page button');
 };
 await page.waitForSelector('#lesson-tip[data-lesson=lock]',{timeout:150000});
 await hit();await step('lock');
 await key('q');await step('punch');await hit();
 await step('guard');
 await page.waitForFunction(()=>document.querySelector('#lesson-tip').textContent.includes('再试一次'));
 await cue(.45);await page.mouse.down({button:'right'});await step('absorb');
 await page.mouse.up({button:'right'});await key('1');await step('skill');await key('2');
 await step('wave');await hit();await step('roll');await cue(.23);
 await page.keyboard.down('a');await key('Shift');await page.keyboard.up('a');
 await step('drain');await step('broken');await step('laugh');await key('e');
 await step('drink');await key('r');await step('free');await win();await step('route');
 assert.equal(await page.locator('.lesson-node:enabled').count(),1);
 await page.click('.lesson-node.n1');await step('event');await page.click('#lesson-page button');
 await page.click('.lesson-node.n2');await step('camp');
 assert.ok(await page.isDisabled('#rest-leave'));
 await page.click('#rest-options button:enabled');await page.click('#rest-options button:enabled');
 await page.click('#assembly-upgrade-list button:enabled');await page.click('#rest-options button:enabled');
 await page.click('#hinge-workshop button:has-text("长臂")');await page.click('#hinge-workshop button:has-text("确认")');
 await page.click('#rest-leave');await page.click('.lesson-node.n3');await step('board');
 assert.ok(await page.isDisabled('#equipment-start'));
 await page.click('#equipment-add');await page.click('.equipment-choice:has-text("轻型护甲")');
 await page.click('#assembly-board [data-x="2"][data-y="4"]');await page.click('#equipment-start');
 await step('ultimate');await key('3');await step('rock');
 await page.keyboard.down('w');await page.waitForTimeout(1100);await page.keyboard.up('w');
 await step('jump');await cue(.48);await key('Space');await step('grab');await hit();
 await step('run');await page.keyboard.down('w');await page.keyboard.down('Shift');
 await page.waitForFunction(()=>readLesson().z>3.68);await hit();await page.waitForTimeout(360);
 await page.keyboard.up('Shift');await page.keyboard.up('w');await step('finish');
 await win();await page.click('#lesson-page button');await page.waitForSelector('#home-screen:visible');
 assert.deepEqual(errors,[]);console.log('First journey OK: retry, fights, rewards, fork, event, camp, assembly and home');
}finally{await browser.close()}
