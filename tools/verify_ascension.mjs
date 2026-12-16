import assert from 'node:assert/strict';
import {createRestSite} from '../src/rest-site.js';
import {Battle} from '../src/battle.js';
import {RunProgress} from '../src/run-map.js';
import {lootWeights} from '../src/loot.js';
import {resolveRunEvent} from '../src/run-events.js';
import {createSettings} from '../src/settings.js';
import {regenerateEnemy} from '../src/ascension.js';

const pose={x:0,z:0,heading:0,height:0,invulnerable:true};
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const base=new Battle();
base.reset('samurai',{floor:13,ascension:4});
const seed='12345678';
const buttons=[];
const rest=createRestSite({
 body:{append(){}},
 getElementById:id=>id==='rest-options'?{replaceChildren(){buttons.length=0;},append:b=>buttons.push(b)}:null,
 createElement:()=>({setAttribute(){},addEventListener(name,fn){this[name]=fn;},close(){}})
});
for(let rank=0;rank<=5;rank++){
 const b=new Battle();
 b.reset('samurai',{floor:13,ascension:rank});
 near(b.enemy.maxHealth,base.enemy.maxHealth*(5+rank)/9);
 near(b.enemy.attackPower,base.enemy.attackPower*(10+rank)/14);
 assert.equal(b.potionCapacity,rank<3?8:4);
 assert.equal(b.player.potions,b.potionCapacity);
 assert.equal(b.restPotionGain,rank<3?4:2);
 b.player.health=5;
 assert(b.usePotion());
 for(let i=0;i<122;i++)b.update(1/60,pose);
 near(b.player.health,rank===0?b.maxHealth:5+b.maxHealth*.5);
 b.player.health=10;b.player.potions=0;
 rest.open(b,()=>{},{order:'restock'});
 buttons[0].click();
 near(b.player.health,b.maxHealth);
 assert.equal(b.player.potions,rank<3?4:2);
 for(const [time,grade] of [[.08,'perfect'],[.22,'precise'],[.42,'good'],[.78,'normal'],[1.3,'late']]){
  for(const delivery of ['melee','ranged']){
   b.reset('practice',{ascension:rank});b.enemy.z=1;b.enemy.heading=Math.PI;
   let parries=0;
   b.impactEnemy=()=>{parries++;};
   b.strikePlayer({...pose,invulnerable:false,guarding:true,guardElapsed:time},{reach:2,halfAngle:Math.PI,motionMultiplier:1,poseDamage:20,delivery,element:'normal'});
   const hit=b.takeEvents().find(e=>e.type==='blocked');
   assert.equal(hit?.grade,grade);
   assert.equal(b.player.counterReady,delivery==='melee'&&(grade==='perfect'||rank<2&&grade!=='late'));
   assert.equal(parries,Number(grade==='perfect'&&delivery==='melee'));
  }
 }
 b.reset('scythemoth',{ascension:rank});
 const type={delivery:'melee',element:'normal'};
 const full=b.playerHitResistance(type);
 for(const ratio of [1,.5,0]){
  b.player.pose=b.maxPose*ratio;
  near(b.playerHitResistance(type)/full,rank===5?1+.5*(1-ratio):1);
 }
 const run=new RunProgress(seed,null,rank);
 assert.equal(run.playerModifiers.ascension,rank);
 const saved=JSON.parse(JSON.stringify(run.snapshot()));
 assert.equal(RunProgress.restore(saved).ascension,rank);
 delete saved.ascension;
 assert.equal(RunProgress.restore(saved).ascension,4);
 assert.equal(run.eventGold(40),rank<4?50:40);
 assert.equal(run.shopEquipmentPrice(24),rank<4?20:24);
 const state={gold:50,health:40,maxHealth:100,potions:1,capacity:4};
 const node={eventId:'toll',eventSeed:32,layer:2};
 assert.equal(resolveRunEvent(node,0,state,[],run).gold,rank<4?17:10);
 assert.equal(resolveRunEvent(node,1,state,[],run).gold,rank<4?100:90);
 const loot=lootWeights('elite',{},rank);
 assert.equal(loot.gold>lootWeights('elite').gold,rank<4);
}
const reward=rank=>{
 const run=new RunProgress(seed,null,rank);
 assert(run.select(run.available()[0].id)&&run.begin()&&run.finish(true));
 return run.lastGoldReward;
};
assert.equal(reward(5),reward(4));
assert.equal(reward(0),Math.round(1.25*reward(4)));
for(const fps of [30,60,144]){
 const b=new Battle();b.reset('stonekeeper',{ascension:5});
 const e=b.enemy;e.health=e.maxHealth/2;
 b.damageEnemy(e,10,{impactLevel:0,source:'burn',credited:false});
 const hp=e.health;
 for(let i=1;i<=fps*3;i++)regenerateEnemy(e,i/fps,1/fps);
 near(e.health,hp+e.maxHealth*(2/300+1/100));
 for(const state of ['transition','down','thrown']){
  e.state=state;const hp=e.health;regenerateEnemy(e,4,1);near(e.health,hp);
 }
 e.state='charging';e.field={};const frozen=e.health;regenerateEnemy(e,5,1);near(e.health,frozen);
}
const store=new Map(),settings=()=>createSettings({getElementById(){}},{localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
assert.equal(settings().values.ascension,0);
settings().setAscension(5);assert.equal(settings().values.ascension,5);
console.log('Ascension OK: ranks 0–5, potions, guard tiers, stats, economy, saves, exposure and regeneration.');
