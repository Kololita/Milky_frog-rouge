import {chromium} from 'playwright-core';
import config from '../vite.config.js';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const page=await browser.newPage({viewport:{width:1366,height:768}});
const errors=[];
const timer=setInterval(()=>page.evaluate(()=>Array.from(document.querySelectorAll("iframe"),f=>f.contentDocument?.querySelector("#startup-status")?.textContent??f.contentDocument?.querySelector("dialog[open]")?.id)).then(data=>console.log("loading",data)).catch(()=>{}),10000);
page.setDefaultTimeout(50000);
page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,650))});
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,300))});
const shot=key=>page.screenshot({path:'output/split-'+key+'.jpg',quality:73});
const info=()=>page.evaluate(()=>[document.activeElement?.title,document.body.dataset.turn,...Array.from(frames.length>=2?[frames[0],frames[1]]:[],w=>[w.document.body?.className,w.document.getElementById('startup-status')?.textContent,w.document.querySelector('#duo-status')?.textContent,w.document.querySelector('.pad-focus')?.id,w.debug?.()])]);
try{
await page.addInitScript(()=>{
 const pad=window.testPad={id:'Xbox',mapping:'standard',connected:true,index:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
 Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[pad]:[]});
 window.tapPad=async i=>{for(const pressed of [true,false]){
 Object.assign(pad.buttons[i],{pressed,value:+pressed});await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))));}};
});
await page.route('**/src/main.js*',async route=>{
 const response=await route.fetch();let body=await response.text();
 body+='\nwindow.debug=()=>({fight:coop.fighting,t:battle.time,mode:battle.mode,role:coop.side,pad:xbox.active,keys:[...keys],screen:padScene()?.id??padScene(),x:player.position.x,z:player.position.z,paused:coop.paused,fps:document.querySelector(".duo-stats")?.textContent});';
 await route.fulfill({response,body});
});
await page.goto('http://127.0.0.1:'+config.server.port+'/?local=1',{waitUntil:'domcontentloaded'});
const tap=n=>page.evaluate(i=>tapPad(i),n);
await page.waitForFunction(()=>frames.length===2&&Array.from(document.querySelectorAll('iframe')).every(f=>f.contentDocument?.querySelector('#duo-lobby[open] #duo-difficulty:not([hidden]) #duo-begin:enabled')) ,null,{timeout:155000});
const a=page.frames().find(f=>f.url().includes('seat=1')),b=page.frames().find(f=>f.url().includes('seat=2'));
console.log('ready',await info());await shot('lobby');
if(process.env.EXPEDITION){
 await a.click('#duo-begin');await tap(0);
 await a.waitForSelector('#run-class-roster button');await page.waitForFunction(()=>naiwaCouch.turn===1);
 await a.locator('#run-class-roster button').first().click();await a.click('#run-class-detail-confirm');
 await a.fill('#look-nickname','墨荷');await a.click('#wardrobe-save');
 await page.waitForFunction(()=>naiwaCouch.turn===2);
 console.log('hand off');await tap(0);
 await b.waitForSelector('#run-class-detail-confirm:visible');await tap(9);
 await b.waitForSelector('#wardrobe[open]');await shot('look2');await tap(9);
 await page.waitForFunction(()=>frames[0].debug().screen==='journey'&&frames[1].debug().screen==='journey');
 await page.waitForTimeout(500);await shot('boon');console.log('expedition ok',await info());
 assert.deepEqual(errors,[]);
}else{
await a.selectOption('#duo-mode','samurai');await a.selectOption('#duo-choice','2');
await a.click('#duo-begin');await tap(0);
await a.waitForSelector('#equipment-dialog[open]');await page.waitForTimeout(350);console.log('gear',await info());await shot('gear');
await a.click('#equipment-start');await page.waitForTimeout(450);await shot('gear2');
console.log('gear2',await info());

await tap(9);
await page.waitForFunction(()=>frames[0].debug()?.fight&&frames[1].debug()?.fight);
await page.waitForTimeout(4000);console.log('fight',await info());await shot('fight');
await page.keyboard.down('w');await page.evaluate(()=>testPad.axes[0]=1);await page.waitForTimeout(700);
const active=await info();console.log('controls',active);await page.keyboard.up('w');await page.evaluate(()=>testPad.axes[0]=0);
assert(active[2].at(-1).keys.includes('KeyW'));assert(!active[2].at(-1).keys.includes('KeyD'));assert(active[3].at(-1).keys.includes('KeyD'));assert(!active[3].at(-1).keys.includes('KeyW'));
await page.evaluate(()=>testPad.connected=false);await page.waitForFunction(()=>frames[0].debug().paused&&frames[1].debug().paused);console.log('disconnect ok');
await page.evaluate(()=>testPad.connected=true);await page.waitForTimeout(430);await tap(9);await page.waitForFunction(()=>!frames[0].debug().paused&&!frames[1].debug().paused);console.log('resume ok');
assert.deepEqual(errors,[]);
}
}catch(e){console.log('failed',e.message,await info());await shot('failed');process.exitCode=1}finally{clearInterval(timer);await browser.close()}
