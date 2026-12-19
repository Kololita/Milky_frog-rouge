// Run against an already running web host. The guest uses the real invitation,
// a non-loopback origin and a fresh Edge profile. No application code injection.
import {chromium} from 'playwright-core';
import {WebSocket} from 'ws';
import {openLink} from '../src/coop-link.js';
import assert from 'node:assert/strict';
const port=Number(process.argv[2]||5221),rate=Number(process.argv[3]||0);
const origin='http://127.0.0.1:'+port;
class Socket extends WebSocket{constructor(url){super(url,{origin});}}
let seat;
const link=openLink({Socket,address:'ws://127.0.0.1:'+port+'/coop',onData(){},onState(type,msg){
 if(type==='seat')seat=msg;
 if(type==='progress')console.log('host',msg);
}});
let browser;
try{
 for(let i=0;i<100&&!seat;i++)await new Promise(resolve=>setTimeout(resolve,50));
 assert(seat?.ips.length);
 const url='http://'+seat.ips[0]+':'+port+'/?play=1&invite='+seat.invite+'&room='+seat.code;
 browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server']});
 const page=await browser.newPage({viewport:{width:1120,height:760},reducedMotion:'reduce'});
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Network.enable');
 if(rate)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:30,downloadThroughput:rate*125000,uploadThroughput:1250000});
 let total=0,models=0,errors=[],n=0;
 cdp.on('Network.loadingFinished',e=>{total+=e.encodedDataLength;});
 page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message)});
 page.on('requestfailed',r=>{if(r.url().startsWith('http:'))console.log('failed',new URL(r.url()).pathname,r.failure());});
 page.on('response',r=>{if(!r.ok()&&r.status()!==304)console.log('HTTP',r.status(),new URL(r.url()).pathname);});
 const start=Date.now(),elapsed=()=>((Date.now()-start)/1000).toFixed(1);
 page.on('requestfinished',async r=>{
  if(!r.url().startsWith('http:'))return;
  if(new URL(r.url()).pathname.endsWith('.glb')){
   models++;
   console.log(elapsed(),new URL(r.url()).pathname,(await r.sizes().catch(()=>null))?.responseBodySize);
  }
 });
 await page.goto(url,{waitUntil:'commit'});
 let prev,last=0,snapshot=false;
 while(Date.now()-start<240000){
  const {text,ready}=await page.evaluate(()=>({text:document.getElementById('startup-loading')?.innerText,ready:document.getElementById('duo-lobby')?.open}));
  if(prev!==text||n%8===0)console.log(elapsed(),Math.round(total/1e6)+' MB',text?.replaceAll('\n',' '));
  const percent=Number(text?.match(/(\d+)%/)?.[1]??last);
  assert(percent>=last);last=percent;
  if(!snapshot&&percent>=12){snapshot=true;await page.screenshot({path:'output/guest-'+port+'.jpg'});}
  prev=text;n++;
  if(ready)break;
  if(errors.length||/加载失败|启动失败|下载失败/.test(text))throw Error('Guest load failed');
  await page.waitForTimeout(550);
 }
 assert.equal(await page.inputValue('#duo-code'),seat.code);
 await page.click('#duo-join',{timeout:8000});
 await page.waitForFunction(()=>document.getElementById('duo-room-code').textContent.includes(document.getElementById('duo-code').value),null,{timeout:8000});
 assert.deepEqual(errors,[]);
 assert(models>=11);
 console.log('JOIN OK',elapsed(),'s',models,'models',total,'bytes');
}finally{link.close();await browser?.close();}
