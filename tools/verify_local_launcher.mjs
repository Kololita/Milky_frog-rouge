// Run against npm run lan. Use the real network address and a clean Edge context.
import {chromium} from 'playwright-core';
import {WebSocket} from 'ws';
import {openLink} from '../src/coop-link.js';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,copyFileSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';
const host='http://127.0.0.1:5224',local='http://127.0.0.1:5226';
const hash=data=>createHash('sha256').update(data).digest('hex');
const cwd=resolve('output/local-test'),exe=resolve(cwd,'Naiwa-Local.exe');
mkdirSync(cwd,{recursive:true});
class Socket extends WebSocket{constructor(url){super(url,{origin:host});}}
let seat,browser,child,exit;
const link=openLink({Socket,address:'ws://127.0.0.1:5224/coop',onData(){},onState(type,msg){
 if(type==='seat')seat=msg;
}});
try{
 for(let i=0;i<100&&!seat;i++)await sleep(50);
 assert(seat?.ips.length);
 const lan='http://'+seat.ips[0]+':5224/';
 browser=await chromium.launch({channel:'msedge',args:['--no-proxy-server']});
 const page=await browser.newPage({viewport:{width:1120,height:730},reducedMotion:'reduce'});
 const errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.url().startsWith('http:'))requests.push(r.url());});
 await page.goto(lan);
 await page.waitForSelector('#install-local');
 await page.goto(lan+'?invite='+seat.invite+'&room='+seat.code);
 assert((await page.textContent('#room')).includes(seat.code));
 assert(!requests.some(url=>url.endsWith('.glb')));
 await page.screenshot({path:'output/local-page.jpg'});
 const button=page.locator('#install-local');
 const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
 assert.equal(download.suggestedFilename(),'Naiwa-Local.exe');
 const original='output/local-launcher/Naiwa-Local.exe';
 assert.equal(hash(readFileSync(await download.path())),hash(readFileSync(original)));
 console.log('Network download matches original');
 // Execute only our own build, from an isolated working directory.
 copyFileSync(original,exe);
 child=spawn(exe,['--verify'],{cwd,windowsHide:true});
 exit=once(child,'exit');
 let log='';
 child.stdout.on('data',data=>log+=data);
 child.stderr.on('data',data=>console.error(String(data)));
 for(let i=0;i<200&&!log.includes('READY')&&child.exitCode===null;i++)await sleep(50);
 assert(log.includes('READY'),log);
 const html=await (await fetch(local)).text();
 assert.equal(html,await (await fetch(host)).text());
 const script=html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
 const code=async base=>hash(Buffer.from(await (await fetch(base+script)).arrayBuffer()));
 assert.equal(await code(host),await code(local));
 console.log('Identical game HTML and JS',script);
 const stale=new WebSocket('ws://127.0.0.1:5224/coop',{origin:host});
 await once(stale,'open');
 stale.send(JSON.stringify({type:'join',code:seat.code,version:'0.8.0',build:'outdated'}));
 assert.match(JSON.parse((await once(stale,'message'))[0]).reason,/版本不同/);
 requests.length=0;
 await page.goto(local);
 await page.waitForSelector('#home-coop:enabled',{timeout:120000});
 await page.click('#home-coop');
 await page.fill('#duo-code',lan+'?invite='+seat.invite+'&room='+seat.code);
 await page.click('#duo-join');
 await page.waitForFunction(code=>document.querySelector('#duo-room-code').textContent.includes(code),seat.code,{timeout:10000});
 assert(link.connected);
 assert(requests.every(url=>url.startsWith(local+'/')));
 assert.deepEqual(errors,[]);
 console.log('Invitation joined with local resources, all',requests.length,'HTTP requests on guest loopback');
 link.close();
 await sleep(250);
 const offline=await browser.newPage();
 await offline.goto(local);
 await offline.waitForSelector('#home-coop:enabled',{timeout:120000});
 console.log('Fresh local game after room closed OK');
}finally{
 link.close();
 if(child){child.stdin.end();await exit;unlinkSync(exe);}
 await browser?.close();
}
