import {chromium} from 'playwright-core';
import config from '../vite.config.js';
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server']});
try{
const p=await browser.newPage();
await p.route('**/guide-test',r=>r.fulfill({contentType:'text/html',body:'<button id="guide-skip"></button><div id="guide-controls"></div>'}));
await p.goto('http://127.0.0.1:'+config.server.port+'/guide-test');
console.log(await p.evaluate(async()=>{
 const {createRunGuide}=await import('/src/run-guide.js');
 const {Battle}=await import('/src/battle.js');
 const {DEFAULT_BINDINGS}=await import('/src/settings.js');
 const b=new Battle();b.reset('raider');
 const r={inventory:[],status:'battle',selected:{layer:2},guide:{enabled:true,done:{attack:true,guard:true}}};
 let now=performance.now(),free=false,paired=false;
 const state=()=>({free,guardable:free,x:0,z:0});
 const g=createRunGuide({battle:b,gear:{},storage:localStorage,readSave:()=>null,save(){},run:()=>r,pad:()=>false,bindings:()=>DEFAULT_BINDINGS,state,release(){},settings:{},paired:()=>paired});
 g.start(r,false,false);g.enter(r.selected);
 const tick=(duration=.1)=>{for(let i=0;i<duration*20;i++)g.tick(now+=50);return document.querySelector('#run-guide:not([hidden])')?.dataset.hint};
 const expect=(actual,exp)=>{if(actual!==exp)throw Error('wanted '+exp+' got '+actual)};
 Object.assign(b.enemy,{state:'windup',move:{unblockable:true},elapsed:.1,hitAt:.98,hitResolved:false});
 b.player.health*=.36;
 expect(tick(.4),undefined);free=true;expect(tick(),'red');expect(g.scale<1,true);expect(g.frozen,false);
 tick(.85);b.enemy.hitResolved=true;expect(tick(),undefined);expect(tick(.75),'potion');
 expect(tick(5),'potion');b.player.health=b.maxHealth;expect(tick(),undefined);
 b.beginBreakLaugh();g.observe(b.takeEvents());free=false;expect(tick(1),'broken');expect(g.frozen,false);tick(.92);
 b.breakLaugh=null;b.player.pose=b.maxPose*.15;expect(tick(.95),undefined);free=true;expect(tick(),'laugh');
 expect(tick(5),'laugh');
 const dialog=document.createElement('dialog');dialog.innerHTML='<button id="shop-leave">离开商店</button>';document.body.append(dialog);dialog.showModal();
 Object.assign(r,{status:'shop',shopPurchases:{},selected:{id:'s1'}});
 expect(tick(16),undefined);expect(tick(3),'shop');r.shopEquipmentBought=true;expect(tick(),undefined);
 paired=true;tick();expect(g.active,false);expect(document.querySelector('#run-guide:not([hidden])'),null);
 return 'priority, stun, red, potion revalidation, laughter and co-op isolation passed';
}));
}finally{await browser.close()}
