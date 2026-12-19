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
 await p.waitForSelector('#home-coop:enabled');
 return p;
}
try{
 const h=await open('http://127.0.0.1:5213/');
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
 assert.deepEqual(errors,[]);console.log('DIST OK');
} catch(err){
 process.exitCode=1;console.error(err,errors);
 for(const [i,p] of pages.entries())await p.screenshot({path:'output/failed-dist'+i+'.jpg'}).catch(()=>{});
}finally{await browser.close();}
