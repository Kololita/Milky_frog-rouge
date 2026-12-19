// Real release build, fresh browser contexts, no instrumented game code or saves.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
mkdirSync('output',{recursive:true});
const browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server','--disable-renderer-backgrounding','--disable-background-timer-throttling']});
const errors=[],pages=[];
async function open(url){
 const p=await browser.newPage({viewport:{width:1100,height:740},reducedMotion:'reduce'});
 pages.push(p);p.setDefaultTimeout(120000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push([r.status(),r.url()]);});
 await p.goto(url,{waitUntil:'domcontentloaded'});
 if(await p.locator('#play-web').count())await p.click('#play-web');
 await p.waitForSelector('#home-coop:enabled');
 return p;
}
try{
 const h=await open('http://127.0.0.1:5221/');
 await h.click('#home-coop');await h.click('#duo-host');
 await h.waitForSelector('#duo-links input',{timeout:6500});
 const links=await h.locator('#duo-links input,#duo-more input').evaluateAll(fields=>fields.map(e=>e.value));
 const link=process.env.NAIWA_IPV6?links.find(l=>l.startsWith('http://[')):links[0];
 assert(link&&new URL(link).searchParams.get('invite').length>=24);
 console.log('WLAN',new URL(link).origin);
 await h.screenshot({path:'output/lobby.jpg'});
 const g=await open(link);
 assert.equal(await g.inputValue('#duo-code'),link.slice(-6));
 await h.waitForFunction(()=>document.querySelector('#duo-status').textContent.includes('已加载完毕'),null,{timeout:7000});
 console.log('Invitation ready');
 await g.click('#duo-join');await h.click('#duo-begin');
 assert(await h.isVisible('#duo-lobby'));await g.click('#duo-begin');
 const seeds=await Promise.all(pages.map(async(p,i)=>{
  await p.locator('#run-class-roster button').nth(i).click();
  await p.click('#run-class-detail-confirm');await p.fill('#look-nickname',i?'湖畔':'山间');await p.click('#wardrobe-save');
  await p.waitForSelector('#app.on-journey');
  await p.keyboard.down('w');
  await p.waitForFunction(()=>/^\d{9}$/.test(document.getElementById('run-seed').textContent),null,{timeout:30000});
  await p.keyboard.up('w');
  if(await p.isVisible('#loot-dialog[open]')){
   await p.locator('#loot-choices button').first().click();await p.click('#loot-confirm');
  }
  return p.textContent('#run-seed');
 }));
 assert.equal(seeds[0],seeds[1]);
 await h.waitForFunction(()=>document.getElementById('duo-hud').textContent.includes('湖畔'));
 await h.keyboard.press('p');await h.waitForSelector('#duo-card[open]',{timeout:5000});
 await h.waitForFunction(()=>document.getElementById('duo-details').textContent.includes('木之蛙'),null,{timeout:6500});
 console.log('shared map',seeds,await h.innerText('#duo-details'));
 await h.click('#duo-card-close');
 const origins=await Promise.all(pages.map(p=>p.evaluate(()=>performance.timeOrigin)));
 let downloaded=0;
 for(const p of pages)p.on('request',r=>{if(r.isNavigationRequest()||/\.glb($|\?)/.test(r.url()))downloaded++;});
 const home=async()=>{
  for(const p of pages)await p.waitForFunction(()=>!document.querySelector('#home-screen').hidden&&!document.querySelector('dialog[open]'),null,{timeout:10000});
  assert.deepEqual(await Promise.all(pages.map(p=>p.evaluate(()=>performance.timeOrigin))),origins);
 };
 await g.keyboard.press('Escape');await g.click('#return-home',{timeout:6500});await home();
 assert.equal(await g.evaluate(()=>fetch('/audio/effects.json').then(r=>r.status)),200);
 assert.equal((await g.request.head(link)).status(),410);
 for(const p of pages){
  await p.click('#home-practice');await p.keyboard.press('Escape');await p.click('#return-home',{timeout:6500});
 }
 await home();
 await h.click('#home-coop');await h.click('#duo-host');await h.waitForSelector('#duo-links input');
 const again=await h.locator('#duo-links input,#duo-more input').evaluateAll((els,origin)=>els.map(el=>el.value).find(u=>new URL(u).origin===origin),new URL(link).origin);
 await g.click('#home-coop');await g.fill('#duo-code',again);await g.click('#duo-join');
 for(const p of pages)await p.waitForSelector('#duo-resume:visible',{timeout:8000});
 await h.screenshot({path:'output/continue.jpg'});
 for(const p of pages)await p.click('#duo-resume');
 for(const p of pages)await p.click('#duo-begin');
 for(const p of pages){
  await p.waitForSelector('#app.on-journey',{timeout:10000});
  assert.equal(await p.textContent('#run-seed'),seeds[0]);
 }
 await h.keyboard.press('Escape');await h.click('#return-home',{timeout:6500});await home();
 assert.equal(downloaded,0);
 console.log('Actual invitation, solo play, new invitation, joint save/load, no reload or model requests OK');
 assert.deepEqual(errors,[]);console.log('DIST OK');
} catch(err){
 process.exitCode=1;console.error(err,errors);
 for(const [i,p] of pages.entries())await p.screenshot({path:'output/failed-dist'+i+'.jpg'}).catch(()=>{});
}finally{await browser.close();}
