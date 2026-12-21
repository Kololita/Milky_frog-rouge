// Run against Vite. Observe the game mix after compression, before the OS output.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import config from '../vite.config.js';
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server']});
try{
 const page=await browser.newPage();
 await page.route('**/test-mix',route=>route.fulfill({contentType:'text/html',body:'<button>Play</button>'}));
 await page.goto('http://127.0.0.1:'+config.server.port+'/test-mix');
 await page.evaluate(async()=>{
  const {createMixer}=await import('/src/audio-mixer.js');
  const {createGameAudio}=await import('/src/game-audio.js');
  const original=AudioContext.prototype.createDynamicsCompressor;
  AudioContext.prototype.createDynamicsCompressor=function(){
   const out=original.call(this);
   window.meter=this.createAnalyser();meter.fftSize=1024;out.connect(meter);
   return out;
  };
  window.mixer=createMixer(window,document);
  window.audio=createGameAudio(window,document,mixer);
  window.values={musicVolume:.52,effectVolume:.72,frogVoice:true,muted:false};
  mixer.configure(values);
 });
 await page.click('button');
 const result=await page.evaluate(async()=>{
  await mixer.ready;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const samples=new Float32Array(1024);
  async function peak(ms){
   const end=performance.now()+ms;let high=0;
   while(performance.now()<end){
    meter.getFloatTimeDomainData(samples);
    high=Math.max(high,...samples.map(Math.abs));await wait(18);
   }
   return high;
  }
  const levels={};
  await mixer.say(3,true);levels.entrance=await peak(650);
  mixer.silence();await wait(260);
  for(const id of [8,9,10,11,12]){
   mixer.playerSound(id,.71);levels[id]=await peak(350);mixer.stopEffects();await wait(100);
  }
  audio.combat([{type:'breakLaughStarted'}]);levels.laugh=await peak(500);
  mixer.configure({...values,frogVoice:false});await wait(280);
  mixer.playerSound(8,.71);await mixer.say(3,true);levels.off=await peak(300);
  audio.combat([{type:'blocked',grade:'perfect'}]);levels.metal=await peak(380);
  return levels;
 });
 console.log(result);
 for(const [k,v] of Object.entries(result))assert(k==='off'?v<.001:v>.01,k+' peak '+v);
}finally{await browser.close()}
